import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { authSourceOf } from '../ai/claude-cli/child-env';
import { ClaudeLoginService } from '../ai/claude-cli/login';
import { ClaudeReadinessService } from '../ai/claude-cli/readiness.service';
import type { Environment } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { StatusService } from '../status/status.service';
import { layoutPlan } from '../tutor/plan-layout';

/** Backs the /admin web console: server overview, the Claude CLI login, tutor sessions. */
@Injectable()
export class AdminConsoleService {
  constructor(
    private readonly config: ConfigService<Environment, true>,
    private readonly prisma: PrismaService,
    private readonly status: StatusService,
    private readonly readiness: ClaudeReadinessService,
    private readonly login: ClaudeLoginService
  ) {}

  overview() {
    return this.status.snapshot();
  }

  async claude(force = false) {
    const [readiness, auth] = await Promise.all([this.readiness.get(force), this.login.authStatus()]);
    return {
      enabled: this.config.get('CLAUDE_AGENT_ENABLED', { infer: true }),
      model: this.config.get('CLAUDE_CLI_MODEL', { infer: true }),
      authSource: authSourceOf(process.env),
      tutorForMembers: (await this.setting()).tutorForMembers,
      tutorOptInCount: await this.prisma.user.count({ where: { tutorOptIn: true, deletedAt: null } }),
      readiness,
      auth,
      login: this.login.current()
    };
  }

  /** Opens or closes the tutor for members. Existing lessons stay with their owners. */
  async setTutorForMembers(adminId: string, tutorForMembers: boolean) {
    await this.prisma.serverSetting.upsert({ where: { id: 1 }, create: { id: 1, tutorForMembers }, update: { tutorForMembers } });
    await this.audit(adminId, 'CLAUDE_ACCESS_CHANGED', { tutorForMembers: String(tutorForMembers) });
    return { tutorForMembers };
  }

  async sharing() {
    const [setting, sharedCourses] = await Promise.all([
      this.setting(),
      this.prisma.course.count({ where: { sharedWithServer: true, archivedAt: null, mode: { not: 'TUTOR_FREE' } } })
    ]);
    return { courseSharing: setting.courseSharing, sharedCourses };
  }

  /** Hides or shows every shared course; each course keeps its own flag. */
  async setCourseSharing(adminId: string, courseSharing: boolean) {
    await this.prisma.serverSetting.upsert({ where: { id: 1 }, create: { id: 1, courseSharing }, update: { courseSharing } });
    await this.audit(adminId, 'COURSE_SHARING_CHANGED', { courseSharing: String(courseSharing) }, 'ServerSetting');
    return { courseSharing };
  }

  private setting() {
    return this.prisma.serverSetting.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  }

  async startLogin(adminId: string) {
    const ticket = await this.login.start();
    await this.audit(adminId, 'CLAUDE_LOGIN_STARTED');
    return ticket;
  }

  async submitLoginCode(adminId: string, loginId: string, code: string) {
    try {
      const auth = await this.login.submitCode(loginId, code);
      await this.audit(adminId, 'CLAUDE_LOGIN_COMPLETED', { email: auth.email ?? null });
      return { auth };
    } catch (error) {
      await this.audit(adminId, 'CLAUDE_LOGIN_FAILED');
      throw error;
    } finally {
      this.readiness.invalidate();
    }
  }

  cancelLogin(loginId: string) {
    this.login.cancel(loginId);
    return { cancelled: true };
  }

  async logout(adminId: string) {
    try {
      await this.login.logout();
    } finally {
      this.readiness.invalidate();
    }
    await this.audit(adminId, 'CLAUDE_LOGOUT');
    return { loggedOut: true };
  }

  async tutorSessions() {
    const rows = await this.prisma.tutorSession.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { owner: { select: { email: true } }, week: { select: { title: true } } }
    });
    return rows.map((row) => sessionRow(row));
  }

  /** One tutor session with its preferences, plan nodes and the graph layout the web draws. */
  async tutorSession(id: string) {
    const row = await this.prisma.tutorSession.findUnique({
      where: { id },
      include: {
        owner: { select: { email: true } },
        week: { select: { title: true } },
        nodes: { orderBy: { key: 'asc' } }
      }
    }).catch(() => null);
    if (!row) throw new NotFoundException('Không tìm thấy phiên gia sư.');
    const nodes = row.nodes.map((node) => ({
      key: node.key, title: node.title, status: node.status, note: node.note, summary: node.summary,
      quizTarget: node.quizTarget, quizAsked: node.quizAsked, dependsOn: node.dependsOn
    }));
    return { session: sessionRow(row), preferences: row.preferences, nodes, layout: layoutPlan(nodes) };
  }

  private async audit(actorId: string, action: string, metadata?: Record<string, string | null>, resourceType = 'ClaudeAgent') {
    await this.prisma.auditLog.create({ data: { actorId, action, resourceType, ...(metadata ? { metadata } : {}) } });
  }
}

function sessionRow(row: {
  id: string; goal: string; phase: string; status: string; model: string | null; inputTokens: number; outputTokens: number;
  costUsd: unknown; lastError: string | null; createdAt: Date; endedAt: Date | null; owner: { email: string }; week: { title: string };
}) {
  return {
    id: row.id,
    owner: row.owner.email,
    week: row.week.title,
    goal: row.goal,
    phase: row.phase,
    status: row.status,
    model: row.model,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    costUsd: row.costUsd === null ? null : Number(row.costUsd),
    lastError: row.lastError,
    createdAt: row.createdAt,
    endedAt: row.endedAt
  };
}
