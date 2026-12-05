import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { authSourceOf } from '../ai/claude-cli/child-env';
import { TutorRuntimeRegistry } from '../ai/tutor-runtime/registry';
import { DEFAULT_RUNTIME_ID, type TutorRuntime } from '../ai/tutor-runtime/types';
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
    private readonly runtimes: TutorRuntimeRegistry
  ) {}

  overview() {
    return this.status.snapshot();
  }

  /** Every tutor runtime with its readiness, CLI login and whether it is the host's default. */
  async runtimeList(force = false) {
    const [active, setting, tutorOptInCount] = await Promise.all([
      this.runtimes.active(),
      this.setting(),
      this.prisma.user.count({ where: { tutorOptIn: true, deletedAt: null } })
    ]);
    const runtimes = await Promise.all(this.runtimes.all().map(async (runtime) => {
      const [readiness, auth] = await Promise.all([runtime.readiness(force), runtime.login ? runtime.login.status() : null]);
      return {
        id: runtime.id,
        label: runtime.label,
        enabled: runtime.enabled(),
        isDefault: runtime.id === active.id,
        model: runtime.defaultModel(),
        models: runtime.models(),
        authSource: runtime.authSource?.() ?? null,
        canLogin: Boolean(runtime.login),
        needsLoginCode: Boolean(runtime.login?.submitCode),
        readiness,
        auth,
        login: runtime.login?.current() ?? null
      };
    }));
    return { default: active.id, tutorForMembers: setting.tutorForMembers, tutorOptInCount, runtimes };
  }

  /** Legacy `admin/claude` shape (kept while the web console still reads it): the Claude runtime on its own. */
  async claude(force = false) {
    const claude = this.runtime(DEFAULT_RUNTIME_ID);
    const [readiness, auth, setting, tutorOptInCount] = await Promise.all([
      claude.readiness(force),
      claude.login ? claude.login.status() : null,
      this.setting(),
      this.prisma.user.count({ where: { tutorOptIn: true, deletedAt: null } })
    ]);
    return {
      enabled: claude.enabled(),
      model: claude.defaultModel(),
      authSource: claude.authSource?.() ?? authSourceOf(process.env),
      tutorForMembers: setting.tutorForMembers,
      tutorOptInCount,
      readiness,
      auth,
      login: claude.login?.current() ?? null
    };
  }

  /** Makes a runtime the default for new sessions; refused unless it is ready. */
  async setDefaultRuntime(adminId: string, id: string) {
    const runtime = this.runtime(id, true);
    const readiness = await runtime.readiness();
    if (readiness.status !== 'ready') {
      throw new BadRequestException(readiness.message ?? `${runtime.label} chưa sẵn sàng (${readiness.status}), chưa thể đặt làm mặc định.`);
    }
    await this.prisma.serverSetting.upsert({ where: { id: 1 }, create: { id: 1, tutorRuntime: runtime.id }, update: { tutorRuntime: runtime.id } });
    await this.audit(adminId, 'TUTOR_RUNTIME_DEFAULT_CHANGED', { runtime: runtime.id }, 'ServerSetting');
    return { default: runtime.id };
  }

  private runtime(id: string, bad = false): TutorRuntime {
    const runtime = this.runtimes.get(id);
    if (runtime) return runtime;
    throw bad ? new BadRequestException('Runtime không tồn tại.') : new NotFoundException('Runtime không tồn tại.');
  }

  private loginOf(id: string) {
    const runtime = this.runtime(id);
    if (!runtime.login) throw new BadRequestException(`${runtime.label} không hỗ trợ đăng nhập từ web.`);
    return { runtime, login: runtime.login };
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

  async startLogin(adminId: string, id: string) {
    const { runtime, login } = this.loginOf(id);
    const ticket = await login.start();
    await this.audit(adminId, `${auditPrefix(runtime)}_LOGIN_STARTED`, undefined, auditResource(runtime));
    return ticket;
  }

  async submitLoginCode(adminId: string, id: string, loginId: string, code: string) {
    const { runtime, login } = this.loginOf(id);
    if (!login.submitCode) throw new BadRequestException(`${runtime.label} không nhận mã đăng nhập.`);
    try {
      const auth = await login.submitCode(loginId, code);
      await this.audit(adminId, `${auditPrefix(runtime)}_LOGIN_COMPLETED`, { email: auth.email ?? null }, auditResource(runtime));
      return { auth };
    } catch (error) {
      await this.audit(adminId, `${auditPrefix(runtime)}_LOGIN_FAILED`, undefined, auditResource(runtime));
      throw error;
    } finally {
      runtime.invalidate();
    }
  }

  cancelLogin(id: string, loginId: string) {
    this.loginOf(id).login.cancel(loginId);
    return { cancelled: true };
  }

  async logout(adminId: string, id: string) {
    const { runtime, login } = this.loginOf(id);
    try {
      await login.logout();
    } finally {
      runtime.invalidate();
    }
    await this.audit(adminId, `${auditPrefix(runtime)}_LOGOUT`, undefined, auditResource(runtime));
    return { loggedOut: true };
  }

  async tutorSessions(query: { page?: string | number; size?: string | number; status?: string } = {}) {
    const size = Math.min(100, Math.max(1, Math.floor(Number(query.size)) || 50));
    const page = Math.max(1, Math.floor(Number(query.page)) || 1);
    const where = query.status ? { status: query.status as never } : {};
    const [total, rows] = await Promise.all([
      this.prisma.tutorSession.count({ where }),
      this.prisma.tutorSession.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * size,
        take: size,
        include: { owner: { select: { email: true } }, week: { select: { title: true } } }
      })
    ]);
    return { rows: rows.map((row) => sessionRow(row)), total, page, size };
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

const auditPrefix = (runtime: TutorRuntime) => runtime.id.replace(/_CLI$/, '');
const auditResource = (runtime: TutorRuntime) => (runtime.id === DEFAULT_RUNTIME_ID ? 'ClaudeAgent' : 'TutorRuntime');

function sessionRow(row: {
  id: string; goal: string; phase: string; status: string; runtime: string; model: string | null; inputTokens: number; outputTokens: number;
  costUsd: unknown; lastError: string | null; createdAt: Date; endedAt: Date | null; owner: { email: string }; week: { title: string };
}) {
  return {
    id: row.id,
    owner: row.owner.email,
    week: row.week.title,
    goal: row.goal,
    phase: row.phase,
    status: row.status,
    runtime: row.runtime,
    model: row.model,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    costUsd: row.costUsd === null ? null : Number(row.costUsd),
    lastError: row.lastError,
    createdAt: row.createdAt,
    endedAt: row.endedAt
  };
}
