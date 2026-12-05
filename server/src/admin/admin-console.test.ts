import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { NotFoundException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { TutorRuntimeRegistry } from '../ai/tutor-runtime/registry';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AdminConsoleController } from './admin-console.controller';
import { AdminConsoleService } from './admin-console.service';
import { AdminGuard } from './admin.guard';
import { ADMIN_WEB_CSP, AdminWebController } from './web/admin-web.controller';

function response() {
  const res: any = { headers: {} as Record<string, string>, statusCode: 0, body: '', contentType: '' };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.setHeader = (name: string, value: string) => { res.headers[name] = value; return res; };
  res.type = (type: string) => { res.contentType = type; return res; };
  res.send = (body: string) => { res.body = body; return res; };
  return res;
}

describe('AdminWebController', () => {
  const web = new AdminWebController({ get: () => 'v1' } as any);

  it('serves the console page with a strict CSP and the API prefix filled in', () => {
    const res = response();
    web.page(res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.contentType, 'html');
    assert.equal(res.headers['Content-Security-Policy'], ADMIN_WEB_CSP);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.match(res.body, /data-api="\/v1"/);
    assert.doesNotMatch(res.body, /\{\{API_BASE\}\}/);
    assert.doesNotMatch(ADMIN_WEB_CSP, /unsafe-inline/);
  });

  it('serves the script and stylesheet', () => {
    const script = response();
    web.script(script);
    assert.equal(script.contentType, 'application/javascript');
    assert.match(script.body, /\/admin\/runtimes/);
    for (const [method, pattern] of [['dbScript', /\/admin\/db\//], ['graphScript', /renderSessionDetail/]] as const) {
      const extra = response();
      web[method](extra);
      assert.equal(extra.contentType, 'application/javascript');
      assert.match(extra.body, pattern);
    }
    const style = response();
    web.style(style);
    assert.equal(style.contentType, 'css');
  });

  it('never renders server data as HTML or inline styles (CSP-safe)', () => {
    for (const file of ['app.js', 'db.js', 'graph.js']) {
      const script = readFileSync(join(__dirname, 'web/assets', file), 'utf8');
      assert.doesNotMatch(script, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|style:|\.style\b/, file);
    }
  });
});

describe('AdminConsoleController', () => {
  it('requires a valid access token and an admin email', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, AdminConsoleController);
    assert.deepEqual(guards, [AccessTokenGuard, AdminGuard]);
  });
});

describe('AdminConsoleService', () => {
  function setup(login: Record<string, unknown>, options: { codexStatus?: string; stored?: string } = {}) {
    const audits: { action: string; metadata?: unknown; resourceType?: string }[] = [];
    let invalidated = 0;
    const settings: Record<string, unknown> = { tutorForMembers: false, courseSharing: true, tutorRuntime: options.stored ?? 'CLAUDE_CLI' };
    const runtime = (id: string, label: string, status: string, loginApi?: Record<string, unknown>) => ({
      id, label, enabled: () => true, models: () => ['m'], defaultModel: () => 'sonnet', authSource: () => 'cli-login', toolPrefix: 'x',
      readiness: async () => ({ status }), invalidate: () => { invalidated++; }, ...(loginApi ? { login: loginApi } : {})
    });
    const claude = runtime('CLAUDE_CLI', 'Claude Agent', 'ready', { status: async () => (login.authStatus as any)?.(), current: () => (login.current as any)?.() ?? null, ...login });
    const codex = runtime('CODEX_CLI', 'Codex', options.codexStatus ?? 'not-authenticated', { status: async () => null, current: () => null });
    const prisma = {
      auditLog: { create: async ({ data }: any) => { audits.push({ action: data.action, metadata: data.metadata, ...(data.resourceType === 'ClaudeAgent' ? {} : { resourceType: data.resourceType }) }); } },
      serverSetting: {
        upsert: async ({ update }: any) => { Object.assign(settings, update); return settings; },
        findUnique: async () => settings
      },
      user: { count: async () => 3 },
      course: { count: async () => 2 }
    } as any;
    const registry = new TutorRuntimeRegistry([claude, codex] as any, prisma);
    const service = new AdminConsoleService(
      { get: (key: string) => (key === 'CLAUDE_AGENT_ENABLED' ? true : 'sonnet') } as any,
      prisma,
      {} as any,
      registry
    );
    return { service, audits, invalidated: () => invalidated, settings };
  }

  it('lists every runtime with the default flag, readiness and login', async () => {
    const { service } = setup({ authStatus: async () => ({ loggedIn: true, email: 'o@x' }), current: () => null, submitCode: async () => ({ loggedIn: true }) });
    const result = await service.runtimeList();
    assert.equal(result.default, 'CLAUDE_CLI');
    assert.equal(result.tutorOptInCount, 3);
    assert.deepEqual(result.runtimes.map((r) => [r.id, r.isDefault, r.readiness.status, r.canLogin]), [['CLAUDE_CLI', true, 'ready', true], ['CODEX_CLI', false, 'not-authenticated', true]]);
    assert.equal(result.runtimes[0]!.needsLoginCode, true);
    assert.equal(result.runtimes[1]!.needsLoginCode, false);
  });

  it('refuses a default runtime that is not ready and audits a successful change', async () => {
    const blocked = setup({}, { codexStatus: 'not-authenticated' });
    await assert.rejects(blocked.service.setDefaultRuntime('admin', 'CODEX_CLI'), (e: any) => e.getStatus() === 400);
    await assert.rejects(blocked.service.setDefaultRuntime('admin', 'NOPE'), (e: any) => e.getStatus() === 400);
    assert.equal(blocked.settings.tutorRuntime, 'CLAUDE_CLI');
    assert.deepEqual(blocked.audits, []);
    const ok = setup({}, { codexStatus: 'ready' });
    assert.deepEqual(await ok.service.setDefaultRuntime('admin', 'CODEX_CLI'), { default: 'CODEX_CLI' });
    assert.equal(ok.settings.tutorRuntime, 'CODEX_CLI');
    assert.deepEqual(ok.audits, [{ action: 'TUTOR_RUNTIME_DEFAULT_CHANGED', metadata: { runtime: 'CODEX_CLI' }, resourceType: 'ServerSetting' }]);
    assert.equal((await ok.service.runtimeList()).default, 'CODEX_CLI');
  });

  it('reports readiness, CLI login and any login in progress together', async () => {
    const { service } = setup({ authStatus: async () => ({ loggedIn: true, email: 'o@x' }), current: () => null });
    const result = await service.claude();
    assert.equal(result.enabled, true);
    assert.equal(result.readiness.status, 'ready');
    assert.equal(result.auth?.email, 'o@x');
    assert.equal(result.login, null);
    assert.equal(result.tutorForMembers, false);
    assert.equal(result.tutorOptInCount, 3);
  });

  it('opens the tutor for members and audits the change', async () => {
    const { service, audits } = setup({ authStatus: async () => null, current: () => null });
    assert.deepEqual(await service.setTutorForMembers('admin', true), { tutorForMembers: true });
    assert.equal((await service.claude()).tutorForMembers, true);
    await service.setTutorForMembers('admin', false);
    assert.deepEqual(audits, [
      { action: 'CLAUDE_ACCESS_CHANGED', metadata: { tutorForMembers: 'true' } },
      { action: 'CLAUDE_ACCESS_CHANGED', metadata: { tutorForMembers: 'false' } }
    ]);
  });

  it('switches course sharing for the whole server and audits it', async () => {
    const { service, audits } = setup({ authStatus: async () => null, current: () => null });
    assert.deepEqual(await service.sharing(), { courseSharing: true, sharedCourses: 2 });
    assert.deepEqual(await service.setCourseSharing('admin', false), { courseSharing: false });
    assert.deepEqual(await service.sharing(), { courseSharing: false, sharedCourses: 2 });
    assert.deepEqual(audits, [{ action: 'COURSE_SHARING_CHANGED', metadata: { courseSharing: 'false' }, resourceType: 'ServerSetting' }]);
  });

  it('pages tutor sessions and filters them by status', async () => {
    let args: any;
    const row = {
      id: 's1', goal: 'g', phase: 'DONE', status: 'ENDED', runtime: 'CLAUDE_CLI', model: 'm', inputTokens: 1, outputTokens: 2, costUsd: null, lastError: null,
      createdAt: new Date(0), endedAt: new Date(1), owner: { email: 'o@x' }, week: { title: 'W' }
    };
    const service = new AdminConsoleService({ get: () => 'x' } as any, {
      tutorSession: { count: async () => 11, findMany: async (input: any) => { args = input; return [row]; } }
    } as any, {} as any, {} as any);
    const result = await service.tutorSessions({ page: '2', size: '10', status: 'ENDED' });
    assert.deepEqual({ skip: args.skip, take: args.take, where: args.where }, { skip: 10, take: 10, where: { status: 'ENDED' } });
    assert.deepEqual({ total: result.total, page: result.page, size: result.size, ids: result.rows.map((item: any) => item.id) }, { total: 11, page: 2, size: 10, ids: ['s1'] });
  });

  it('returns a tutor session with its nodes, preferences and server-computed layout', async () => {
    const row = {
      id: 's1', goal: 'g', phase: 'TEACH', status: 'IDLE', model: 'm', inputTokens: 1, outputTokens: 2, costUsd: null, lastError: null,
      createdAt: new Date(0), endedAt: null, preferences: { summary: 'x', depth: 'DEEP', quizStyle: 'MIX' },
      owner: { email: 'o@x' }, week: { title: 'W' },
      nodes: [
        { key: 'a', title: 'A', status: 'KNOWN', note: null, summary: null, quizTarget: 1, quizAsked: 1, dependsOn: [] },
        { key: 'b', title: 'B', status: 'UNKNOWN', note: null, summary: null, quizTarget: 2, quizAsked: 0, dependsOn: ['a'] }
      ]
    };
    const service = new AdminConsoleService({ get: () => 'x' } as any, {
      tutorSession: { findUnique: async ({ where }: any) => (where.id === 's1' ? row : null) }
    } as any, {} as any, {} as any);
    const result = await service.tutorSession('s1');
    assert.equal(result.session.owner, 'o@x');
    assert.deepEqual(result.preferences, row.preferences);
    assert.equal(result.nodes.length, 2);
    assert.equal(result.layout.nodes.length, 2);
    assert.deepEqual(result.layout.edges.map(({ from, to }) => ({ from, to })), [{ from: 'a', to: 'b' }]);
    assert.match(result.layout.edges[0]!.path, /^M\d+,\d+ C/);
    await assert.rejects(service.tutorSession('nope'), NotFoundException);
  });

  it('audits a completed login and forces a fresh readiness check', async () => {
    const { service, audits, invalidated } = setup({ submitCode: async () => ({ loggedIn: true, email: 'o@x' }) });
    const result = await service.submitLoginCode('admin', 'CLAUDE_CLI', 'id', 'good');
    assert.equal(result.auth.loggedIn, true);
    assert.deepEqual(audits, [{ action: 'CLAUDE_LOGIN_COMPLETED', metadata: { email: 'o@x' } }]);
    assert.equal(invalidated(), 1);
  });

  it('audits a failed login and rethrows', async () => {
    const { service, audits, invalidated } = setup({ submitCode: async () => { throw new Error('bad code'); } });
    await assert.rejects(service.submitLoginCode('admin', 'CLAUDE_CLI', 'id', 'bad'), /bad code/);
    assert.deepEqual(audits.map((audit) => audit.action), ['CLAUDE_LOGIN_FAILED']);
    assert.equal(invalidated(), 1);
  });

  it('audits logout and invalidates readiness', async () => {
    const { service, audits, invalidated } = setup({ logout: async () => undefined });
    assert.deepEqual(await service.logout('admin', 'CLAUDE_CLI'), { loggedOut: true });
    assert.deepEqual(audits.map((audit) => audit.action), ['CLAUDE_LOGOUT']);
    assert.equal(invalidated(), 1);
  });
});
