import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import { Prisma } from '@prisma/client';
import { DomainException } from '../common/domain.exception';
import { DecksService } from './decks.service';

const ownerId = '20c498ea-eb26-4496-b72b-38c8783da92a';
const weekId = '6bde7b90-f4c7-4baf-8654-c47f569faf92';
const key = 'f22b672e-43fd-4c8d-9141-2441172b12b3';
const existingDeckId = '2907479c-67b6-45ae-a7d1-90a320fab919';
const existingJobId = 'bf4470b5-71cb-4d92-ae50-0150fc9ad051';
const now = new Date('2026-10-30T00:00:00.000Z');

function pdf(contents = 'same') {
  const buffer = Buffer.from(`%PDF-1.7\n${contents}`);
  return {
    buffer,
    size: buffer.length,
    originalname: 'lecture.pdf'
  } as Express.Multer.File;
}

function deck(file = pdf()) {
  return {
    id: existingDeckId,
    weekId,
    fileName: file.originalname,
    fileHash: createHash('sha256').update(file.buffer).digest('hex'),
    sourceKey: 'source.pdf',
    mimeType: 'application/pdf',
    byteSize: file.size,
    status: 'READY',
    pageCount: 3,
    errorCode: null,
    errorMessage: null,
    createdAt: now,
    updatedAt: now
  };
}

function job(idempotencyKey = key, refId = existingDeckId) {
  return {
    id: existingJobId,
    ownerId,
    kind: 'DECK_INGEST',
    refId,
    idempotencyKey,
    status: 'SUCCEEDED',
    attempts: 1,
    errorCode: null,
    errorMessage: null,
    createdAt: now,
    startedAt: now,
    finishedAt: now
  };
}

function service(prisma: any) {
  return new DecksService(
    prisma,
    { assertWeekOwner: async () => undefined } as any,
    { put: async () => undefined, delete: async () => undefined } as any,
    { enqueueDeckIngest: async () => undefined } as any,
    { get: () => 50 * 1024 * 1024 } as any
  );
}

function uniqueError(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '6.19.3'
  });
}

describe('DecksService.create global idempotency ownership', () => {
  it('rejects an active Share reservation before creating a deck', async () => {
    const file = pdf();
    const prisma = {
      idempotencyRecord: {
        findUnique: async () => ({
          key,
          userId: ownerId,
          fingerprint: 'share:fingerprint',
          response: { kind: 'SHARE_CREATE', shareId: 'share' },
          expiresAt: new Date(Date.now() + 86_400_000)
        })
      }
    };

    await assert.rejects(
      service(prisma).create({ ownerId, weekId, idempotencyKey: key, file }),
      (error: unknown) => error instanceof DomainException
        && error.getStatus() === 409
        && (error.getResponse() as { code: string }).code === 'IDEMPOTENCY_KEY_REUSED'
    );
  });

  it('rejects an active reservation owned by another user', async () => {
    const file = pdf();
    const prisma = {
      idempotencyRecord: {
        findUnique: async () => ({
          key,
          userId: 'b1d37d8d-d03c-4512-a456-a15bb3b4de70',
          fingerprint: 'deck-upload:fingerprint',
          response: { kind: 'DECK_UPLOAD', deckId: existingDeckId, jobId: existingJobId },
          expiresAt: new Date(Date.now() + 86_400_000)
        })
      }
    };

    await assert.rejects(
      service(prisma).create({ ownerId, weekId, idempotencyKey: key, file }),
      (error: unknown) => error instanceof DomainException && error.getStatus() === 409
    );
  });

  it('creates the canonical Deck reservation transactionally', async () => {
    const file = pdf();
    let reservation: any;
    const createdDeck = deck(file);
    const createdJob = job();
    const database = {
      deck: { create: async () => createdDeck },
      processingJob: {
        create: async ({ data }: any) => {
          assert.notEqual(data.idempotencyKey, key);
          return createdJob;
        }
      },
      idempotencyRecord: {
        create: async ({ data }: any) => { reservation = data; return data; }
      }
    };
    const prisma = {
      idempotencyRecord: { findUnique: async () => null },
      processingJob: { findUnique: async () => null },
      deck: { findUnique: async () => null },
      $transaction: async (operation: any) => operation(database)
    };

    const result = await service(prisma).create({ ownerId, weekId, idempotencyKey: key, file });

    assert.equal(result.jobId, existingJobId);
    assert.equal(reservation.key, key);
    assert.equal(reservation.userId, ownerId);
    assert.equal(reservation.response.kind, 'DECK_UPLOAD');
    assert.equal(reservation.response.deckId, existingDeckId);
    assert.equal(reservation.response.jobId, existingJobId);
    assert.ok(reservation.expiresAt.getTime() >= Date.now() + 86_399_000);
  });

  it('does not replay an expired Deck reservation', async () => {
    const file = pdf();
    const prisma = {
      idempotencyRecord: {
        findUnique: async () => ({
          key,
          userId: ownerId,
          fingerprint: 'deck-upload:expired',
          response: { kind: 'DECK_UPLOAD', deckId: existingDeckId, jobId: existingJobId },
          expiresAt: new Date(Date.now() - 1)
        })
      },
      processingJob: { findUnique: async () => null },
      deck: { findUnique: async () => null },
      $transaction: async () => { throw new Error('continued beyond expired reservation'); }
    };

    await assert.rejects(
      service(prisma).create({ ownerId, weekId, idempotencyKey: key, file }),
      /continued beyond expired reservation/
    );
  });

  it('atomically replaces an expired canonical reservation without reusing its durable job key', async () => {
    const file = pdf('replacement');
    const expired = {
      key,
      userId: ownerId,
      fingerprint: 'expired',
      response: { kind: 'DECK_UPLOAD', deckId: existingDeckId, jobId: existingJobId },
      expiresAt: new Date(Date.now() - 1)
    };
    let deleted = false;
    const createdDeck = deck(file);
    const createdJob = job('internal-job-key', createdDeck.id);
    const database = {
      idempotencyRecord: {
        deleteMany: async ({ where }: any) => {
          assert.equal(where.key, key);
          assert.equal(where.expiresAt, expired.expiresAt);
          deleted = true;
          return { count: 1 };
        },
        create: async () => {
          assert.equal(deleted, true);
          return {};
        }
      },
      deck: { create: async () => createdDeck },
      processingJob: {
        create: async ({ data }: any) => {
          assert.notEqual(data.idempotencyKey, key);
          return createdJob;
        }
      }
    };
    const prisma = {
      idempotencyRecord: { findUnique: async () => expired },
      processingJob: { findUnique: async () => job() },
      deck: { findUnique: async () => null },
      $transaction: async (operation: any) => operation(database)
    };

    const result = await service(prisma).create({ ownerId, weekId, idempotencyKey: key, file });

    assert.equal(result.jobId, existingJobId);
    assert.equal(deleted, true);
  });

  it('atomically replaces an expired alias reservation for an existing deck', async () => {
    const file = pdf();
    const existingDeck = deck(file);
    const canonicalJob = job('canonical-job-key');
    const expired = {
      key,
      userId: ownerId,
      fingerprint: 'expired',
      response: { kind: 'DECK_UPLOAD', deckId: existingDeckId, jobId: existingJobId },
      expiresAt: new Date(Date.now() - 1)
    };
    let activeRecord: any = expired;
    const database = {
      idempotencyRecord: {
        deleteMany: async ({ where }: any) => {
          assert.equal(where.key, key);
          assert.equal(where.expiresAt, expired.expiresAt);
          activeRecord = null;
          return { count: 1 };
        },
        create: async ({ data }: any) => {
          assert.equal(activeRecord, null);
          activeRecord = data;
          return data;
        }
      }
    };
    const prisma = {
      idempotencyRecord: { findUnique: async () => activeRecord },
      processingJob: {
        findUnique: async () => null,
        findFirst: async () => canonicalJob
      },
      deck: { findUnique: async () => existingDeck },
      $transaction: async (operation: any) => operation(database)
    };

    const result = await service(prisma).create({ ownerId, weekId, idempotencyKey: key, file });

    assert.equal(result.jobId, canonicalJob.id);
    assert.deepEqual(activeRecord.response, {
      kind: 'DECK_UPLOAD',
      deckId: existingDeck.id,
      jobId: canonicalJob.id
    });
  });

  it('does not replay an active Deck reservation whose deck is missing', async () => {
    const file = pdf();
    const fingerprint = createHash('sha256')
      .update('DECK_UPLOAD')
      .update(ownerId)
      .update(weekId)
      .update(createHash('sha256').update(file.buffer).digest('hex'))
      .digest('hex');
    const prisma = {
      idempotencyRecord: {
        findUnique: async () => ({
          key,
          userId: ownerId,
          fingerprint,
          response: { kind: 'DECK_UPLOAD', deckId: existingDeckId, jobId: existingJobId },
          expiresAt: new Date(Date.now() + 86_400_000)
        })
      },
      deck: { findUnique: async () => null }
    };

    await assert.rejects(
      service(prisma).create({ ownerId, weekId, idempotencyKey: key, file }),
      (error: unknown) => error instanceof DomainException
        && (error.getResponse() as { code: string }).code === 'IDEMPOTENCY_RESOURCE_MISSING'
    );
  });
});

describe('DecksService.create idempotency', () => {
  it('replays success when a concurrent request wins with the same key and payload', async () => {
    const file = pdf();
    const existingDeck = deck(file);
    let keyLookup = 0;
    const prisma = {
      idempotencyRecord: { findUnique: async () => null },
      processingJob: {
        findUnique: async () => (++keyLookup === 1 ? null : job()),
        findFirst: async () => null
      },
      deck: {
        findUnique: async ({ where }: any) => where.id === existingDeckId ? existingDeck : null
      },
      $transaction: async () => { throw uniqueError(); }
    };

    const result = await service(prisma).create({ ownerId, weekId, idempotencyKey: key, file });

    assert.equal(result.id, existingDeckId);
    assert.equal(result.jobId, existingJobId);
  });

  it('returns conflict when a concurrent request wins with the same key and a different payload', async () => {
    const file = pdf('new payload');
    const existingDeck = deck(pdf('old payload'));
    let keyLookup = 0;
    const prisma = {
      idempotencyRecord: { findUnique: async () => null },
      processingJob: {
        findUnique: async () => (++keyLookup === 1 ? null : job()),
        findFirst: async () => null
      },
      deck: {
        findUnique: async ({ where }: any) => where.id === existingDeckId ? existingDeck : null
      },
      $transaction: async () => { throw uniqueError(); }
    };

    await assert.rejects(
      service(prisma).create({ ownerId, weekId, idempotencyKey: key, file }),
      (error: unknown) => error instanceof DomainException
        && error.getStatus() === 409
        && (error.getResponse() as { code: string }).code === 'IDEMPOTENCY_KEY_REUSED'
    );
  });

  it('binds the requested key when a concurrent upload wins the content hash with another key', async () => {
    const file = pdf();
    const existingDeck = deck(file);
    const canonicalJob = job('canonical-key');
    let deckLookup = 0;
    let record: any = null;
    const prisma = {
      idempotencyRecord: {
        findUnique: async () => record,
        create: async ({ data }: any) => {
          record = data;
          return data;
        }
      },
      processingJob: {
        findUnique: async () => null,
        findFirst: async () => canonicalJob
      },
      deck: {
        findUnique: async ({ where }: any) => {
          if (where.weekId_fileHash) return ++deckLookup === 1 ? null : existingDeck;
          return null;
        }
      },
      $transaction: async () => { throw uniqueError(); }
    };

    const result = await service(prisma).create({ ownerId, weekId, idempotencyKey: key, file });

    assert.equal(result.id, existingDeckId);
    assert.equal(result.jobId, existingJobId);
    assert.deepEqual(record.response, { kind: 'DECK_UPLOAD', deckId: existingDeckId, jobId: existingJobId });
  });

  for (const [deckStatus, jobStatus] of [
    ['UPLOADED', 'QUEUED'],
    ['PROCESSING', 'RUNNING'],
    ['READY', 'SUCCEEDED'],
    ['FAILED', 'FAILED']
  ] as const) {
    it(`binds a new key to the canonical ${jobStatus} job for a ${deckStatus} deck`, async () => {
      const file = pdf();
      const existingDeck = {
        ...deck(file),
        status: deckStatus,
        errorCode: deckStatus === 'FAILED' ? 'DECK_INGEST_FAILED' : null,
        errorMessage: deckStatus === 'FAILED' ? 'failed' : null
      };
      const canonicalJob = { ...job('canonical-key'), status: jobStatus };
      let record: any = null;
      let createdProcessingJobs = 0;
      let enqueueCount = 0;
      const prisma = {
        idempotencyRecord: {
          findUnique: async () => record,
          create: async ({ data }: any) => {
            record = { ...data, response: data.response };
            return record;
          }
        },
        processingJob: {
          findUnique: async () => null,
          findFirst: async () => canonicalJob,
          create: async () => { createdProcessingJobs += 1; throw new Error('must not create alias job'); }
        },
        deck: {
          findUnique: async () => existingDeck
        }
      };
      const decks = new DecksService(
        prisma as any,
        { assertWeekOwner: async () => undefined } as any,
        { put: async () => undefined, delete: async () => undefined } as any,
        { enqueueDeckIngest: async () => { enqueueCount += 1; } } as any,
        { get: () => 50 * 1024 * 1024 } as any
      );

      const result = await decks.create({ ownerId, weekId, idempotencyKey: key, file });

      assert.equal(result.jobId, canonicalJob.id);
      assert.deepEqual(record.response, { kind: 'DECK_UPLOAD', deckId: existingDeckId, jobId: canonicalJob.id });
      assert.equal(createdProcessingJobs, 0);
      assert.equal(enqueueCount, 0);
    });
  }

  it('replays a binding created concurrently after nested P2002', async () => {
    const file = pdf();
    const existingDeck = { ...deck(file), status: 'PROCESSING' };
    const canonicalJob = { ...job('canonical-key'), status: 'RUNNING' };
    let recordLookup = 0;
    const binding = {
      key,
      userId: ownerId,
      fingerprint: createHash('sha256').update('DECK_UPLOAD').update(ownerId).update(weekId).update(existingDeck.fileHash).digest('hex'),
      statusCode: 201,
      response: { kind: 'DECK_UPLOAD', deckId: existingDeckId, jobId: canonicalJob.id },
      expiresAt: new Date(Date.now() + 86_400_000)
    };
    const prisma = {
      idempotencyRecord: {
        findUnique: async () => (++recordLookup === 1 ? null : binding),
        create: async () => { throw uniqueError(); }
      },
      processingJob: {
        findUnique: async () => null,
        findFirst: async () => canonicalJob
      },
      deck: {
        findUnique: async () => existingDeck
      }
    };

    const result = await service(prisma).create({ ownerId, weekId, idempotencyKey: key, file });

    assert.equal(result.jobId, canonicalJob.id);
    assert.equal(result.id, existingDeckId);
  });
});

describe('DecksService.list', () => {
  it('loads the latest ingest job for all decks in one query', async () => {
    const secondDeckId = '6c0f7ad4-7a43-4f87-9f3e-8f1d4a2f6c11';
    let jobQueries = 0;
    const prisma = {
      deck: {
        findMany: async () => [
          { ...deck(), _count: { slides: 3 } },
          { ...deck(), id: secondDeckId, _count: { slides: 0 } }
        ]
      },
      processingJob: {
        findMany: async ({ where }: any) => {
          jobQueries += 1;
          assert.deepEqual(where.refId.in, [existingDeckId, secondDeckId]);
          return [
            { id: 'newest-a', refId: existingDeckId },
            { id: 'older-a', refId: existingDeckId }
          ];
        },
        findFirst: async () => { throw new Error('N+1 query'); }
      }
    };

    const result = await service(prisma).list(ownerId, weekId);

    assert.equal(jobQueries, 1);
    assert.deepEqual(result.map((item) => [item.id, item.jobId, item.slideCount]), [
      [existingDeckId, 'newest-a', 3],
      [secondDeckId, null, 0]
    ]);
  });
});
