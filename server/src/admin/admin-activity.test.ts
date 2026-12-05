import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AdminActivityService } from './admin-activity.service';

const now = new Date('2026-12-05T12:00:00.000Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

describe('AdminActivityService.users', () => {
  it('pages users and adds their study and tutor activity', async () => {
    const seen: any = {};
    const prisma: any = {
      user: {
        count: async ({ where }: any) => { seen.where = where; return 2; },
        findMany: async ({ skip, take }: any) => {
          seen.page = { skip, take };
          return [
            { id: 'u1', email: 'a@x', displayName: 'An', createdAt: daysAgo(40), tutorOptIn: true },
            { id: 'u2', email: 'b@x', displayName: null, createdAt: daysAgo(10), tutorOptIn: false }
          ];
        }
      },
      course: { groupBy: async () => [{ ownerId: 'u1', _count: { _all: 2 } }] },
      card: { groupBy: async () => [{ ownerId: 'u1', _count: { _all: 30 } }, { ownerId: 'u2', _count: { _all: 4 } }] },
      cardReview: {
        findMany: async () => [
          { reviewedAt: daysAgo(1), card: { ownerId: 'u1' } },
          { reviewedAt: daysAgo(20), card: { ownerId: 'u1' } },
          { reviewedAt: daysAgo(3), card: { ownerId: 'u2' } }
        ]
      },
      tutorSession: { findMany: async () => [{ ownerId: 'u1', createdAt: daysAgo(2), costUsd: '0.5000' }, { ownerId: 'u1', createdAt: daysAgo(5), costUsd: null }] },
      capture: { groupBy: async () => [{ ownerId: 'u2', _max: { createdAt: daysAgo(0.5) } }] }
    };
    const service = new AdminActivityService(prisma);
    const result = await service.users({ page: '2', size: '1', q: 'an' }, now);
    assert.deepEqual(seen.page, { skip: 1, take: 1 });
    assert.ok(JSON.stringify(seen.where).includes('"contains":"an"'));
    assert.equal(result.total, 2);
    assert.deepEqual(result.rows[0], {
      id: 'u1', email: 'a@x', displayName: 'An', createdAt: daysAgo(40).toISOString(), tutorOptIn: true,
      courses: 2, acceptedCards: 30, reviews7d: 1, reviews30d: 2, tutorSessions30d: 2, tutorCostUsd30d: 0.5,
      lastActiveAt: daysAgo(1).toISOString()
    });
    assert.equal(result.rows[1]!.courses, 0);
    assert.equal(result.rows[1]!.lastActiveAt, daysAgo(0.5).toISOString());
  });
});

describe('AdminActivityService.usage', () => {
  it('sums tutor sessions, tokens and cost for 1, 7 and 30 days and per runtime', async () => {
    const prisma: any = {
      tutorSession: {
        findMany: async () => [
          { runtime: 'CLAUDE_CLI', createdAt: daysAgo(0.2), inputTokens: 100, outputTokens: 10, costUsd: '0.1000' },
          { runtime: 'CODEX_CLI', createdAt: daysAgo(3), inputTokens: 50, outputTokens: 5, costUsd: null },
          { runtime: 'CLAUDE_CLI', createdAt: daysAgo(20), inputTokens: 10, outputTokens: 1, costUsd: '1.2500' }
        ]
      }
    };
    const usage = await new AdminActivityService(prisma).usage(now);
    assert.deepEqual(usage.day, { sessions: 1, inputTokens: 100, outputTokens: 10, costUsd: 0.1 });
    assert.deepEqual(usage.week, { sessions: 2, inputTokens: 150, outputTokens: 15, costUsd: 0.1 });
    assert.deepEqual(usage.month, { sessions: 3, inputTokens: 160, outputTokens: 16, costUsd: 1.35 });
    assert.deepEqual(usage.byRuntime, [
      { runtime: 'CLAUDE_CLI', sessions: 2, costUsd: 1.35 },
      { runtime: 'CODEX_CLI', sessions: 1, costUsd: 0 }
    ]);
  });
});

describe('AdminActivityService.audit', () => {
  it('pages the audit log newest first with the actor email', async () => {
    let args: any;
    const prisma: any = {
      auditLog: {
        count: async () => 3,
        findMany: async (input: any) => {
          args = input;
          return [{ id: 7n, action: 'TUTOR_ACCESS', resourceType: 'ClaudeAgent', resourceId: null, metadata: { open: 'true' }, createdAt: daysAgo(1), actor: { email: 'o@x' } }];
        }
      }
    };
    const result = await new AdminActivityService(prisma).audit({ page: '1', size: '500', action: 'TUTOR' });
    assert.equal(args.take, 100);
    assert.deepEqual(args.orderBy, { createdAt: 'desc' });
    assert.ok(JSON.stringify(args.where).includes('TUTOR'));
    assert.deepEqual(result, {
      total: 3, page: 1, size: 100,
      rows: [{ id: '7', action: 'TUTOR_ACCESS', resourceType: 'ClaudeAgent', resourceId: null, metadata: { open: 'true' }, createdAt: daysAgo(1).toISOString(), actor: 'o@x' }]
    });
  });
});
