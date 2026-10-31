import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import { Prisma } from '@prisma/client';
import { DomainException } from '../common/domain.exception';
import { SharesService } from './shares.service';

const userId = '20c498ea-eb26-4496-b72b-38c8783da92a';
const groupId = 'c1257a91-9710-4f8d-b50e-0f83031c44bc';
const key = 'f22b672e-43fd-4c8d-9141-2441172b12b3';

function service(record: any, deleted: string[] = []) {
  return new SharesService(
    {
      idempotencyRecord: {
        findUnique: async () => record,
        delete: async ({ where }: any) => { deleted.push(where.key); }
      }
    } as any,
    { assertMember: async () => undefined } as any,
    {} as any,
    { get: () => 10 * 1024 * 1024 } as any
  );
}

function input() {
  const buffer = Buffer.from('not decoded because reservation conflicts first');
  return {
    userId,
    groupId,
    idempotencyKey: key,
    dto: {
      clientMediaId: '4b5ed383-c619-4bb1-b4ae-7f46db1dfe67',
      capturedAt: '2026-10-30T00:00:00.000Z',
      width: 100,
      height: 100
    },
    file: { buffer, size: buffer.length } as Express.Multer.File
  };
}

describe('SharesService global idempotency ownership', () => {
  it('rejects an active Deck reservation without deleting it', async () => {
    const deleted: string[] = [];
    const record = {
      key,
      userId,
      fingerprint: 'deck-upload:fingerprint',
      response: { kind: 'DECK_UPLOAD', deckId: 'deck', jobId: 'job' },
      expiresAt: new Date(Date.now() + 86_400_000)
    };

    await assert.rejects(
      service(record, deleted).create(input()),
      (error: unknown) => error instanceof DomainException
        && error.getStatus() === 409
        && (error.getResponse() as { code: string }).code === 'IDEMPOTENCY_KEY_REUSED'
    );
    assert.deepEqual(deleted, []);
  });
  it('replays a legacy Share reservation without a kind discriminator', async () => {
    const share = {
      id: '78376a4a-5d1e-486f-b67b-a903183d45ab',
      groupId,
      ownerId: userId,
      clientMediaId: input().dto.clientMediaId,
      status: 'READY',
      width: 100,
      height: 100,
      thumbnailKey: 'thumb',
      createdAt: new Date(),
      deletedAt: null
    };
    const request = input();
    const legacyFingerprint = createHash('sha256')
      .update(userId)
      .update(groupId)
      .update(request.dto.clientMediaId)
      .update(request.dto.capturedAt)
      .update(String(request.dto.width))
      .update(String(request.dto.height))
      .update(request.file!.buffer)
      .digest('hex');
    const shares = new SharesService(
      {
        idempotencyRecord: { findUnique: async () => ({
          key, userId, fingerprint: legacyFingerprint, response: { shareId: share.id },
          expiresAt: new Date(Date.now() + 86_400_000)
        }) },
        share: { findUnique: async () => share }
      } as any,
      { assertMember: async () => undefined } as any,
      { signedGetUrl: async () => 'https://example.test/thumb' } as any,
      { get: () => 10 * 1024 * 1024 } as any
    );

    const result = await shares.create(request);

    assert.equal(result.id, share.id);
  });

  it('reserves a new key when READY content already exists', async () => {
    const existing = {
      id: '78376a4a-5d1e-486f-b67b-a903183d45ab', groupId, ownerId: userId,
      clientMediaId: input().dto.clientMediaId, status: 'READY', width: 100, height: 100,
      thumbnailKey: 'thumb', createdAt: new Date(), deletedAt: null
    };
    let reserved: any;
    const database = { idempotencyRecord: { create: async ({ data }: any) => { reserved = data; } } };
    const shares = new SharesService(
      {
        idempotencyRecord: { findUnique: async () => null },
        share: { findUnique: async () => existing },
        $transaction: async (operation: any) => operation(database)
      } as any,
      { assertMember: async () => undefined } as any,
      { signedGetUrl: async () => 'https://example.test/thumb' } as any,
      { get: () => 10 * 1024 * 1024 } as any
    );

    const result = await shares.create(input());

    assert.equal(result.id, existing.id);
    assert.deepEqual(reserved.response, { kind: 'SHARE_CREATE', shareId: existing.id });
  });

  it('replays a canonical create race after P2002 and removes its orphaned objects', async () => {
    const winner = {
      id: '78376a4a-5d1e-486f-b67b-a903183d45ab', groupId, ownerId: userId,
      clientMediaId: input().dto.clientMediaId, status: 'READY', width: 100, height: 100,
      thumbnailKey: 'winner-thumb', createdAt: new Date(), deletedAt: null
    };
    const request = input();
    const jpeg = Buffer.from('/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABgj/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABykX//Z', 'base64');
    request.file = { buffer: jpeg, size: jpeg.length } as Express.Multer.File;
    const fingerprint = createHash('sha256')
      .update('SHARE_CREATE').update(userId).update(groupId).update(request.dto.clientMediaId)
      .update(request.dto.capturedAt).update(String(request.dto.width)).update(String(request.dto.height))
      .update(request.file!.buffer).digest('hex');
    const record = {
      key, userId, fingerprint,
      response: { kind: 'SHARE_CREATE', shareId: winner.id },
      expiresAt: new Date(Date.now() + 86_400_000)
    };
    let lookup = 0;
    const deleted: string[] = [];
    const shares = new SharesService(
      {
        idempotencyRecord: { findUnique: async () => (++lookup === 1 ? null : record) },
        share: {
          findUnique: async ({ where }: any) => where.id === winner.id ? winner : null
        },
        $transaction: async () => {
          throw new Prisma.PrismaClientKnownRequestError('unique', {
            code: 'P2002', clientVersion: '6.19.3'
          });
        }
      } as any,
      { assertMember: async () => undefined } as any,
      {
        put: async () => undefined,
        delete: async (objectKey: string) => { deleted.push(objectKey); },
        signedGetUrl: async () => 'https://example.test/thumb'
      } as any,
      { get: () => 10 * 1024 * 1024 } as any
    );

    const result = await shares.create(request);

    assert.equal(result.id, winner.id);
    assert.equal(deleted.length, 2);
  });

  it('replays a same-key race after P2002 without leaking 500', async () => {
    const existing = {
      id: '78376a4a-5d1e-486f-b67b-a903183d45ab', groupId, ownerId: userId,
      clientMediaId: input().dto.clientMediaId, status: 'READY', width: 100, height: 100,
      thumbnailKey: 'thumb', createdAt: new Date(), deletedAt: null
    };
    let lookup = 0;
    const request = input();
    const fingerprint = createHash('sha256')
      .update('SHARE_CREATE').update(userId).update(groupId).update(request.dto.clientMediaId)
      .update(request.dto.capturedAt).update(String(request.dto.width)).update(String(request.dto.height))
      .update(request.file!.buffer).digest('hex');
    const record = { key, userId, fingerprint, response: { kind: 'SHARE_CREATE', shareId: existing.id }, expiresAt: new Date(Date.now() + 86_400_000) };
    const shares = new SharesService(
      {
        idempotencyRecord: {
          findUnique: async () => (++lookup === 1 ? null : record),
          create: async () => { throw new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: '6.19.3' }); }
        },
        share: { findUnique: async () => existing },
        $transaction: async (operation: any) => operation({ idempotencyRecord: { create: async () => { throw new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: '6.19.3' }); } } })
      } as any,
      { assertMember: async () => undefined } as any,
      { signedGetUrl: async () => 'https://example.test/thumb' } as any,
      { get: () => 10 * 1024 * 1024 } as any
    );

    const result = await shares.create(request);

    assert.equal(result.id, existing.id);
  });

});
