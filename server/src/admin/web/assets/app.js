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

// Plain-language labels for values the API returns as codes. Unknown codes are shown as they are.
const SESSION_STATUS = { RUNNING: ['Đang chạy', 'ok'], WAITING_LEARNER: ['Chờ người học', 'ok'], IDLE: ['Tạm dừng', 'warn'], ENDED: ['Đã kết thúc', 'muted'], FAILED: ['Lỗi', 'bad'] };
const PHASE = { PROBE: 'Thăm dò', PREFS: 'Hỏi mong muốn', PLAN: 'Lập lộ trình', TEACH: 'Đang dạy', DONE: 'Hoàn tất' };
const AUTH_SOURCE = { 'cli-login': 'Đăng nhập CLI trên máy chủ', 'api-key': 'Khoá API trong cấu hình máy chủ', 'oauth-token': 'Token trong cấu hình máy chủ' };
const STATE = {
  READY: 'sẵn sàng', PROCESSING: 'đang xử lý', FAILED: 'lỗi', QUEUED: 'đang chờ', UPLOADING: 'đang tải lên', PENDING: 'đang chờ',
  RUNNING: 'đang chạy', COMPLETED: 'xong', SUCCEEDED: 'xong', waiting: 'đang chờ', active: 'đang chạy', completed: 'xong', failed: 'lỗi', delayed: 'hoãn', paused: 'tạm dừng'
};
const ACTION = {
  CLAUDE_ACCESS_CHANGED: 'Đổi quyền gia sư cho thành viên', COURSE_SHARING_CHANGED: 'Đổi chia sẻ môn học',
  TUTOR_RUNTIME_DEFAULT_CHANGED: 'Đổi runtime gia sư mặc định', TUTOR_SESSION_CREATE: 'Mở buổi gia sư', CAPTURE_CREATE: 'Tạo ảnh chụp',
  DB_ROW_UPDATED: 'Sửa một dòng dữ liệu', DB_ROW_DELETED: 'Xoá một dòng dữ liệu',
  CLAUDE_LOGIN_STARTED: 'Bắt đầu đăng nhập Claude', CLAUDE_LOGIN_COMPLETED: 'Đăng nhập Claude xong', CLAUDE_LOGIN_FAILED: 'Đăng nhập Claude thất bại', CLAUDE_LOGOUT: 'Đăng xuất Claude',
  CODEX_LOGIN_STARTED: 'Bắt đầu đăng nhập Codex', CODEX_LOGIN_COMPLETED: 'Đăng nhập Codex xong', CODEX_LOGIN_FAILED: 'Đăng nhập Codex thất bại', CODEX_LOGOUT: 'Đăng xuất Codex'
};
const label = (map, value) => { const entry = map[value]; return Array.isArray(entry) ? entry[0] : entry ?? value ?? '—'; };

const badge = (text, tone) => el('span', { class: `badge ${tone}`, text });
const when = (value) => (value ? new Date(value).toLocaleString('vi-VN') : '—');
const usd = (value) => (value === null || value === undefined ? '—' : `$${Number(value).toFixed(2)}`);
// Rows open with a click, Enter or Space, so the console works from the keyboard.
const rowAction = (onActivate) => ({
  tabindex: 0, onclick: onActivate,
  onkeydown: (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onActivate(); } }
});
const table = (headers, rows, onRow) => el('div', { class: 'scroll' }, el('table', {},
  el('thead', {}, el('tr', {}, headers.map((header) => el('th', { scope: 'col', text: header })))),
  el('tbody', {}, rows.length ? rows.map((cells, index) => el('tr', onRow ? { class: 'click', ...rowAction(() => onRow(index)) } : {}, cells.map((cell) => el('td', {}, cell))))
    : el('tr', {}, el('td', { class: 'muted', colspan: headers.length, text: 'Không có dữ liệu.' })))));
const kv = (pairs) => el('dl', { class: 'kv' }, pairs.flatMap(([key, value]) => [el('dt', { text: key }), el('dd', {}, value ?? '—')]));
const pager = (result, go) => {
  const pages = Math.max(1, Math.ceil(result.total / result.size));
  return el('div', { class: 'row pager' },
    el('button', { class: 'ghost', text: '‹ Trước', disabled: result.page <= 1, onclick: () => go(result.page - 1) }),
    el('span', { class: 'muted', text: `Trang ${result.page}/${pages} · ${result.total} dòng` }),
    el('button', { class: 'ghost', text: 'Sau ›', disabled: result.page >= pages, onclick: () => go(result.page + 1) }));
};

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
  node.setAttribute('role', isError ? 'alert' : 'status');
  node.hidden = !message;
}
// The error code stays in the console for debugging; the owner reads the message.
const fail = (error) => { if (error instanceof ApiError) console.warn(error.code, error.message); flash(String(error.message || error), true); };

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
    signedOut(error.code === 'ADMIN_REQUIRED'
      ? 'Tài khoản này không có quyền quản trị. Thêm email vào danh sách quản trị của máy chủ (biến ADMIN_EMAILS) rồi đăng nhập lại.'
      : error.message);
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

const tabs = { overview: renderOverview, users: renderUsers, claude: renderRuntimes, tutor: renderTutor, audit: renderAudit };
let current = 'overview';

/** `place` is "tab" or "tab/detail" (e.g. "tutor/<id>"), kept in the URL hash so reload and Back keep the view. */
async function show(place, keepFlash = false) {
  const [tab, detail] = String(place).split('/');
  current = tabs[tab] ? tab : 'overview';
  history.replaceState(null, '', '#' + (detail && current === 'tutor' ? `tutor/${detail}` : current));
  for (const button of document.querySelectorAll('.tabs button')) {
    const active = button.dataset.tab === current;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  }
  if (!keepFlash) flash('');
  if (detail && current === 'tutor') return openSession(detail);
  const panel = $('panel');
  panel.setAttribute('aria-busy', 'true');
  panel.replaceChildren(el('p', { class: 'muted', text: 'Đang tải…' }));
  try {
    panel.replaceChildren(await tabs[current]());
  } catch (error) {
    panel.replaceChildren(el('div', { class: 'card' }, el('p', { text: 'Không tải được mục này.' }), el('button', { class: 'ghost', text: 'Thử lại', onclick: () => show(current) })));
    fail(error);
  }
  panel.removeAttribute('aria-busy');
}
// After an action: redraw but keep the message the action just showed.
const reload = () => show(current, true);
const refreshView = () => show(current);

for (const button of document.querySelectorAll('.tabs button')) button.addEventListener('click', () => show(button.dataset.tab));

// ---------- Tổng quan ----------
async function renderOverview() {
  const [s, sharing, runtimes, usage] = await Promise.all([
    api('GET', '/admin/overview'), api('GET', '/admin/sharing'), api('GET', '/admin/runtimes'), api('GET', '/admin/usage')
  ]);
  const overall = { ok: ['Hoạt động bình thường', 'ok'], degraded: ['Suy giảm', 'warn'], down: ['Ngừng hoạt động', 'bad'] }[s.overall] || [s.overall, 'warn'];
  const counts = (values) => Object.entries(values || {}).map(([key, value]) => `${label(STATE, key)}: ${value}`).join(' · ') || '—';
  const defaultRuntime = runtimes.runtimes.find((runtime) => runtime.isDefault);
  const toggle = (on, labels, body, done) => el('button', { class: on ? 'ghost' : '', text: on ? labels[0] : labels[1], onclick: async (event) => {
    event.target.disabled = true;
    event.target.textContent = 'Đang lưu…';
    try { await api('PUT', body.path, body.value); flash(on ? done[0] : done[1]); } catch (error) { fail(error); }
    reload();
  } });

  const members = el('div', { class: 'card' },
    el('h2', { text: 'Quyền thành viên' }),
    kv([
      ['Chia sẻ môn học', sharing.courseSharing ? badge('Đang bật', 'ok') : badge('Đã tắt', 'warn')],
      ['Môn đang được chia sẻ', String(sharing.sharedCourses)],
      ['Gia sư cho thành viên', runtimes.tutorForMembers ? badge('Đã mở', 'ok') : badge('Chỉ quản trị viên', 'warn')],
      ['Đã tự bật gia sư trong app', String(runtimes.tutorOptInCount)]
    ]),
    el('p', { class: 'muted', text: 'Chia sẻ: chủ môn tự bật cho từng môn; thành viên khác chỉ xem tài liệu và thẻ đã duyệt. Gia sư: mỗi thành viên vẫn phải tự bật trong app; đóng lại chỉ chặn buổi học mới.' }),
    runtimes.tutorForMembers && defaultRuntime && defaultRuntime.authSource !== 'api-key'
      ? el('p', { class: 'warn', text: 'Runtime mặc định đang dùng đăng nhập gói thuê bao cá nhân. Nhà cung cấp thường không cho dùng hạn mức gói cá nhân để phục vụ người khác; hãy chuyển sang API key. Hệ thống không chặn, bạn tự chịu trách nhiệm.' })
      : null,
    el('div', { class: 'row' },
      toggle(sharing.courseSharing, ['Tắt chia sẻ môn học', 'Bật chia sẻ môn học'], { path: '/admin/sharing', value: { courseSharing: !sharing.courseSharing } }, ['Đã tắt chia sẻ môn học.', 'Đã bật chia sẻ môn học.']),
      toggle(runtimes.tutorForMembers, ['Đóng gia sư với thành viên', 'Mở gia sư cho thành viên'], { path: '/admin/runtimes/access', value: { tutorForMembers: !runtimes.tutorForMembers } }, ['Đã đóng gia sư với thành viên.', 'Đã mở gia sư cho thành viên.'])));

  const usageLine = (name, data) => [name, `${data.sessions} buổi · ${usd(data.costUsd)} · token ${data.inputTokens.toLocaleString('vi-VN')} / ${data.outputTokens.toLocaleString('vi-VN')}`];
  const cost = el('div', { class: 'card' }, el('h2', { text: 'Chi phí gia sư' }),
    kv([usageLine("24 giờ qua", usage.day), usageLine("7 ngày", usage.week), usageLine("30 ngày", usage.month),
      ...usage.byRuntime.map((item) => [`30 ngày · ${item.runtime}`, `${item.sessions} buổi · ${usd(item.costUsd)}`])]),
    el('p', { class: 'muted', text: 'Chi phí do CLI báo về; đăng nhập gói thuê bao có thể không báo chi phí.' }));

  return el('div', {},
    el('div', { class: 'row bar' }, badge(overall[0], overall[1]),
      el('span', { class: 'muted', text: `Cập nhật ${when(s.generatedAt)}` }), el('button', { class: 'ghost', text: 'Làm mới', onclick: refreshView })),
    el('div', { class: 'grid' }, members, cost),
    el('div', { class: 'grid' },
      el('div', { class: 'card' }, el('h2', { text: 'Ứng dụng' }), kv([
        ['Phiên bản', s.app.version], ['Môi trường', s.app.nodeEnv], ['Đã chạy', `${Math.floor(s.app.uptimeSeconds / 60)} phút`],
        ['Địa chỉ ảnh', s.app.mediaEndpoint], ['Phiên bản dữ liệu', s.migrations ? `${s.migrations.applied} bước · ${s.migrations.latest ?? '—'}` : '—']
      ])),
      el('div', { class: 'card' }, el('h2', { text: 'Dịch vụ phụ thuộc' }), table(['Dịch vụ', 'Trạng thái', 'Độ trễ'],
        s.checks.map((check) => [check.name, check.ok ? badge('Ổn', 'ok') : badge(check.error || 'Lỗi', 'bad'), `${check.latencyMs} ms`]))),
      el('div', { class: 'card' }, el('h2', { text: 'Dữ liệu' }), kv([
        ['Người dùng', s.data?.users], ['Môn học', s.data?.courses], ['Ảnh chụp', s.data?.captures],
        ['Tài liệu', counts(s.data?.decks)], ['Việc nền', counts(s.data?.jobs)], ['Hàng đợi', counts(s.queue)]
      ]))),
    el('div', { class: 'card' }, el('h2', { text: 'Tiến trình xử lý nền' }), table(['Máy', 'Tín hiệu gần nhất', 'Công cụ'],
      s.workers.map((worker) => [`${worker.hostname} (tiến trình ${worker.pid})`, `${worker.ageSeconds} giây trước`,
        el('div', { class: 'row' }, worker.tools.map((tool) => badge(tool.name, tool.ok ? 'ok' : 'bad')))]))));
}

// ---------- Người dùng ----------
const usersState = { page: 1, q: '' };
async function renderUsers() {
  const params = new URLSearchParams({ page: String(usersState.page), size: '25' });
  if (usersState.q) params.set('q', usersState.q);
  const result = await api('GET', `/admin/users?${params}`);
  const search = el('input', { id: 'user-search', type: 'search', value: usersState.q, placeholder: 'Email hoặc tên' });
  const form = el('form', { class: 'row filter', onsubmit: (event) => { event.preventDefault(); usersState.q = search.value.trim(); usersState.page = 1; refreshView(); } },
    el('label', { for: 'user-search', text: 'Tìm người dùng' }), search, el('button', { type: 'submit', text: 'Tìm' }));
  return el('div', { class: 'card' },
    el('div', { class: 'row bar' }, el('h2', { text: `Người dùng (${result.total})` }), el('button', { class: 'ghost', text: 'Làm mới', onclick: refreshView })),
    form,
    el('p', { class: 'muted', text: 'Số liệu ôn và gia sư tính trong 30 ngày gần nhất. Lượt ôn chỉ có khi app đã đồng bộ lên máy chủ.' }),
    table(['Người dùng', 'Môn', 'Thẻ đã duyệt', 'Lượt ôn 7 / 30 ngày', 'Gia sư 30 ngày', 'Hoạt động gần nhất', 'Gia sư'], result.rows.map((user) => [
      el('div', {}, el('div', { text: user.displayName || user.email }), user.displayName ? el('div', { class: 'muted', text: user.email }) : null),
      String(user.courses), String(user.acceptedCards), `${user.reviews7d} / ${user.reviews30d}`,
      `${user.tutorSessions30d} buổi · ${usd(user.tutorCostUsd30d)}`,
      user.lastActiveAt ? when(user.lastActiveAt) : 'Hơn 30 ngày',
      user.tutorOptIn ? badge('Đã bật', 'ok') : badge('Chưa bật', 'muted')
    ])),
    pager(result, (page) => { usersState.page = page; refreshView(); }));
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
  const cards = data.runtimes.map((r) => runtimeCard(r, busy));
  const intro = el('div', { class: 'row bar' },
    el('p', { class: 'muted', text: 'Gia sư chạy bằng CLI cài trên máy chủ. Quyền cho thành viên nằm ở Tổng quan → Quyền thành viên.' }),
    el('button', { class: 'ghost', text: 'Kiểm tra lại', onclick: async (event) => {
      busy(event.target, 'Đang kiểm tra… (tối đa ~30 giây)');
      try { $('panel').replaceChildren(await renderRuntimes(true)); } catch (error) { fail(error); reload(); }
    } }));
  const pending = data.runtimes.find((r) => r.login);
  if (pending) startPolling(pending);
  return el('div', {}, intro, ...cards);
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
  const [text, tone] = READINESS[r.readiness.status] || [r.readiness.status, 'warn'];
  const loggedIn = Boolean(r.auth?.loggedIn);
  const path = (suffix) => `/admin/runtimes/${encodeURIComponent(r.id)}${suffix}`;
  const canDefault = r.readiness.status === 'ready' && !r.isDefault;
  return el('div', { class: r.isDefault ? 'card default' : 'card' },
    el('div', { class: 'row bar' }, el('h2', { text: r.label }), r.isDefault ? badge('Mặc định', 'ok') : null, badge(text, tone)),
    kv([
      ['Kích hoạt', r.enabled ? badge('Bật', 'ok') : badge('Chưa bật trên máy chủ', 'warn')],
      ['Trạng thái', r.readiness.message || '—'],
      ['Phiên bản CLI', r.readiness.version ? `${r.readiness.version}${r.readiness.minVersion ? ` (tối thiểu ${r.readiness.minVersion})` : ''}` : r.readiness.minVersion ? `tối thiểu ${r.readiness.minVersion}` : '—'],
      ['Model', r.model],
      ['Đăng nhập CLI', !r.canLogin ? '—' : r.auth === null ? badge('Không đọc được', 'bad') : loggedIn ? badge('Đã đăng nhập', 'ok') : badge('Chưa đăng nhập', 'bad')],
      ['Tài khoản', r.auth?.email ? `${r.auth.email}${r.auth.subscriptionType ? ` · ${r.auth.subscriptionType}` : ''}${r.auth.authMethod ? ` · ${r.auth.authMethod}` : ''}` : '—'],
      ['Xác thực bằng', label(AUTH_SOURCE, r.authSource)],
      ['Kiểm tra lúc', r.readiness.checkedAt ? when(r.readiness.checkedAt) : '—']
    ]),
    !r.enabled ? el('p', { class: 'muted', text: 'Runtime này chưa bật trên máy chủ. Bật bằng biến môi trường của runtime rồi khởi động lại container api; có thể đăng nhập trước.' }) : null,
    r.authSource && r.authSource !== 'cli-login' && r.canLogin
      ? el('p', { class: 'warn', text: 'Máy chủ đang dùng khoá/token trong cấu hình cho runtime này; đăng nhập CLI bên dưới chỉ có hiệu lực khi bỏ cấu hình đó.' })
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
        if (!confirm(`Đăng xuất ${r.label} trên máy chủ? Gia sư dùng runtime này sẽ ngừng hoạt động tới khi đăng nhập lại.`)) return;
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
      el('h3', { text: `Đăng nhập ${r.label} cho máy chủ` }),
      el('ol', { class: 'steps' },
        el('li', {}, 'Mở trang đăng nhập và đăng nhập bằng tài khoản của bạn: ', link),
        login.userCode ? el('li', {}, 'Nhập mã thiết bị: ', el('code', { text: login.userCode })) : null,
        el('li', {}, 'Cho phép truy cập. Trang này tự cập nhật khi đăng nhập xong, không cần dán mã.')),
      el('p', { class: 'muted', role: 'status', text: 'Đang chờ bạn đăng nhập…' }),
      expiry, el('div', { class: 'row' }, cancel));
  }

  const code = el('input', { id: 'login-code', name: 'code', autocomplete: 'off', spellcheck: 'false', placeholder: 'Dán mã ở đây', required: true });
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
  } }, el('label', { for: 'login-code', text: 'Mã xác nhận' }), code, el('div', { class: 'row' }, submit, cancel));

  return el('div', { class: 'login' },
    el('h3', { text: `Đăng nhập ${r.label} cho máy chủ` }),
    el('ol', { class: 'steps' },
      el('li', {}, 'Mở trang đăng nhập và đăng nhập bằng tài khoản của bạn: ', link),
      el('li', {}, 'Sau khi cho phép, trang hiện một mã. Sao chép mã đó.'),
      el('li', {}, 'Dán mã vào ô dưới rồi bấm “Xác nhận mã”.', form)),
    expiry);
}

// ---------- Phiên gia sư ----------
const tutorState = { page: 1, status: '' };
async function renderTutor() {
  const params = new URLSearchParams({ page: String(tutorState.page), size: '25' });
  if (tutorState.status) params.set('status', tutorState.status);
  const result = await api('GET', `/admin/tutor/sessions?${params}`);
  const sessions = result.rows;
  const filter = el('select', { id: 'tutor-status', onchange: (event) => { tutorState.status = event.target.value; tutorState.page = 1; refreshView(); } },
    el('option', { value: '', text: 'Mọi trạng thái' }),
    Object.entries(SESSION_STATUS).map(([value, [text]]) => el('option', { value, text, selected: tutorState.status === value })));
  return el('div', { class: 'card' },
    el('div', { class: 'row bar' }, el('h2', { text: `Phiên gia sư (${result.total})` }), el('button', { class: 'ghost', text: 'Làm mới', onclick: refreshView })),
    el('div', { class: 'row filter' }, el('label', { for: 'tutor-status', text: 'Trạng thái' }), filter),
    el('p', { class: 'muted', text: 'Bấm (hoặc chọn rồi nhấn Enter) một dòng để xem điều kiện học, token, lỗi và sơ đồ lộ trình.' }),
    table(['Bắt đầu', 'Người học', 'Mục tiêu', 'Runtime', 'Trạng thái', 'Chi phí'], sessions.map((s) => {
      const [text, tone] = SESSION_STATUS[s.status] || [s.status, 'warn'];
      return [when(s.createdAt), s.owner, el('span', { class: 'clip', title: s.goal, text: s.goal }), s.runtime || '—', badge(text, tone), s.costUsd === null ? '—' : `$${s.costUsd.toFixed(4)}`];
    }), (index) => show(`tutor/${sessions[index].id}`)),
    pager(result, (page) => { tutorState.page = page; refreshView(); }));
}

async function openSession(id) {
  const panel = $('panel');
  panel.replaceChildren(el('p', { class: 'muted', text: 'Đang tải…' }));
  try {
    panel.replaceChildren(await renderSessionDetail(id, () => show('tutor')));
  } catch (error) {
    panel.replaceChildren();
    fail(error);
  }
}

// ---------- Nhật ký ----------
const auditState = { page: 1, action: '' };
async function renderAudit() {
  const params = new URLSearchParams({ page: String(auditState.page), size: '50' });
  if (auditState.action) params.set('action', auditState.action);
  const result = await api('GET', `/admin/audit?${params}`);
  const input = el('input', { id: 'audit-action', type: 'search', value: auditState.action, placeholder: 'Ví dụ: LOGIN, SHARING' });
  const form = el('form', { class: 'row filter', onsubmit: (event) => { event.preventDefault(); auditState.action = input.value.trim(); auditState.page = 1; refreshView(); } },
    el('label', { for: 'audit-action', text: 'Lọc theo hành động' }), input, el('button', { type: 'submit', text: 'Lọc' }));
  return el('div', { class: 'card' },
    el('div', { class: 'row bar' }, el('h2', { text: `Nhật ký thao tác (${result.total})` }), el('button', { class: 'ghost', text: 'Làm mới', onclick: refreshView })),
    form,
    table(['Thời gian', 'Người làm', 'Hành động', 'Đối tượng', 'Chi tiết'], result.rows.map((row) => [
      when(row.createdAt), row.actor || '—', el('span', { title: row.action, text: label(ACTION, row.action) }),
      `${row.resourceType}${row.resourceId ? ' · ' + row.resourceId : ''}`,
      row.metadata ? el('code', { text: JSON.stringify(row.metadata) }) : '—'
    ])),
    pager(result, (page) => { auditState.page = page; refreshView(); }));
}

// ---------- start ----------
if (store.getItem('access')) signedIn(); else signedOut();
