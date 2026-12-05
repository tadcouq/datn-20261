import { timingSafeEqual } from 'node:crypto';
import type { WorkerHeartbeat } from './worker-heartbeat';

export type DependencyCheck = { name: string; ok: boolean; latencyMs: number; error?: string };

export type StatusSnapshot = {
  generatedAt: string;
  overall: 'ok' | 'degraded' | 'down';
  app: {
    version: string;
    nodeEnv: string;
    uptimeSeconds: number;
    apiPrefix: string;
    mediaEndpoint: string | null;
    limits: Record<string, number>;
  };
  checks: DependencyCheck[];
  migrations: { applied: number; latest: string | null; latestAt: string | null } | null;
  queue: Record<string, number> | null;
  workers: (WorkerHeartbeat & { ageSeconds: number })[];
  data: { users: number; courses: number; captures: number; decks: Record<string, number>; jobs: Record<string, number> } | null;
};

export type StatusAccess = 'allow' | 'unauthorized' | 'hidden';

/** Production without a token hides the page entirely; a configured token is always required. */
export function authorizeStatus(nodeEnv: string, token: string | undefined, supplied: string | undefined): StatusAccess {
  if (!token) return nodeEnv === 'production' ? 'hidden' : 'allow';
  if (!supplied) return 'unauthorized';
  const expected = Buffer.from(token);
  const actual = Buffer.from(supplied);
  return expected.length === actual.length && timingSafeEqual(expected, actual) ? 'allow' : 'unauthorized';
}

export function evaluateOverall(checks: DependencyCheck[], workers: { tools: { ok: boolean }[] }[]): StatusSnapshot['overall'] {
  if (checks.some((check) => check.name === 'database' && !check.ok)) return 'down';
  if (checks.some((check) => !check.ok)) return 'degraded';
  if (workers.length === 0 || workers.some((worker) => worker.tools.some((tool) => !tool.ok))) return 'degraded';
  return 'ok';
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!
  ));
}

function duration(seconds: number): string {
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3_600);
  const m = Math.floor((seconds % 3_600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m ${Math.floor(seconds % 60)}s`;
}

const badge = (ok: boolean, label = ok ? 'OK' : 'LỖI') => `<span class="badge ${ok ? 'ok' : 'bad'}">${escapeHtml(label)}</span>`;

function table(headers: string[], rows: string[][]): string {
  const head = headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('');
  const body = rows.length
    ? rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${headers.length}" class="muted">—</td></tr>`;
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

const counts = (values: Record<string, number> | null | undefined) => values
  ? Object.entries(values).map(([key, value]) => [escapeHtml(key), escapeHtml(value)])
  : [];

/** Renders a self-refreshing, dependency-free status page. Every dynamic value is escaped. */
export function renderStatusPage(snapshot: StatusSnapshot, refreshSeconds = 10): string {
  const overallLabel = { ok: 'Hoạt động bình thường', degraded: 'Suy giảm', down: 'Ngừng hoạt động' }[snapshot.overall];
  const workers = snapshot.workers.length
    ? snapshot.workers.map((worker) => `
      <div class="card">
        <h3>${escapeHtml(worker.hostname)} <span class="muted">pid ${escapeHtml(worker.pid)} · concurrency ${escapeHtml(worker.concurrency)}</span></h3>
        <p class="muted">Khởi động ${escapeHtml(worker.startedAt)} · heartbeat ${escapeHtml(worker.ageSeconds)}s trước</p>
        ${table(['Công cụ', 'Trạng thái', 'Chi tiết'], worker.tools.map((tool) => [
          `${escapeHtml(tool.name)} <code>${escapeHtml(tool.bin)}</code>`,
          badge(tool.ok),
          escapeHtml(tool.version ?? tool.error ?? '')
        ]))}
      </div>`).join('')
    : `<div class="card"><p>${badge(false, 'KHÔNG CÓ')} Không có deck-worker nào gửi heartbeat trong 60 giây. Tài liệu tải lên sẽ nằm chờ trong hàng đợi.</p></div>`;

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="${refreshSeconds}">
<meta name="robots" content="noindex">
<title>StudySnap server status</title>
<style>
  :root { color-scheme: light dark; --bg:#f6f7f9; --fg:#1b1f24; --muted:#5b6470; --card:#fff; --line:#dde1e6; --ok:#137333; --bad:#b3261e; --warn:#a15c00; }
  @media (prefers-color-scheme: dark) { :root { --bg:#111418; --fg:#e8eaed; --muted:#9aa3ad; --card:#1a1e23; --line:#2c323a; --ok:#6dd58c; --bad:#f2b8b5; --warn:#f6c26b; } }
  body { margin:0; font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif; background:var(--bg); color:var(--fg); }
  main { max-width:960px; margin:0 auto; padding:24px 16px 48px; }
  h1 { font-size:24px; margin:0 0 4px; } h2 { font-size:18px; margin:28px 0 10px; } h3 { font-size:16px; margin:0 0 4px; }
  .muted { color:var(--muted); font-weight:400; }
  .overall { display:inline-block; margin-top:8px; padding:6px 12px; border-radius:8px; font-weight:700; }
  .overall.ok { background:color-mix(in srgb,var(--ok) 15%,transparent); color:var(--ok); }
  .overall.degraded { background:color-mix(in srgb,var(--warn) 18%,transparent); color:var(--warn); }
  .overall.down { background:color-mix(in srgb,var(--bad) 15%,transparent); color:var(--bad); }
  .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:12px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:14px; margin-bottom:12px; overflow-x:auto; }
  table { width:100%; border-collapse:collapse; } th,td { text-align:left; padding:6px 8px; border-bottom:1px solid var(--line); vertical-align:top; }
  th { font-size:13px; color:var(--muted); font-weight:600; }
  .badge { display:inline-block; padding:1px 8px; border-radius:999px; font-size:12px; font-weight:700; }
  .badge.ok { color:var(--ok); border:1px solid var(--ok); } .badge.bad { color:var(--bad); border:1px solid var(--bad); }
  code { font-size:13px; }
</style>
</head>
<body><main>
  <h1>StudySnap server</h1>
  <div class="muted">v${escapeHtml(snapshot.app.version)} · ${escapeHtml(snapshot.app.nodeEnv)} · uptime ${escapeHtml(duration(snapshot.app.uptimeSeconds))} · cập nhật ${escapeHtml(snapshot.generatedAt)} (tự làm mới mỗi ${refreshSeconds}s)</div>
  <div class="overall ${snapshot.overall}">${escapeHtml(overallLabel)}</div>

  <h2>Dịch vụ phụ thuộc</h2>
  <div class="card">${table(['Dịch vụ', 'Trạng thái', 'Độ trễ', 'Lỗi'], snapshot.checks.map((check) => [
    escapeHtml(check.name), badge(check.ok), `${escapeHtml(check.latencyMs)} ms`, escapeHtml(check.error ?? '')
  ]))}</div>

  <h2>Deck worker (LibreOffice, Poppler)</h2>
  ${workers}

  <div class="grid">
    <div><h2>Hàng đợi xử lý</h2><div class="card">${table(['Trạng thái', 'Số job'], counts(snapshot.queue))}</div></div>
    <div><h2>Cơ sở dữ liệu</h2><div class="card">${snapshot.migrations
      ? table(['Mục', 'Giá trị'], [
          ['Migration đã áp', escapeHtml(snapshot.migrations.applied)],
          ['Migration mới nhất', `<code>${escapeHtml(snapshot.migrations.latest ?? '—')}</code>`],
          ['Áp lúc', escapeHtml(snapshot.migrations.latestAt ?? '—')]
        ])
      : '<p class="muted">Không đọc được.</p>'}</div></div>
  </div>

  <h2>Dữ liệu</h2>
  <div class="grid">
    <div class="card">${table(['Bảng', 'Số dòng'], snapshot.data ? [
      ['Người dùng', escapeHtml(snapshot.data.users)],
      ['Môn học', escapeHtml(snapshot.data.courses)],
      ['Ảnh chụp', escapeHtml(snapshot.data.captures)]
    ] : [])}</div>
    <div class="card">${table(['Tài liệu theo trạng thái', 'Số'], counts(snapshot.data?.decks))}</div>
    <div class="card">${table(['Job theo trạng thái', 'Số'], counts(snapshot.data?.jobs))}</div>
  </div>

  <h2>Cấu hình công khai</h2>
  <div class="card">${table(['Khoá', 'Giá trị'], [
    ['API prefix', `<code>/${escapeHtml(snapshot.app.apiPrefix)}</code>`],
    ['Media endpoint', `<code>${escapeHtml(snapshot.app.mediaEndpoint ?? '—')}</code>`],
    ...Object.entries(snapshot.app.limits).map(([key, value]) => [`<code>${escapeHtml(key)}</code>`, escapeHtml(value)])
  ])}</div>
  <p class="muted">JSON: <code>/status.json</code></p>
</main></body>
</html>`;
}
