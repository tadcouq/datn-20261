// Tutor session detail: learning preferences and a read-only roadmap graph drawn from the server layout.
// Loaded after app.js (shares its top-level helpers). SVG is built with attributes and classes only: the CSP forbids inline styles.
'use strict';

const SVG_NS = 'http://www.w3.org/2000/svg';
const NODE_LABEL = { UNKNOWN: 'Chưa học', SHAKY: 'Còn lung lay', KNOWN: 'Đã biết', TAUGHT: 'Đã giảng', CHECKED: 'Đã kiểm tra' };
// Same sizes as server/src/tutor/plan-layout.ts, which computes the layout and the edge paths.
const NODE_W = 200, NODE_H = 76;
const VIEW_RATIO = 16 / 9;

function svg(tag, props, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'text') node.textContent = String(value);
    else node.setAttribute(key, String(value));
  }
  for (const child of children.flat()) if (child) node.append(child);
  return node;
}

/** Splits a title into at most three lines of about 24 characters, like the app's titleLines. */
function wrapTitle(title) {
  const lines = [''];
  for (const word of String(title).split(/\s+/).filter(Boolean)) {
    const last = lines.length - 1;
    if (lines[last] && (lines[last] + ' ' + word).length > 24) lines.push(word);
    else lines[last] = lines[last] ? lines[last] + ' ' + word : word;
  }
  const cut = (line) => (line.length > 26 ? line.slice(0, 24) + '…' : line);
  if (lines.length <= 3) return lines.map(cut);
  const third = cut(lines[2]);
  return [cut(lines[0]), cut(lines[1]), third.endsWith('…') ? third : third + '…'];
}

/**
 * A pannable, zoomable SVG over a server layout. `content` is the edges and boxes; a press that does not drag
 * calls `onPick` with the `data-key` of the box under it (pointer capture keeps click from reaching the box).
 */
function zoomable(layout, label, content, onPick) {
  const width = Math.max(layout.width, layout.height * VIEW_RATIO);
  const view = { w: width, h: width / VIEW_RATIO };
  view.x = (layout.width - view.w) / 2;
  view.y = (layout.height - view.h) / 2;
  const home = { ...view };
  const canvas = svg('svg', { class: 'graph-svg', role: 'img', 'aria-label': label, viewBox: '0 0 1 1' },
    svg('defs', {}, svg('marker', { id: 'g-arrow', viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 8, markerHeight: 8, orient: 'auto' },
      svg('path', { class: 'g-head', d: 'M0,0 L8,4 L0,8 Z' }))),
    ...content);
  const apply = () => canvas.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
  apply();

  const zoom = (factor, cx = view.x + view.w / 2, cy = view.y + view.h / 2) => {
    const w = Math.min(Math.max(view.w * factor, home.w / 8), home.w * 4);
    const k = w / view.w;
    view.x = cx - (cx - view.x) * k;
    view.y = cy - (cy - view.y) * k;
    view.w = w;
    view.h = w / VIEW_RATIO;
    apply();
  };
  const toPlan = (event) => {
    const rect = canvas.getBoundingClientRect();
    return [view.x + ((event.clientX - rect.left) / rect.width) * view.w, view.y + ((event.clientY - rect.top) / rect.height) * view.h];
  };
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const [cx, cy] = toPlan(event);
    zoom(event.deltaY < 0 ? 0.88 : 1 / 0.88, cx, cy);
  }, { passive: false });
  let drag = null;
  canvas.addEventListener('pointerdown', (event) => {
    drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, target: event.target };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const scale = view.w / canvas.getBoundingClientRect().width;
    view.x -= (event.clientX - drag.x) * scale;
    view.y -= (event.clientY - drag.y) * scale;
    drag.x = event.clientX;
    drag.y = event.clientY;
    apply();
  });
  const stop = (event) => {
    const pressed = drag && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4 ? drag.target : null;
    drag = null;
    canvas.classList.remove('dragging');
    const key = pressed && pressed.closest ? pressed.closest('[data-key]')?.getAttribute('data-key') : null;
    if (key && onPick) onPick(key);
  };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', () => { drag = null; canvas.classList.remove('dragging'); });

  return el('div', {},
    el('div', { class: 'row bar' },
      el('button', { class: 'ghost', text: '+', 'aria-label': 'Phóng to', onclick: () => zoom(0.8) }),
      el('button', { class: 'ghost', text: '−', 'aria-label': 'Thu nhỏ', onclick: () => zoom(1.25) }),
      el('button', { class: 'ghost', text: 'Đặt lại', onclick: () => { Object.assign(view, home); apply(); } }),
      el('span', { class: 'muted', text: 'Kéo để di chuyển, lăn chuột để zoom.' })),
    el('div', { class: 'graph-wrap' }, canvas));
}

function roadmapGraph(nodes, layout) {
  if (!layout.nodes.length) return el('p', { class: 'muted', text: 'Phiên này chưa có lộ trình.' });
  const byKey = new Map(nodes.map((node) => [node.key, node]));
  const place = new Map(layout.nodes.map((node) => [node.key, node]));
  const edges = layout.edges.map((edge) => {
    if (!place.has(edge.from) || !place.has(edge.to) || !edge.path) return null;
    return svg('path', { class: 'g-edge', d: edge.path, 'marker-end': 'url(#g-arrow)' });
  });
  const boxes = layout.nodes.map((placed) => {
    const node = byKey.get(placed.key);
    if (!node) return null;
    const lines = wrapTitle(node.title);
    const first = (NODE_H - 14) / 2 - ((lines.length - 1) * 15) / 2 + 5;
    return svg('g', { class: `g-node s-${node.status}` },
      svg('title', { text: `${node.title} · ${NODE_LABEL[node.status] || node.status} · ${node.quizAsked}/${node.quizTarget} câu` }),
      svg('rect', { class: 'g-box', x: placed.x, y: placed.y, width: NODE_W, height: NODE_H, rx: 10 }),
      lines.map((line, index) => svg('text', { class: 'g-title', x: placed.x + NODE_W / 2, y: placed.y + first + index * 15, 'text-anchor': 'middle', text: line })),
      svg('text', { class: 'g-quiz', x: placed.x + NODE_W / 2, y: placed.y + NODE_H - 9, 'text-anchor': 'middle', text: `${NODE_LABEL[node.status] || node.status} · ${node.quizAsked}/${node.quizTarget} câu` }));
  });
  const legend = Object.entries(NODE_LABEL).map(([status, label]) => el('span', { class: `legend s-${status}` }, el('i', { class: 'swatch' }), label));
  return el('div', {}, zoomable(layout, 'Sơ đồ lộ trình học', [edges, boxes]), el('div', { class: 'row legends' }, legend));
}

const ON_DELETE = { Cascade: 'xoá theo', SetNull: 'đặt null', Restrict: 'chặn xoá', NoAction: 'không làm gì', SetDefault: 'đặt mặc định' };

/**
 * Relationship diagram of the database (GET /admin/db/schema): a box per table, an arrow from each table to the
 * tables its foreign keys point at. Built from the Prisma schema the server runs, so it follows every migration.
 * Pressing a table lists its columns; `openTable` switches to that table's rows.
 */
async function renderErd(openTable) {
  const schema = await api('GET', '/admin/db/schema');
  const byName = new Map(schema.models.map((model) => [model.name, model]));
  const detail = el('div', { class: 'card' }, el('p', { class: 'muted', text: 'Chọn một bảng để xem cột và khoá ngoại.' }));
  const linksBetween = (from, to) => schema.links.filter((link) => link.from === to && link.to === from);
  const edges = schema.layout.edges.map((edge) => svg('path', { class: 'g-edge', d: edge.path, 'marker-end': 'url(#g-arrow)' },
    svg('title', { text: linksBetween(edge.from, edge.to).map((link) => `${link.from}.${link.fields.join(', ')} → ${link.to}.${link.references.join(', ')} · ${ON_DELETE[link.onDelete] || link.onDelete || '—'}${link.optional ? ' · không bắt buộc' : ''}`).join('\n') })));
  const boxes = schema.layout.nodes.map((placed) => {
    const model = byName.get(placed.key);
    const keys = model.columns.filter((column) => column.foreignKey).length;
    return svg('g', { class: 'g-node erd-node', 'data-key': model.name },
      svg('title', { text: `${model.name}: ${model.count} dòng` }),
      svg('rect', { class: 'g-box', x: placed.x, y: placed.y, width: NODE_W, height: NODE_H, rx: 10 }),
      svg('text', { class: 'g-title', x: placed.x + NODE_W / 2, y: placed.y + 30, 'text-anchor': 'middle', text: model.name }),
      svg('text', { class: 'g-quiz', x: placed.x + NODE_W / 2, y: placed.y + 50, 'text-anchor': 'middle', text: `${model.count} dòng · ${model.columns.length} cột · ${keys} khoá ngoại` }));
  });
  const pick = (name) => {
    const model = byName.get(name);
    const out = schema.links.filter((link) => link.from === name);
    const into = schema.links.filter((link) => link.to === name);
    detail.replaceChildren(
      el('div', { class: 'row bar' }, el('h2', { text: `${model.name} · ${model.count} dòng` }), el('button', { class: 'ghost', text: 'Xem dữ liệu', onclick: () => openTable(model.name) })),
      table(['Cột', 'Kiểu', 'Khoá', 'Null'], model.columns.map((column) => [column.name, column.type, column.isId ? 'PK' : column.foreignKey ? 'FK' : '', column.nullable ? 'có' : ''])),
      el('h3', { text: 'Trỏ tới' }),
      out.length ? el('ul', {}, out.map((link) => el('li', { text: `${link.fields.join(', ')} → ${link.to}.${link.references.join(', ')} (${ON_DELETE[link.onDelete] || link.onDelete || '—'})` }))) : el('p', { class: 'muted', text: '—' }),
      el('h3', { text: 'Được trỏ tới bởi' }),
      into.length ? el('ul', {}, into.map((link) => el('li', { text: `${link.from}.${link.fields.join(', ')} (${ON_DELETE[link.onDelete] || link.onDelete || '—'})` }))) : el('p', { class: 'muted', text: '—' }));
  };
  return el('div', {},
    el('div', { class: 'card' },
      el('h2', { text: `Sơ đồ quan hệ (${schema.models.length} bảng · ${schema.links.length} khoá ngoại)` }),
      el('p', { class: 'muted', text: 'Đọc từ schema Prisma của máy chủ đang chạy, nên luôn khớp sau mỗi lần migrate. Bảng nằm dưới các bảng mà khoá ngoại của nó trỏ tới; rê chuột lên mũi tên để xem cột và kiểu xoá.' }),
      zoomable(schema.layout, 'Sơ đồ quan hệ cơ sở dữ liệu', [edges, boxes], pick)),
    detail);
}

const PREF_LABEL = { summary: 'Tóm tắt', minutes: 'Thời lượng (phút)', depth: 'Độ sâu', quizStyle: 'Kiểu câu hỏi', notes: 'Ghi chú' };

function preferencesCard(preferences) {
  let body;
  if (preferences === null || preferences === undefined) body = el('p', { class: 'muted', text: 'Chưa hỏi điều kiện học.' });
  else if (!Object.keys(preferences).length) body = el('p', { class: 'muted', text: 'Phiên cũ, không có bước hỏi điều kiện học.' });
  else {
    const keys = [...Object.keys(PREF_LABEL).filter((key) => key in preferences), ...Object.keys(preferences).filter((key) => !(key in PREF_LABEL))];
    body = kv(keys.map((key) => [PREF_LABEL[key] || key, typeof preferences[key] === 'object' ? JSON.stringify(preferences[key]) : String(preferences[key])]));
  }
  return el('div', { class: 'card' }, el('h2', { text: 'Điều kiện học' }), body);
}

async function renderSessionDetail(id, back) {
  const detail = await api('GET', `/admin/tutor/sessions/${encodeURIComponent(id)}`);
  const s = detail.session;
  const asked = detail.nodes.reduce((sum, node) => sum + node.quizAsked, 0);
  const target = detail.nodes.reduce((sum, node) => sum + node.quizTarget, 0);
  return el('div', {},
    el('div', { class: 'row bar' }, el('button', { class: 'ghost', text: '← Danh sách', onclick: back }), el('h2', { text: `Phiên của ${s.owner}` })),
    el('div', { class: 'grid' },
      el('div', { class: 'card' }, el('h2', { text: 'Phiên' }), kv([
        ['Tuần', s.week], ['Mục tiêu', s.goal], ['Giai đoạn', label(PHASE, s.phase)], ['Trạng thái', label(SESSION_STATUS, s.status)], ['Model', s.model],
        ['Bắt đầu', when(s.createdAt)], ['Kết thúc', when(s.endedAt)], ['Token vào/ra', `${s.inputTokens} / ${s.outputTokens}`],
        ['Chi phí', s.costUsd === null ? '—' : `$${s.costUsd.toFixed(4)}`], ['Lỗi', s.lastError]
      ])),
      preferencesCard(detail.preferences)),
    el('div', { class: 'card' }, el('h2', { text: `Lộ trình (${detail.nodes.length} node · ${asked}/${target} câu hỏi)` }), roadmapGraph(detail.nodes, detail.layout)),
    el('div', { class: 'card' }, el('h2', { text: 'Node' }), table(['Node', 'Trạng thái', 'Câu hỏi', 'Phụ thuộc', 'Tóm tắt / ghi chú'], detail.nodes.map((node) => [
      node.title, NODE_LABEL[node.status] || node.status, `${node.quizAsked}/${node.quizTarget}`, node.dependsOn.join(', ') || '—',
      [node.summary, node.note].filter(Boolean).join(' · ') || '—'
    ]))));
}
