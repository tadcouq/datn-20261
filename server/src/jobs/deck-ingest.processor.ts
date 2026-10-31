import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import sharp from 'sharp';
import type { Environment } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import type { DeckIngestJobData } from './queue.constants';

const run = promisify(execFile);
const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

class IngestError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

@Injectable()
export class DeckIngestProcessor {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly config: ConfigService<Environment, true>
  ) {}

  async process(data: DeckIngestJobData): Promise<void> {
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
        await this.runTool(
          this.config.get('LIBREOFFICE_BIN', { infer: true }),
          ['--headless', '--convert-to', 'pdf', '--outdir', directory, inputPath]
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

      const slides: Array<{
        deckId: string;
        index: number;
        text: string;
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
        const { stdout: extracted } = await this.runTool(
          this.config.get('PDFTOTEXT_BIN', { infer: true }),
          ['-f', String(index), '-l', String(index), '-layout', pdfPath, '-']
        );
        const text = extracted.replace(/\s+/g, ' ').trim();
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
          textHash: createHash('sha256').update(text).digest('hex'),
          imageKey,
          thumbKey
        });
      }

      await this.prisma.$transaction(async (database) => {
        await database.slide.deleteMany({ where: { deckId: deck.id } });
        await database.slide.createMany({ data: slides });
        await database.deck.update({
          where: { id: deck.id },
          data: { status: 'READY', pageCount, errorCode: null, errorMessage: null }
        });
        await database.processingJob.update({
          where: { id: processingJob.id },
          data: { status: 'SUCCEEDED', finishedAt: new Date(), errorCode: null, errorMessage: null }
        });
      });
    } catch (error) {
      await Promise.allSettled(createdKeys.map((key) => this.storage.delete(key)));
      const code = error instanceof IngestError ? error.code : 'DECK_INGEST_FAILED';
      const message = error instanceof Error ? error.message.slice(0, 500) : 'Xử lý tài liệu thất bại.';
      await this.prisma.$transaction([
        this.prisma.deck.update({
          where: { id: deck.id },
          data: { status: 'FAILED', errorCode: code, errorMessage: message }
        }),
        this.prisma.processingJob.update({
          where: { id: processingJob.id },
          data: { status: 'FAILED', errorCode: code, errorMessage: message, finishedAt: new Date() }
        })
      ]);
      throw error;
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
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
