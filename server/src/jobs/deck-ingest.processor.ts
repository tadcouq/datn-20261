import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { Injectable, Logger } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import sharp from 'sharp';
import type { Environment } from '../config/env';
import { ServerOcrService } from '../captures/server-ocr.service';
import { PrismaService } from '../prisma/prisma.service';
import { rankSlides } from '../slides/text-matching';
import { StorageService } from '../storage/storage.service';
import type { DeckIngestJobData } from './queue.constants';

const run = promisify(execFile);
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
// Mean word confidence under this means Tesseract mostly guessed (measured: blurred scan 27, readable scan 75).
const TESSERACT_MIN_CONFIDENCE = 50;

/** Words and their mean confidence from `tesseract … tsv` (level-5 rows: column 11 conf, column 12 text). */
export function readTesseractTsv(tsv: string): { text: string; confidence: number } {
  const words = tsv.split('\n').slice(1).map((line) => line.split('\t'))
    .filter((cols) => cols[0] === '5' && Number(cols[10]) >= 0 && (cols[11] ?? '').trim());
  const confidence = words.length ? words.reduce((sum, cols) => sum + Number(cols[10]), 0) / words.length : 0;
  return { text: clean(words.map((cols) => cols[11]).join(' ')), confidence };
}
const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
// Jobs older than this that are QUEUED/RUNNING in Postgres but missing from
// Redis were lost (Redis flush, enqueue crash); they will never progress.
const ORPHAN_GRACE_MS = 10 * 60 * 1000;

export interface DeckIngestAttempt {
  /** BullMQ attemptsMade: failed attempts before the current one. */
  attemptsMade: number;
  maxAttempts: number;
}

class IngestError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

@Injectable()
export class DeckIngestProcessor {
  private readonly logger = new Logger(DeckIngestProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly config: ConfigService<Environment, true>,
    private readonly ocr: ServerOcrService
  ) {}

  async process(
    data: DeckIngestJobData,
    attempt: DeckIngestAttempt = { attemptsMade: 0, maxAttempts: 1 }
  ): Promise<void> {
    const processingJob = await this.prisma.processingJob.findUnique({
      where: { id: data.processingJobId }
    });
    if (!processingJob || processingJob.status === 'CANCELLED') return;

    const deck = await this.prisma.deck.findUnique({ where: { id: data.deckId } });
    if (!deck) throw new IngestError('DECK_NOT_FOUND', 'Không tìm thấy tài liệu cần xử lý.');

    await this.prisma.$transaction([
      this.prisma.processingJob.update({
        where: { id: processingJob.id },
        data: { status: 'RUNNING', attempts: { increment: 1 }, startedAt: new Date() }
      }),
      this.prisma.deck.update({
        where: { id: deck.id },
        data: { status: 'PROCESSING', errorCode: null, errorMessage: null }
      })
    ]);

    const directory = await mkdtemp(join(tmpdir(), 'studysnap-deck-'));
    const createdKeys: string[] = [];
    try {
      const source = await this.storage.get(deck.sourceKey);
      const inputExtension = deck.mimeType === PPTX_MIME ? 'pptx' : 'pdf';
      const inputPath = join(directory, `source.${inputExtension}`);
      await writeFile(inputPath, source);

      let pdfPath = inputPath;
      if (deck.mimeType === PPTX_MIME) {
        // A private profile per job avoids LibreOffice's profile lock when
        // several conversions run at once or HOME is not writable.
        await this.runTool(
          this.config.get('LIBREOFFICE_BIN', { infer: true }),
          [
            `-env:UserInstallation=file://${join(directory, 'lo-profile')}`,
            '--headless',
            '--convert-to',
            'pdf',
            '--outdir',
            directory,
            inputPath
          ]
        );
        pdfPath = join(directory, `${basename(inputPath, '.pptx')}.pdf`);
      }

      const { stdout: info } = await this.runTool(
        this.config.get('PDFINFO_BIN', { infer: true }),
        [pdfPath]
      );
      const pageCount = Number(/^Pages:\s+(\d+)$/m.exec(info)?.[1]);
      if (!Number.isInteger(pageCount) || pageCount < 1) {
        throw new IngestError('DECK_INVALID_PDF', 'Không đọc được số trang của tài liệu.');
      }
      if (pageCount > this.config.get('MAX_DECK_PAGES', { infer: true })) {
        throw new IngestError('DECK_PAGE_LIMIT_EXCEEDED', 'Tài liệu vượt giới hạn số trang.');
      }

      const pagePrefix = join(directory, 'page');
      await this.runTool(
        this.config.get('PDFTOPPM_BIN', { infer: true }),
        ['-jpeg', '-r', '150', '-jpegopt', 'quality=88', pdfPath, pagePrefix]
      );
      const pageFiles = (await readdir(directory))
        .filter((name) => /^page-\d+\.jpg$/.test(name))
        .sort((left, right) => this.pageNumber(left) - this.pageNumber(right));
      if (pageFiles.length !== pageCount) {
        throw new IngestError('DECK_RENDER_INCOMPLETE', 'Không kết xuất đủ các trang của tài liệu.');
      }

      // Claude CLI reads pages Tesseract could not, on the deck owner's tutor access (DECK_OCR_FALLBACK).
      const ocrOwner = this.config.get('DECK_OCR_FALLBACK', { infer: true }) === 'CLAUDE_CLI'
        ? await this.prisma.user.findUnique({ where: { id: processingJob.ownerId }, select: { id: true, email: true } })
        : null;
      const slides: Array<{
        deckId: string;
        index: number;
        text: string;
        textSource: string;
        textHash: string;
        imageKey: string;
        thumbKey: string;
      }> = [];
      for (let offset = 0; offset < pageFiles.length; offset += 1) {
        const index = offset + 1;
        const image = await readFile(join(directory, pageFiles[offset]!));
        const thumbnail = await sharp(image)
          .resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 76, mozjpeg: true })
          .toBuffer();
        const { text, textSource } = await this.pageText(pdfPath, index, join(directory, pageFiles[offset]!), ocrOwner, image);
        const root = `users/${processingJob.ownerId}/weeks/${deck.weekId}/decks/${deck.id}/slides/${index}`;
        const imageKey = `${root}/image.jpg`;
        const thumbKey = `${root}/thumbnail.jpg`;
        await this.storage.put(imageKey, image, 'image/jpeg');
        createdKeys.push(imageKey);
        await this.storage.put(thumbKey, thumbnail, 'image/jpeg');
        createdKeys.push(thumbKey);
        slides.push({
          deckId: deck.id,
          index,
          text,
          textSource,
          textHash: createHash('sha256').update(text).digest('hex'),
          imageKey,
          thumbKey
        });
      }

      const minCharacters = this.config.get('MATCH_MIN_OCR_CHARACTERS', { infer: true });
      const emptyTextPages = slides.filter((slide) => slide.text.length < minCharacters).length;
      // Still empty after OCR: such pages can never be matched to a capture.
      if (emptyTextPages > 0) this.logger.warn(`deck.emptyTextPages deck=${deck.id} pages=${emptyTextPages}/${pageCount}`);
      await this.prisma.$transaction(async (database) => {
        await database.slide.deleteMany({ where: { deckId: deck.id } });
        await database.slide.createMany({ data: slides });
        await database.deck.update({
          where: { id: deck.id },
          data: { status: 'READY', pageCount, errorCode: null, errorMessage: null }
        });
        await this.rematchPendingCaptures(database, deck.weekId);
        await database.processingJob.update({
          where: { id: processingJob.id },
          data: { status: 'SUCCEEDED', finishedAt: new Date(), errorCode: null, errorMessage: null }
        });
      });
    } catch (error) {
      await Promise.allSettled(createdKeys.map((key) => this.storage.delete(key)));
      const code = error instanceof IngestError ? error.code : 'DECK_INGEST_FAILED';
      const message = error instanceof Error ? error.message.slice(0, 500) : 'Xử lý tài liệu thất bại.';
      const deterministic = error instanceof IngestError;
      const finalAttempt = attempt.attemptsMade + 1 >= attempt.maxAttempts;
      if (!deterministic && !finalAttempt) {
        // BullMQ will retry; keep the deck PROCESSING so clients do not see
        // FAILED flip back to PROCESSING between attempts.
        await this.prisma.processingJob.update({
          where: { id: processingJob.id },
          data: { status: 'QUEUED', errorCode: code, errorMessage: message }
        });
        throw error;
      }
      await this.markFailed(processingJob.id, deck.id, code, message);
      throw deterministic ? new UnrecoverableError(`${code}: ${message}`) : error;
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  /**
   * Captures taken before any deck of the week was READY stay PENDING; give
   * them suggestions now. Never confirms: the user still picks a slide or NONE.
   */
  async rematchPendingCaptures(
    database: Pick<PrismaService, 'capture' | 'slide'>,
    weekId: string
  ): Promise<number> {
    const pending = await database.capture.findMany({
      where: { weekId, matchStatus: 'PENDING', ocrText: { not: '' } },
      select: { id: true, ocrText: true }
    });
    if (pending.length === 0) return 0;
    const slides = await database.slide.findMany({
      where: { deck: { weekId, status: 'READY' } },
      select: { id: true, text: true }
    });
    const minCharacters = this.config.get('MATCH_MIN_OCR_CHARACTERS', { infer: true });
    let suggested = 0;
    for (const capture of pending) {
      const best = rankSlides(capture.ocrText, slides, minCharacters)[0];
      if (!best) continue;
      const updated = await database.capture.updateMany({
        where: { id: capture.id, matchStatus: 'PENDING' },
        data: { matchStatus: 'SUGGESTED', matchScore: best.score }
      });
      suggested += updated.count;
    }
    return suggested;
  }

  async markFailed(processingJobId: string, deckId: string, code: string, message: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.deck.updateMany({
        where: { id: deckId, status: { in: ['UPLOADED', 'PROCESSING'] } },
        data: { status: 'FAILED', errorCode: code, errorMessage: message }
      }),
      this.prisma.processingJob.updateMany({
        where: { id: processingJobId, status: { in: ['QUEUED', 'RUNNING'] } },
        data: { status: 'FAILED', errorCode: code, errorMessage: message, finishedAt: new Date() }
      })
    ]);
  }

  async reconcileOrphans(existsInQueue: (processingJobId: string) => Promise<boolean>): Promise<number> {
    const candidates = await this.prisma.processingJob.findMany({
      where: {
        kind: 'DECK_INGEST',
        status: { in: ['QUEUED', 'RUNNING'] },
        createdAt: { lt: new Date(Date.now() - ORPHAN_GRACE_MS) }
      },
      select: { id: true, refId: true }
    });
    let failed = 0;
    for (const job of candidates) {
      if (await existsInQueue(job.id)) continue;
      await this.markFailed(
        job.id,
        job.refId,
        'DECK_JOB_LOST',
        'Tác vụ xử lý không còn trong hàng đợi.'
      );
      failed += 1;
    }
    return failed;
  }

  /**
   * The PDF text layer first; a page with almost none (a scan) is read by Tesseract from the page
   * image already rendered for the slide, then by Claude CLI when that is switched on and the owner
   * may use it. Any OCR failure keeps the best text so far: a page never fails the deck.
   */
  async pageText(
    pdfPath: string,
    index: number,
    imagePath: string,
    owner: { id: string; email: string } | null = null,
    image: Buffer | null = null
  ): Promise<{ text: string; textSource: 'PDF_TEXT' | 'TESSERACT' | 'CLAUDE_CLI' }> {
    const minCharacters = this.config.get('MATCH_MIN_OCR_CHARACTERS', { infer: true });
    const { stdout } = await this.runTool(
      this.config.get('PDFTOTEXT_BIN', { infer: true }),
      ['-f', String(index), '-l', String(index), '-layout', pdfPath, '-']
    );
    let best: { text: string; textSource: 'PDF_TEXT' | 'TESSERACT' | 'CLAUDE_CLI' } = { text: clean(stdout), textSource: 'PDF_TEXT' };
    if (best.text.length >= minCharacters) return best;
    let confident = false;
    try {
      // shortcut: OCR runs on the 150 dpi slide render, re-render the page at 300 dpi if real scans read poorly
      const { stdout: tsv } = await this.runTool(this.config.get('TESSERACT_BIN', { infer: true }), [imagePath, '-', '-l', 'vie+eng', 'tsv']);
      const read = readTesseractTsv(tsv);
      confident = read.confidence >= TESSERACT_MIN_CONFIDENCE;
      if (read.text.length > best.text.length) best = { text: read.text, textSource: 'TESSERACT' };
    } catch (error) {
      this.logger.warn(`deck.ocrFailed page=${index} ${error instanceof Error ? error.message.slice(0, 200) : String(error)}`);
    }
    const enough = best.text.length >= minCharacters && confident;
    if (enough || !owner || !image || this.config.get('DECK_OCR_FALLBACK', { infer: true }) !== 'CLAUDE_CLI') return best;
    try {
      const read = clean(await this.ocr.readImage(owner, { mediaType: 'image/jpeg', data: image }));
      // Low-confidence Tesseract text is mostly noise: a usable Claude read replaces it even when shorter.
      if (read.length > best.text.length || (!confident && read.length >= minCharacters)) best = { text: read, textSource: 'CLAUDE_CLI' };
    } catch (error) {
      this.logger.warn(`deck.claudeOcrFailed page=${index} ${error instanceof Error ? error.message.slice(0, 200) : String(error)}`);
    }
    return best;
  }

  private runTool(command: string, args: string[]) {
    return run(command, args, {
      timeout: this.config.get('DECK_TOOL_TIMEOUT_MS', { infer: true }),
      maxBuffer: 20 * 1024 * 1024,
      encoding: 'utf8'
    });
  }

  private pageNumber(name: string): number {
    return Number(/page-(\d+)\.jpg/.exec(name)?.[1] ?? 0);
  }
}
