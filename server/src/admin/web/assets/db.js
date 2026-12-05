// "Dữ liệu" tab: browse, edit and delete rows through /admin/db/*. The server owns the column policy;
// this file only renders what /admin/db/models allows. Loaded after app.js (shares api, el, flash, fail, badge, table).
'use strict';

const dbState = { view: 'table', model: null, page: 1, size: 25, sort: null, dir: 'desc', q: '' };
const CUT = 80;

const dbCut = (text) => (text.length > CUT ? text.slice(0, CUT) + '…' : text);
function dbText(column, value) {
  if (value === null || value === undefined) return '—';
  if (column.masked) return '•••';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}
const dbCell = (column, value) => {
  const text = dbText(column, value);
  return el('span', { class: value === null || value === undefined || column.masked ? 'muted' : '', title: text.length > CUT ? text : null, text: dbCut(text) });
};
const dbLocal = (iso) => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** "Bảng dữ liệu" | "Sơ đồ quan hệ" switch at the top of the data tab. */
function dbViews(active) {
  const go = (view) => { dbState.view = view; renderDb().then((node) => $('panel').replaceChildren(node)).catch(fail); };
  return el('div', { class: 'row bar' },
    el('button', { class: active === 'table' ? '' : 'ghost', text: 'Bảng dữ liệu', 'aria-pressed': String(active === 'table'), onclick: () => go('table') }),
    el('button', { class: active === 'erd' ? '' : 'ghost', text: 'Sơ đồ quan hệ', 'aria-pressed': String(active === 'erd'), onclick: () => go('erd') }));
}

async function renderDb() {
  if (dbState.view === 'erd') {
    return el('div', {}, dbViews('erd'), await renderErd((name) => {
      Object.assign(dbState, { view: 'table', model: name, page: 1, sort: null, dir: 'desc', q: '' });
      renderDb().then((node) => $('panel').replaceChildren(node)).catch(fail);
    }));
  }
  const models = await api('GET', '/admin/db/models');
  if (!models.some((model) => model.name === dbState.model)) Object.assign(dbState, { model: models[0]?.name ?? null, page: 1, sort: null, q: '' });
  const side = el('ul', { class: 'models' });
  const main = el('div', {});
  const root = el('div', { class: 'split' }, el('div', { class: 'card' }, side), el('div', {}, main));

  const select = (name) => {
    Object.assign(dbState, { model: name, page: 1, sort: null, dir: 'desc', q: '' });
    drawSide();
    drawList();
  };
  const drawSide = () => side.replaceChildren(...models.map((model) => el('li', { class: model.name === dbState.model ? 'active' : '' },
    el('button', { type: 'button', class: 'model-btn', 'aria-current': model.name === dbState.model ? 'true' : null, onclick: () => select(model.name) },
      el('span', { text: model.name }), el('span', { class: 'muted', text: String(model.count) })))));

  async function drawList() {
    const model = models.find((m) => m.name === dbState.model);
    if (!model) { main.replaceChildren(el('p', { class: 'muted', text: 'Không có bảng nào.' })); return; }
    main.replaceChildren(el('p', { class: 'muted', text: 'Đang tải…' }));
    const params = new URLSearchParams({ page: String(dbState.page), size: String(dbState.size), dir: dbState.dir });
    if (dbState.sort) params.set('sort', dbState.sort);
    if (dbState.q) params.set('q', dbState.q);
    let result;
    try { result = await api('GET', `/admin/db/${encodeURIComponent(model.name)}?${params}`); } catch (error) { main.replaceChildren(); fail(error); return; }
    flash('');
    const pages = Math.max(1, Math.ceil(result.total / result.size));
    const search = el('input', { type: 'search', 'aria-label': `Lọc bảng ${model.name}`, placeholder: 'Lọc (chứa, không phân biệt hoa thường; hoặc UUID/số của khoá)', value: dbState.q });
    const columns = model.columns;
    const sortedBy = (column) => dbState.sort === column.name ? (dbState.dir === 'asc' ? 'ascending' : 'descending') : null;
    const head = el('tr', {}, columns.map((column) => el('th', { scope: 'col', 'aria-sort': sortedBy(column) },
      column.masked ? column.name : el('button', { type: 'button', class: 'th-btn', onclick: () => {
        dbState.dir = dbState.sort === column.name && dbState.dir === 'desc' ? 'asc' : 'desc';
        dbState.sort = column.name;
        dbState.page = 1;
        drawList();
      }, text: column.name + (dbState.sort === column.name ? (dbState.dir === 'asc' ? ' ▲' : ' ▼') : '') }))));
    const idName = columns.find((column) => column.isId)?.name;
    const body = result.rows.length
      ? result.rows.map((row) => el('tr', { class: 'click', ...rowAction(() => drawDetail(model, String(row[idName])), `Mở ${model.name} ${row[idName]}`) },
        columns.map((column) => el('td', { class: 'cell' }, dbCell(column, row[column.name])))))
      : el('tr', {}, el('td', { class: 'muted', colspan: columns.length, text: 'Không có dữ liệu.' }));
    main.replaceChildren(el('div', { class: 'card' },
      el('div', { class: 'row bar' }, el('h2', { text: `${model.name} (${result.total})` }),
        model.readOnly ? badge('Chỉ đọc', 'warn') : null, model.deletable ? badge('Xoá được', 'bad') : null,
        el('button', { class: 'ghost', text: 'Làm mới', onclick: () => renderDb().then((node) => $('panel').replaceChildren(node)).catch(fail) })),
      el('form', { class: 'row bar', onsubmit: (event) => { event.preventDefault(); dbState.q = search.value.trim(); dbState.page = 1; drawList(); } },
        search, el('button', { type: 'submit', text: 'Lọc' })),
      el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, head), el('tbody', {}, body))),
      el('div', { class: 'row bar' },
        el('button', { class: 'ghost', text: '‹ Trước', disabled: dbState.page <= 1, onclick: () => { dbState.page--; drawList(); } }),
        el('span', { class: 'muted', text: `Trang ${result.page}/${pages}` }),
        el('button', { class: 'ghost', text: 'Sau ›', disabled: result.page >= pages, onclick: () => { dbState.page++; drawList(); } }))));
  }

  async function drawDetail(model, id) {
    let result;
    try { result = await api('GET', `/admin/db/${encodeURIComponent(model.name)}/${encodeURIComponent(id)}`); } catch (error) { fail(error); return; }
    flash('');
    const row = result.row;
    const inputs = new Map();
    const fields = model.columns.map((column) => {
      const value = row[column.name];
      let input = null;
      if (column.editable) input = dbInput(column, value);
      if (input) { inputs.set(column.name, { column, ...input }); input.node.setAttribute('aria-label', column.name); }
      const shown = input ? input.node : column.type === 'Json' && value !== null && !column.masked
        ? el('pre', { class: 'json', text: JSON.stringify(value, null, 2) })
        : el('div', { class: column.masked ? 'muted mono' : 'mono', text: dbText(column, value) });
      return el('div', { class: 'field' }, el('div', { class: 'name', text: `${column.name} · ${column.type}${column.editable ? '' : ' · chỉ đọc'}` }), shown);
    });
    const save = el('button', { text: 'Lưu', onclick: async () => {
      const changes = {};
      try {
        for (const [name, entry] of inputs) {
          const next = entry.read();
          if (JSON.stringify(next) !== JSON.stringify(entry.initial)) changes[name] = next;
        }
      } catch (error) { flash(error.message, true); return; }
      if (!Object.keys(changes).length) { flash('Không có thay đổi nào.'); return; }
      save.disabled = true;
      try {
        await api('PATCH', `/admin/db/${encodeURIComponent(model.name)}/${encodeURIComponent(id)}`, { changes });
        flash('Đã lưu.');
        drawDetail(model, id);
      } catch (error) { save.disabled = false; fail(error); }
    } });
    const back = () => drawList();
    main.replaceChildren(el('div', { class: 'card' },
      el('div', { class: 'row bar' }, el('button', { class: 'ghost', text: '← Danh sách', onclick: back }), el('h2', { text: `${model.name} · ${id}` })),
      fields,
      el('div', { class: 'row' }, inputs.size ? save : null,
        model.deletable ? el('button', { class: 'danger', text: 'Xoá…', onclick: () => confirmDelete(model, id, result.cascade || [], back) }) : null)));
  }

  function confirmDelete(model, id, cascade, done) {
    const typed = el('input', { autocomplete: 'off', spellcheck: 'false', placeholder: model.name });
    const go = el('button', { class: 'danger', text: 'Xoá vĩnh viễn', disabled: true, onclick: async () => {
      go.disabled = true;
      try {
        await api('DELETE', `/admin/db/${encodeURIComponent(model.name)}/${encodeURIComponent(id)}`);
        flash('Đã xoá.');
        renderDb().then((node) => $('panel').replaceChildren(node)).catch(fail);
      } catch (error) { go.disabled = false; fail(error); }
    } });
    typed.addEventListener('input', () => { go.disabled = typed.value !== model.name; });
    const children = cascade.filter((item) => item.count > 0);
    main.replaceChildren(el('div', { class: 'card danger-zone' },
      el('h2', { text: `Xoá ${model.name} ${id}?` }),
      children.length
        ? el('div', {}, el('p', { class: 'warn', text: 'Các bản ghi con sau sẽ bị xoá theo:' }),
          el('ul', {}, children.map((item) => el('li', { text: `${item.model} (${item.relation}): ${item.count}` }))))
        : el('p', { class: 'muted', text: 'Không có bản ghi con nào bị xoá theo.' }),
      el('label', {}, `Gõ lại tên bảng "${model.name}" để xác nhận`, typed),
      el('div', { class: 'row' }, go, el('button', { class: 'ghost', text: 'Huỷ', onclick: done }))));
  }

  drawSide();
  await drawList();
  return el('div', {}, dbViews('table'), root);
}

/** Typed input for an editable column. read() returns the value to send; initial is what the row holds now. */
function dbInput(column, value) {
  const nullable = column.nullable;
  if (column.enumValues || (column.type === 'Boolean' && nullable)) {
    const options = column.enumValues ? column.enumValues.map((v) => [v, v]) : [['true', 'true'], ['false', 'false']];
    const node = el('select', {}, nullable ? el('option', { value: '', text: '(null)' }) : null,
      options.map(([v, label]) => el('option', { value: v, text: label })));
    node.value = value === null || value === undefined ? '' : String(value);
    const parse = (v) => (v === '' ? null : column.enumValues ? v : v === 'true');
    return { node, initial: value ?? null, read: () => parse(node.value) };
  }
  if (column.type === 'Boolean') {
    const node = el('input', { type: 'checkbox' });
    node.checked = value === true;
    return { node, initial: value === true, read: () => node.checked };
  }
  if (column.type === 'Int' || column.type === 'Float') {
    const node = el('input', { type: 'number', step: column.type === 'Int' ? '1' : 'any', value: value ?? '' });
    return { node, initial: value ?? null, read: () => {
      if (node.value === '') { if (!nullable) throw new Error(`Cột "${column.name}" không được để trống.`); return null; }
      return Number(node.value);
    } };
  }
  if (column.type === 'DateTime') {
    const start = dbLocal(value);
    const node = el('input', { type: 'datetime-local', value: start });
    return { node, initial: value ?? null, read: () => {
      if (node.value === start) return value ?? null;
      if (node.value === '') { if (!nullable) throw new Error(`Cột "${column.name}" không được để trống.`); return null; }
      return new Date(node.value).toISOString();
    } };
  }
  if (column.type === 'Json') {
    const node = el('textarea', { rows: 6, spellcheck: 'false' });
    node.value = value === null || value === undefined ? '' : JSON.stringify(value, null, 2);
    return { node, initial: value ?? null, read: () => {
      if (node.value.trim() === '') return null;
      try { return JSON.parse(node.value); } catch { throw new Error(`Cột "${column.name}" không phải JSON hợp lệ.`); }
    } };
  }
  const node = el(typeof value === 'string' && (value.length > 80 || value.includes('\n')) ? 'textarea' : 'input', { rows: 4 });
  node.value = value ?? '';
  return { node, initial: value ?? null, read: () => (node.value === '' && nullable ? null : node.value) };
}

tabs.db = renderDb;
