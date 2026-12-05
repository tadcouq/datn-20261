import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 86_400_000;
const MAX_SIZE = 100;

type PageQuery = { page?: string | number; size?: string | number };

function paging(query: PageQuery, fallback: number) {
  const size = Math.min(MAX_SIZE, Math.max(1, Math.floor(Number(query.size)) || fallback));
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  return { size, page, skip: (page - 1) * size };
}

const money = (value: unknown) => (value === null || value === undefined ? 0 : Number(value));
const round4 = (value: number) => Math.round(value * 10_000) / 10_000;
const latest = (...dates: Array<Date | null | undefined>) =>
  dates.reduce<Date | null>((best, date) => (date && (!best || date > best) ? date : best), null);

/** Read-only activity views for the self-hosting owner: who studies, what the tutor costs, what admins changed. */
@Injectable()
export class AdminActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async users(query: PageQuery & { q?: string }, now = new Date()) {
    const { size, page, skip } = paging(query, 25);
    const q = query.q?.trim();
    const where = {
      deletedAt: null,
      ...(q ? { OR: [{ email: { contains: q, mode: 'insensitive' as const } }, { displayName: { contains: q, mode: 'insensitive' as const } }] } : {})
    };
    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({ where, orderBy: { createdAt: 'asc' }, skip, take: size, select: { id: true, email: true, displayName: true, createdAt: true, tutorOptIn: true } })
    ]);
    const ids = users.map((user) => user.id);
    const since30 = new Date(now.getTime() - 30 * DAY_MS);
    const since7 = new Date(now.getTime() - 7 * DAY_MS);
    // shortcut: reviews and sessions of the last 30 days are loaded for the page's users; move to SQL GROUP BY if a server grows past a few thousand reviews a month.
    const [courses, cards, reviews, sessions, captures] = await Promise.all([
      this.prisma.course.groupBy({ by: ['ownerId'], where: { ownerId: { in: ids }, archivedAt: null }, _count: { _all: true } }),
      this.prisma.card.groupBy({ by: ['ownerId'], where: { ownerId: { in: ids }, state: 'ACCEPTED' }, _count: { _all: true } }),
      this.prisma.cardReview.findMany({ where: { reviewedAt: { gte: since30 }, card: { ownerId: { in: ids } } }, select: { reviewedAt: true, card: { select: { ownerId: true } } } }),
      this.prisma.tutorSession.findMany({ where: { ownerId: { in: ids }, createdAt: { gte: since30 } }, select: { ownerId: true, createdAt: true, costUsd: true } }),
      this.prisma.capture.groupBy({ by: ['ownerId'], where: { ownerId: { in: ids } }, _max: { createdAt: true } })
    ]);
    const count = (rows: Array<{ ownerId: string; _count: { _all: number } }>, id: string) => rows.find((row) => row.ownerId === id)?._count._all ?? 0;
    return {
      total, page, size,
      rows: users.map((user) => {
        const own = reviews.filter((review) => review.card.ownerId === user.id);
        const ownSessions = sessions.filter((session) => session.ownerId === user.id);
        const lastActive = latest(
          ...own.map((review) => review.reviewedAt),
          ...ownSessions.map((session) => session.createdAt),
          captures.find((row) => row.ownerId === user.id)?._max.createdAt
        );
        return {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          createdAt: user.createdAt.toISOString(),
          tutorOptIn: user.tutorOptIn,
          courses: count(courses as never, user.id),
          acceptedCards: count(cards as never, user.id),
          reviews7d: own.filter((review) => review.reviewedAt >= since7).length,
          reviews30d: own.length,
          tutorSessions30d: ownSessions.length,
          tutorCostUsd30d: round4(ownSessions.reduce((sum, session) => sum + money(session.costUsd), 0)),
          // Only the last 30 days of reviews and sessions are read; older activity shows as null.
          lastActiveAt: lastActive?.toISOString() ?? null
        };
      })
    };
  }

  async usage(now = new Date()) {
    const rows = await this.prisma.tutorSession.findMany({
      where: { createdAt: { gte: new Date(now.getTime() - 30 * DAY_MS) } },
      select: { runtime: true, createdAt: true, inputTokens: true, outputTokens: true, costUsd: true }
    });
    const window = (days: number) => {
      const since = new Date(now.getTime() - days * DAY_MS);
      const picked = rows.filter((row) => row.createdAt >= since);
      return {
        sessions: picked.length,
        inputTokens: picked.reduce((sum, row) => sum + row.inputTokens, 0),
        outputTokens: picked.reduce((sum, row) => sum + row.outputTokens, 0),
        costUsd: round4(picked.reduce((sum, row) => sum + money(row.costUsd), 0))
      };
    };
    const byRuntime = new Map<string, { runtime: string; sessions: number; costUsd: number }>();
    for (const row of rows) {
      const entry = byRuntime.get(row.runtime) ?? { runtime: row.runtime, sessions: 0, costUsd: 0 };
      entry.sessions += 1;
      entry.costUsd = round4(entry.costUsd + money(row.costUsd));
      byRuntime.set(row.runtime, entry);
    }
    return { day: window(1), week: window(7), month: window(30), byRuntime: [...byRuntime.values()].sort((a, b) => a.runtime.localeCompare(b.runtime)) };
  }

  async audit(query: PageQuery & { action?: string }) {
    const { size, page, skip } = paging(query, 50);
    const action = query.action?.trim();
    const where = action ? { action: { contains: action, mode: 'insensitive' as const } } : {};
    const [total, rows] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: size, include: { actor: { select: { email: true } } } })
    ]);
    return {
      total, page, size,
      rows: rows.map((row) => ({
        id: String(row.id),
        action: row.action,
        resourceType: row.resourceType,
        resourceId: row.resourceId,
        metadata: row.metadata,
        createdAt: row.createdAt.toISOString(),
        actor: row.actor?.email ?? null
      }))
    };
  }
}
