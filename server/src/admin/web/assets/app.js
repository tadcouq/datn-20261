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
const table = (headers, rows, onRow) => el('table', {},
  el('thead', {}, el('tr', {}, headers.map((header) => el('th', { text: header })))),
  el('tbody', {}, rows.length ? rows.map((cells, index) => el('tr', onRow ? { class: 'click', tabindex: 0, onclick: () => onRow(index) } : {}, cells.map((cell) => el('td', {}, cell))))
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

const tabs = { overview: renderOverview, claude: renderRuntimes, tutor: renderTutor };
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
  const sharing = await api('GET', '/admin/sharing');
  const sharingCard = el('div', { class: 'card' },
    el('h2', { text: 'Chia sẻ môn học trong server' }),
    kv([
      ['Chia sẻ giữa thành viên', sharing.courseSharing ? badge('Đang bật', 'ok') : badge('Đã tắt', 'warn')],
      ['Môn đang được chia sẻ', String(sharing.sharedCourses)]
    ]),
    el('p', { class: 'muted', text: 'Chủ môn tự bật chia sẻ cho từng môn; thành viên khác chỉ xem được tài liệu và thẻ đã duyệt. Tắt công tắc này sẽ ẩn mọi môn đã chia sẻ, cài đặt của từng môn được giữ nguyên.' }),
    el('div', { class: 'row' },
      el('button', { class: sharing.courseSharing ? 'ghost' : '', text: sharing.courseSharing ? 'Tắt chia sẻ' : 'Bật chia sẻ', onclick: async (event) => {
        event.target.disabled = true;
        try {
          await api('PUT', '/admin/sharing', { courseSharing: !sharing.courseSharing });
          flash(sharing.courseSharing ? 'Đã tắt chia sẻ môn học.' : 'Đã bật chia sẻ môn học.');
        } catch (error) { fail(error); }
        reload();
      } })));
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
    sharingCard,
    el('div', { class: 'card' }, el('h2', { text: 'Worker' }), table(['Máy', 'Heartbeat', 'Công cụ'],
      s.workers.map((worker) => [`${worker.hostname} (pid ${worker.pid})`, `${worker.ageSeconds}s trước`,
        el('div', { class: 'row' }, worker.tools.map((tool) => badge(tool.name, tool.ok ? 'ok' : 'bad')))]))));
}

// ---------- Gia sư AI ----------
const READINESS = {
  ready: ['Sẵn sàng', 'ok'], disabled: ['Đang tắt', 'warn'], 'not-installed': ['Chưa cài CLI', 'bad'],
  'update-required': ['Cần cập nhật CLI', 'bad'], 'not-authenticated': ['Chưa đăng nhập', 'bad'], error: ['Lỗi', 'bad']
};
let pollTimer = null;
const stopPolling = () => { clearTimeout(pollTimer); pollTimer = null; };

async function renderRuntimes(force = false) {
  stopPolling();
  const data = await api('GET', '/admin/runtimes' + (force ? '?refresh=1' : ''));
  const busy = (button, text) => { button.disabled = true; button.textContent = text; };
  const defaultRuntime = data.runtimes.find((runtime) => runtime.isDefault);

  const cards = data.runtimes.map((r) => runtimeCard(r, busy));

  const access = el('div', { class: 'card' },
    el('h2', { text: 'Cho thành viên dùng gia sư' }),
    kv([
      ['Thành viên được dùng', data.tutorForMembers ? badge('Đã mở', 'ok') : badge('Đang đóng (chỉ admin)', 'warn')],
      ['Đã tự bật trong app', String(data.tutorOptInCount)]
    ]),
    data.tutorForMembers && defaultRuntime && defaultRuntime.authSource !== 'api-key'
      ? el('p', { class: 'warn', text: 'Runtime mặc định đang dùng đăng nhập gói thuê bao cá nhân. Nhà cung cấp thường không cho dùng hạn mức gói cá nhân để phục vụ người khác; hãy chuyển sang API key. Hệ thống không chặn, bạn tự chịu trách nhiệm.' })
      : null,
    el('p', { class: 'muted', text: 'Mỗi thành viên vẫn phải tự bật gia sư trong Cài đặt của app. Tắt công tắc chỉ chặn buổi học mới; buổi đang dở vẫn kết thúc được.' }),
    el('div', { class: 'row' },
      el('button', { class: data.tutorForMembers ? 'ghost' : '', text: data.tutorForMembers ? 'Đóng cho thành viên' : 'Mở cho thành viên', onclick: async (event) => {
        busy(event.target, 'Đang lưu…');
        try {
          await api('PUT', '/admin/runtimes/access', { tutorForMembers: !data.tutorForMembers });
          flash(data.tutorForMembers ? 'Đã đóng gia sư với thành viên.' : 'Đã mở gia sư cho thành viên.');
        } catch (error) { fail(error); }
        reload();
      } }),
      el('button', { class: 'ghost', text: 'Kiểm tra lại', onclick: async (event) => {
        busy(event.target, 'Đang kiểm tra… (tối đa ~30s)');
        try { $('panel').replaceChildren(await renderRuntimes(true)); } catch (error) { fail(error); reload(); }
      } })));

  const pending = data.runtimes.find((r) => r.login);
  if (pending) startPolling(pending);
  return el('div', {}, access, ...cards);
}

// A device-auth login has no code to paste: re-read the list until the runtime's auth or readiness changes.
function startPolling(runtime) {
  if (runtime.needsLoginCode) return;
  const before = JSON.stringify([runtime.auth, runtime.readiness?.status]);
  const tick = async () => {
    if (current !== 'claude') return;
    try {
      const data = await api('GET', '/admin/runtimes');
      const now = data.runtimes.find((r) => r.id === runtime.id);
      if (!now || !now.login || JSON.stringify([now.auth, now.readiness?.status]) !== before) {
        if (now && !now.login) flash(`Đã đăng nhập ${now.label}.`);
        return reload();
      }
    } catch (error) { return fail(error); }
    pollTimer = setTimeout(tick, 3000);
  };
  pollTimer = setTimeout(tick, 3000);
}

function runtimeCard(r, busy) {
  const [label, tone] = READINESS[r.readiness.status] || [r.readiness.status, 'warn'];
  const loggedIn = Boolean(r.auth?.loggedIn);
  const path = (suffix) => `/admin/runtimes/${encodeURIComponent(r.id)}${suffix}`;
  const canDefault = r.readiness.status === 'ready' && !r.isDefault;
  return el('div', { class: r.isDefault ? 'card default' : 'card' },
    el('div', { class: 'row bar' }, el('h2', { text: r.label }), r.isDefault ? badge('Mặc định', 'ok') : null, badge(label, tone)),
    kv([
      ['Kích hoạt', r.enabled ? badge('Bật', 'ok') : badge('Chưa bật trên server', 'warn')],
      ['Trạng thái', r.readiness.message || '—'],
      ['CLI', r.readiness.version ? `${r.readiness.version}${r.readiness.minVersion ? ` (tối thiểu ${r.readiness.minVersion})` : ''}` : r.readiness.minVersion ? `tối thiểu ${r.readiness.minVersion}` : '—'],
      ['Model', r.model],
      ['Đăng nhập CLI', !r.canLogin ? '—' : r.auth === null ? badge('Không đọc được', 'bad') : loggedIn ? badge('Đã đăng nhập', 'ok') : badge('Chưa đăng nhập', 'bad')],
      ['Tài khoản', r.auth?.email ? `${r.auth.email}${r.auth.subscriptionType ? ` · ${r.auth.subscriptionType}` : ''}${r.auth.authMethod ? ` · ${r.auth.authMethod}` : ''}` : '—'],
      ['Nguồn xác thực', r.authSource],
      ['Kiểm tra lúc', r.readiness.checkedAt ? when(r.readiness.checkedAt) : '—']
    ]),
    !r.enabled ? el('p', { class: 'muted', text: 'Runtime này chưa bật trên server. Bật bằng biến môi trường tương ứng của runtime rồi khởi động lại container api; có thể đăng nhập trước.' }) : null,
    r.authSource && r.authSource !== 'cli-login' && r.canLogin
      ? el('p', { class: 'warn', text: 'Server đang dùng khoá/token trong env cho runtime này; đăng nhập CLI bên dưới chỉ có hiệu lực khi bỏ biến đó.' })
      : null,
    el('div', { class: 'row' },
      el('button', { class: r.isDefault ? 'ghost' : '', text: r.isDefault ? 'Đang là mặc định' : 'Đặt làm mặc định', disabled: !canDefault, onclick: async (event) => {
        busy(event.target, 'Đang lưu…');
        try { await api('PUT', '/admin/runtimes/default', { runtime: r.id }); flash(`Đã đặt ${r.label} làm mặc định.`); } catch (error) { fail(error); }
        reload();
      } }),
      r.canLogin && !r.login ? el('button', { class: loggedIn ? 'ghost' : '', text: loggedIn ? 'Đăng nhập lại' : `Đăng nhập ${r.label}`, onclick: async (event) => {
        busy(event.target, 'Đang mở phiên đăng nhập…');
        try { await api('POST', path('/login')); } catch (error) { fail(error); }
        reload();
      } }) : null,
      r.canLogin && loggedIn && !r.login ? el('button', { class: 'danger', text: `Đăng xuất ${r.label}`, onclick: async (event) => {
        if (!confirm(`Đăng xuất ${r.label} trên server? Gia sư dùng runtime này sẽ ngừng hoạt động tới khi đăng nhập lại.`)) return;
        busy(event.target, 'Đang đăng xuất…');
        try { await api('POST', path('/logout')); flash(`Đã đăng xuất ${r.label}.`); } catch (error) { fail(error); }
        reload();
      } }) : null),
    r.login ? loginPanel(r) : null);
}

function loginPanel(r) {
  const login = r.login;
  const path = `/admin/runtimes/${encodeURIComponent(r.id)}/login/${encodeURIComponent(login.loginId)}`;
  const copy = el('button', { type: 'button', class: 'ghost', text: 'Sao chép URL', onclick: async () => {
    try { await navigator.clipboard.writeText(login.url); copy.textContent = 'Đã sao chép'; } catch { copy.textContent = 'Không sao chép được'; }
  } });
  const cancel = el('button', { type: 'button', class: 'ghost', text: 'Huỷ', onclick: async () => {
    stopPolling();
    await api('DELETE', path).catch(fail);
    reload();
  } });
  const link = el('div', { class: 'row' }, el('a', { href: login.url, target: '_blank', rel: 'noopener noreferrer', text: 'Mở trang đăng nhập ↗' }), copy);
  const expiry = el('p', { class: 'muted', text: `Phiên đăng nhập hết hạn lúc ${when(login.expiresAt)}.` });

  if (!r.needsLoginCode) {
    return el('div', { class: 'login' },
      el('h3', { text: `Đăng nhập ${r.label} cho server` }),
      el('ol', { class: 'steps' },
        el('li', {}, 'Mở trang đăng nhập và đăng nhập bằng tài khoản của bạn: ', link),
        login.userCode ? el('li', {}, 'Nhập mã thiết bị: ', el('code', { text: login.userCode })) : null,
        el('li', {}, 'Cho phép truy cập. Trang này tự cập nhật khi đăng nhập xong, không cần dán mã.')),
      expiry, el('div', { class: 'row' }, cancel));
  }

  const code = el('input', { name: 'code', autocomplete: 'off', spellcheck: 'false', placeholder: 'Dán mã ở đây', required: true });
  const submit = el('button', { type: 'submit', text: 'Xác nhận mã' });
  const form = el('form', { onsubmit: async (event) => {
    event.preventDefault();
    submit.disabled = true;
    submit.textContent = 'Đang xác nhận…';
    try {
      const result = await api('POST', `${path}/code`, { code: code.value });
      flash(`Đã đăng nhập ${r.label}${result.auth?.email ? ' với ' + result.auth.email : ''}. Bấm “Kiểm tra lại” để thử gia sư.`);
    } catch (error) { fail(error); }
    reload();
  } }, el('label', {}, 'Mã xác nhận', code), el('div', { class: 'row' }, submit, cancel));

  return el('div', { class: 'login' },
    el('h3', { text: `Đăng nhập ${r.label} cho server` }),
    el('ol', { class: 'steps' },
      el('li', {}, 'Mở trang đăng nhập và đăng nhập bằng tài khoản của bạn: ', link),
      el('li', {}, 'Sau khi cho phép, trang hiện một mã. Sao chép mã đó.'),
      el('li', {}, 'Dán mã vào ô dưới rồi bấm “Xác nhận mã”.', form)),
    expiry);
}

// ---------- Phiên gia sư ----------
async function renderTutor() {
  const sessions = await api('GET', '/admin/tutor/sessions');
  const hasRuntime = sessions.some((s) => 'runtime' in s);
  const tone = { RUNNING: 'ok', WAITING_LEARNER: 'ok', IDLE: 'warn', ENDED: 'muted', FAILED: 'bad' };
  return el('div', { class: 'card' },
    el('div', { class: 'row bar' }, el('h2', { text: `Phiên gia sư gần đây (${sessions.length})` }), el('button', { class: 'ghost', text: 'Làm mới', onclick: reload })),
    el('p', { class: 'muted', text: 'Bấm một dòng để xem điều kiện học và sơ đồ lộ trình.' }),
    table(['Bắt đầu', 'Người học', 'Tuần', 'Mục tiêu', ...(hasRuntime ? ['Runtime'] : []), 'Giai đoạn', 'Trạng thái', 'Token vào/ra', 'Chi phí'], sessions.map((s) => [
      when(s.createdAt), s.owner, s.week, s.goal, ...(hasRuntime ? [s.runtime || '—'] : []), s.phase,
      el('span', {}, badge(s.status, tone[s.status] || 'warn'), s.lastError ? el('div', { class: 'muted', text: s.lastError }) : null),
      `${s.inputTokens} / ${s.outputTokens}`, s.costUsd === null ? '—' : `$${s.costUsd.toFixed(4)}`
    ]), (index) => openSession(sessions[index].id)));
}

async function openSession(id) {
  flash('');
  const panel = $('panel');
  panel.replaceChildren(el('p', { class: 'muted', text: 'Đang tải…' }));
  try {
    panel.replaceChildren(await renderSessionDetail(id, reload));
  } catch (error) {
    panel.replaceChildren();
    fail(error);
  }
}

// ---------- start ----------
if (store.getItem('access')) signedIn(); else signedOut();
