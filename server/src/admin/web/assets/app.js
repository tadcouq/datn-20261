// StudySnap admin console. No framework, no build: every value is rendered as text, never as HTML.
'use strict';

const API = document.documentElement.dataset.api || '/v1';
const store = sessionStorage;
const $ = (id) => document.getElementById(id);

function el(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = String(value);
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'href' || key === 'src') { if (/^https?:\/\//.test(value)) node.setAttribute(key, value); }
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

const badge = (label, tone) => el('span', { class: `badge ${tone}`, text: label });
const when = (value) => (value ? new Date(value).toLocaleString('vi-VN') : '—');
const table = (headers, rows) => el('table', {},
  el('thead', {}, el('tr', {}, headers.map((header) => el('th', { text: header })))),
  el('tbody', {}, rows.length ? rows.map((cells) => el('tr', {}, cells.map((cell) => el('td', {}, cell))))
    : el('tr', {}, el('td', { class: 'muted', colspan: headers.length, text: 'Không có dữ liệu.' }))));
const kv = (pairs) => el('dl', { class: 'kv' }, pairs.flatMap(([key, value]) => [el('dt', { text: key }), el('dd', {}, value ?? '—')]));

// ---------- API ----------
class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

async function call(method, path, body) {
  const headers = { Accept: 'application/json' };
  const token = store.getItem('access');
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, json?.error?.code ?? 'HTTP_' + response.status, json?.error?.message ?? response.statusText);
  return json?.data ?? json;
}

let refreshing = null;
async function refresh() {
  const refreshToken = store.getItem('refresh');
  if (!refreshToken) return false;
  refreshing ??= call('POST', '/auth/refresh', { refreshToken })
    .then((tokens) => { saveTokens(tokens); return true; })
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function api(method, path, body) {
  try {
    return await call(method, path, body);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && await refresh()) return call(method, path, body);
    if (error instanceof ApiError && error.status === 401) signedOut('Phiên đăng nhập đã hết hạn.');
    throw error;
  }
}

function saveTokens(tokens) {
  store.setItem('access', tokens.accessToken);
  store.setItem('refresh', tokens.refreshToken);
  if (tokens.user?.email) store.setItem('email', tokens.user.email);
}

// ---------- shell ----------
function flash(message, isError = false) {
  const node = $('flash');
  node.textContent = message;
  node.className = isError ? 'flash error' : 'flash';
  node.hidden = !message;
}
const fail = (error) => flash(error instanceof ApiError ? `${error.message} (${error.code})` : String(error.message || error), true);

function signedOut(message) {
  store.clear();
  $('app-view').hidden = true;
  $('logout').hidden = true;
  $('who').textContent = '';
  $('login-view').hidden = false;
  const errorNode = $('login-error');
  errorNode.textContent = message || '';
  errorNode.hidden = !message;
}

async function signedIn() {
  try {
    const me = await api('GET', '/admin/me');
    $('who').textContent = me.email;
    $('login-view').hidden = true;
    $('app-view').hidden = false;
    $('logout').hidden = false;
    show(location.hash.slice(1) || 'overview');
  } catch (error) {
    signedOut(error.code === 'ADMIN_REQUIRED' ? 'Tài khoản này không có quyền quản trị (ADMIN_EMAILS).' : error.message);
  }
}

$('login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    saveTokens(await call('POST', '/auth/login', { email: form.get('email'), password: form.get('password') }));
    event.target.reset();
    await signedIn();
  } catch (error) {
    signedOut(error.message);
  }
});

$('logout').addEventListener('click', async () => {
  const refreshToken = store.getItem('refresh');
  if (refreshToken) await call('POST', '/auth/logout', { refreshToken }).catch(() => undefined);
  signedOut();
});

const tabs = { overview: renderOverview, claude: renderClaude, reports: renderReports, tutor: renderTutor };
let current = 'overview';

async function show(tab) {
  current = tabs[tab] ? tab : 'overview';
  history.replaceState(null, '', '#' + current);
  for (const button of document.querySelectorAll('.tabs button')) button.classList.toggle('active', button.dataset.tab === current);
  flash('');
  const panel = $('panel');
  panel.replaceChildren(el('p', { class: 'muted', text: 'Đang tải…' }));
  try {
    panel.replaceChildren(await tabs[current]());
  } catch (error) {
    panel.replaceChildren();
    fail(error);
  }
}
const reload = () => show(current);

for (const button of document.querySelectorAll('.tabs button')) button.addEventListener('click', () => show(button.dataset.tab));

// ---------- Tổng quan ----------
async function renderOverview() {
  const s = await api('GET', '/admin/overview');
  const overall = { ok: ['Hoạt động bình thường', 'ok'], degraded: ['Suy giảm', 'warn'], down: ['Ngừng hoạt động', 'bad'] }[s.overall] || [s.overall, 'warn'];
  const counts = (values) => Object.entries(values || {}).map(([key, value]) => `${key}: ${value}`).join(' · ') || '—';
  return el('div', {},
    el('div', { class: 'row bar' }, badge(overall[0], overall[1]),
      el('span', { class: 'muted', text: `Cập nhật ${when(s.generatedAt)}` }), el('button', { class: 'ghost', text: 'Làm mới', onclick: reload })),
    el('div', { class: 'grid' },
      el('div', { class: 'card' }, el('h2', { text: 'Ứng dụng' }), kv([
        ['Phiên bản', s.app.version], ['Môi trường', s.app.nodeEnv], ['Uptime', `${Math.floor(s.app.uptimeSeconds / 60)} phút`],
        ['Media', s.app.mediaEndpoint], ['Migration', s.migrations ? `${s.migrations.applied} · ${s.migrations.latest ?? '—'}` : '—']
      ])),
      el('div', { class: 'card' }, el('h2', { text: 'Phụ thuộc' }), table(['Dịch vụ', 'Trạng thái', 'Độ trễ'],
        s.checks.map((check) => [check.name, check.ok ? badge('OK', 'ok') : badge(check.error || 'LỖI', 'bad'), `${check.latencyMs} ms`]))),
      el('div', { class: 'card' }, el('h2', { text: 'Dữ liệu' }), kv([
        ['Người dùng', s.data?.users], ['Khoá học', s.data?.courses], ['Capture', s.data?.captures],
        ['Deck', counts(s.data?.decks)], ['Job', counts(s.data?.jobs)], ['Hàng đợi', counts(s.queue)]
      ]))),
    el('div', { class: 'card' }, el('h2', { text: 'Worker' }), table(['Máy', 'Heartbeat', 'Công cụ'],
      s.workers.map((worker) => [`${worker.hostname} (pid ${worker.pid})`, `${worker.ageSeconds}s trước`,
        el('div', { class: 'row' }, worker.tools.map((tool) => badge(tool.name, tool.ok ? 'ok' : 'bad')))]))));
}

// ---------- Claude Agent ----------
const READINESS = {
  ready: ['Sẵn sàng', 'ok'], disabled: ['Đang tắt', 'warn'], 'not-installed': ['Chưa cài CLI', 'bad'],
  'update-required': ['Cần cập nhật CLI', 'bad'], 'not-authenticated': ['Chưa đăng nhập', 'bad'], error: ['Lỗi', 'bad']
};

async function renderClaude(force = false) {
  const c = await api('GET', '/admin/claude' + (force ? '?refresh=1' : ''));
  const [label, tone] = READINESS[c.readiness.status] || [c.readiness.status, 'warn'];
  const loggedIn = Boolean(c.auth?.loggedIn);
  const busy = (button, text) => { button.disabled = true; button.textContent = text; };

  const status = el('div', { class: 'card' },
    el('h2', { text: 'Trạng thái' }),
    kv([
      ['Gia sư', c.enabled ? badge('Bật', 'ok') : badge('Tắt (CLAUDE_AGENT_ENABLED=false)', 'warn')],
      ['Sẵn sàng', el('span', {}, badge(label, tone), c.readiness.message ? ` ${c.readiness.message}` : '')],
      ['CLI', c.readiness.version ? `${c.readiness.version} (tối thiểu ${c.readiness.minVersion})` : `tối thiểu ${c.readiness.minVersion}`],
      ['Model', c.model],
      ['Đăng nhập CLI', c.auth === null ? badge('Không đọc được', 'bad') : loggedIn ? badge('Đã đăng nhập', 'ok') : badge('Chưa đăng nhập', 'bad')],
      ['Tài khoản', c.auth?.email ? `${c.auth.email}${c.auth.subscriptionType ? ` · ${c.auth.subscriptionType}` : ''}${c.auth.authMethod ? ` · ${c.auth.authMethod}` : ''}` : '—'],
      ['Nguồn xác thực', c.authSource],
      ['Kiểm tra lúc', when(c.readiness.checkedAt)]
    ]),
    c.authSource !== 'cli-login'
      ? el('p', { class: 'warn', text: 'CLAUDE_CODE_OAUTH_TOKEN hoặc ANTHROPIC_API_KEY trong env đang được dùng cho gia sư; đăng nhập CLI bên dưới chỉ có hiệu lực khi bỏ biến đó.' })
      : null,
    !c.enabled ? el('p', { class: 'muted', text: 'Có thể đăng nhập trước. Muốn bật gia sư: đặt CLAUDE_AGENT_ENABLED=true rồi khởi động lại container api.' }) : null,
    el('div', { class: 'row' },
      el('button', { text: 'Kiểm tra lại', onclick: async (event) => {
        busy(event.target, 'Đang kiểm tra… (tối đa ~30s)');
        try { $('panel').replaceChildren(await renderClaude(true)); } catch (error) { fail(error); reload(); }
      } }),
      c.login ? null : el('button', { class: loggedIn ? 'ghost' : '', text: loggedIn ? 'Đăng nhập lại' : 'Đăng nhập Claude', onclick: async (event) => {
        busy(event.target, 'Đang mở phiên đăng nhập…');
        try { await api('POST', '/admin/claude/login'); reload(); } catch (error) { fail(error); reload(); }
      } }),
      loggedIn && !c.login ? el('button', { class: 'danger', text: 'Đăng xuất Claude', onclick: async (event) => {
        if (!confirm('Đăng xuất Claude CLI trên server? Gia sư sẽ ngừng hoạt động tới khi đăng nhập lại.')) return;
        busy(event.target, 'Đang đăng xuất…');
        try { await api('POST', '/admin/claude/logout'); flash('Đã đăng xuất Claude.'); } catch (error) { fail(error); }
        reload();
      } }) : null));

  const access = el('div', { class: 'card' },
    el('h2', { text: 'Cho thành viên dùng gia sư Claude' }),
    kv([
      ['Thành viên được dùng', c.tutorForMembers ? badge('Đã mở', 'ok') : badge('Đang đóng (chỉ admin)', 'warn')],
      ['Đã tự bật trong app', String(c.tutorOptInCount)]
    ]),
    c.tutorForMembers && c.authSource !== 'api-key'
      ? el('p', { class: 'warn', text: 'Server đang dùng đăng nhập gói Claude. Anthropic không cho dùng hạn mức gói Claude để phục vụ người khác; hãy chuyển sang ANTHROPIC_API_KEY. Hệ thống không chặn, bạn tự chịu trách nhiệm.' })
      : null,
    el('p', { class: 'muted', text: 'Mỗi thành viên vẫn phải tự bật gia sư trong Cài đặt của app. Tắt công tắc chỉ chặn buổi học mới; buổi đang dở vẫn kết thúc được.' }),
    el('div', { class: 'row' },
      el('button', { class: c.tutorForMembers ? 'ghost' : '', text: c.tutorForMembers ? 'Đóng cho thành viên' : 'Mở cho thành viên', onclick: async (event) => {
        busy(event.target, 'Đang lưu…');
        try {
          await api('PUT', '/admin/claude/access', { tutorForMembers: !c.tutorForMembers });
          flash(c.tutorForMembers ? 'Đã đóng gia sư với thành viên.' : 'Đã mở gia sư cho thành viên.');
        } catch (error) { fail(error); }
        reload();
      } })));

  return el('div', {}, status, access, c.login ? loginCard(c.login) : null,
    el('p', { class: 'muted', text: 'Dùng tài khoản Claude cá nhân thì chỉ nên một mình bạn dùng. Muốn mở cho người khác thì chuyển sang ANTHROPIC_API_KEY.' }));
}

function loginCard(login) {
  const code = el('input', { name: 'code', autocomplete: 'off', spellcheck: 'false', placeholder: 'Dán mã ở đây', required: true });
  const submit = el('button', { type: 'submit', text: 'Xác nhận mã' });
  const copy = el('button', { type: 'button', class: 'ghost', text: 'Sao chép URL', onclick: async () => {
    try { await navigator.clipboard.writeText(login.url); copy.textContent = 'Đã sao chép'; } catch { copy.textContent = 'Không sao chép được'; }
  } });
  const form = el('form', { onsubmit: async (event) => {
    event.preventDefault();
    submit.disabled = true;
    submit.textContent = 'Đang xác nhận…';
    try {
      const result = await api('POST', `/admin/claude/login/${encodeURIComponent(login.loginId)}/code`, { code: code.value });
      flash(`Đã đăng nhập Claude${result.auth?.email ? ' với ' + result.auth.email : ''}. Bấm “Kiểm tra lại” để thử gia sư.`);
      $('panel').replaceChildren(await renderClaude(false));
    } catch (error) {
      fail(error);
      reload();
    }
  } }, el('label', {}, 'Mã xác nhận', code), el('div', { class: 'row' }, submit,
    el('button', { type: 'button', class: 'ghost', text: 'Huỷ', onclick: async () => {
      await api('DELETE', `/admin/claude/login/${encodeURIComponent(login.loginId)}`).catch(fail);
      reload();
    } })));

  return el('div', { class: 'card' },
    el('h2', { text: 'Đăng nhập Claude cho server' }),
    el('ol', { class: 'steps' },
      el('li', {}, 'Mở trang đăng nhập Claude và đăng nhập bằng tài khoản Claude của bạn: ',
        el('div', { class: 'row' }, el('a', { href: login.url, target: '_blank', rel: 'noopener noreferrer', text: 'Mở trang đăng nhập ↗' }), copy)),
      el('li', {}, 'Sau khi cho phép, trang Claude hiện một mã. Sao chép mã đó.'),
      el('li', {}, 'Dán mã vào ô dưới rồi bấm “Xác nhận mã”.', form)),
    el('p', { class: 'muted', text: `Phiên đăng nhập hết hạn lúc ${when(login.expiresAt)}.` }));
}

// ---------- Báo cáo ----------
async function renderReports() {
  const reports = await api('GET', '/admin/reports');
  const act = (report, action) => async (event) => {
    const question = action === 'REMOVE' ? 'Gỡ nội dung này và đóng mọi báo cáo về nó?' : 'Bỏ qua báo cáo này?';
    if (!confirm(question)) return;
    event.target.disabled = true;
    try { await api('POST', `/admin/reports/${report.id}/resolve`, { action }); flash(action === 'REMOVE' ? 'Đã gỡ nội dung.' : 'Đã bỏ qua báo cáo.'); } catch (error) { fail(error); }
    reload();
  };
  const view = (report) => async () => {
    try { const { url } = await api('GET', `/admin/reports/${report.id}/media`); window.open(url, '_blank', 'noopener'); } catch (error) { fail(error); }
  };
  return el('div', { class: 'card' },
    el('div', { class: 'row bar' }, el('h2', { text: `Báo cáo đang mở (${reports.length})` }), el('button', { class: 'ghost', text: 'Làm mới', onclick: reload })),
    table(['Thời gian', 'Lý do', 'Người báo cáo', 'Nhóm · chủ sở hữu', 'Ảnh', ''], reports.map((report) => [
      when(report.createdAt), report.reason, report.reporter?.email ?? '—',
      `${report.share.group?.name ?? '—'} · ${report.share.owner?.email ?? '—'}`,
      report.share.thumbnailUrl ? el('img', { class: 'thumb', src: report.share.thumbnailUrl, alt: '' }) : '—',
      el('div', { class: 'row' },
        el('button', { class: 'ghost', text: 'Xem', onclick: view(report) }),
        el('button', { class: 'danger', text: 'Gỡ', onclick: act(report, 'REMOVE') }),
        el('button', { class: 'ghost', text: 'Bỏ qua', onclick: act(report, 'DISMISS') }))
    ])));
}

// ---------- Phiên gia sư ----------
async function renderTutor() {
  const sessions = await api('GET', '/admin/tutor/sessions');
  const tone = { RUNNING: 'ok', WAITING_LEARNER: 'ok', IDLE: 'warn', ENDED: 'muted', FAILED: 'bad' };
  return el('div', { class: 'card' },
    el('div', { class: 'row bar' }, el('h2', { text: `Phiên gia sư gần đây (${sessions.length})` }), el('button', { class: 'ghost', text: 'Làm mới', onclick: reload })),
    table(['Bắt đầu', 'Người học', 'Tuần', 'Mục tiêu', 'Giai đoạn', 'Trạng thái', 'Token vào/ra', 'Chi phí'], sessions.map((s) => [
      when(s.createdAt), s.owner, s.week, s.goal, s.phase,
      el('span', {}, badge(s.status, tone[s.status] || 'warn'), s.lastError ? el('div', { class: 'muted', text: s.lastError }) : null),
      `${s.inputTokens} / ${s.outputTokens}`, s.costUsd === null ? '—' : `$${s.costUsd.toFixed(4)}`
    ])));
}

// ---------- start ----------
if (store.getItem('access')) signedIn(); else signedOut();
