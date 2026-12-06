/* =========================================================
 * ui.ts —— 通用组件库（图标 / 模态 / 表格 / 表单 / 提示）
 * ========================================================= */
import { esc, stageTone, avatar, colorOf, clamp, pct } from './util.js';

/* ---------------- 图标 ---------------- */
const ICONS: Record<string, string> = {
  home: '<path d="M3 10.5L12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M2 13h20"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  org: '<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v5M5 17v-3h14v3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  chart: '<path d="M12 20V10M18 20V4M6 20v-4"/>',
  wallet: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20"/><circle cx="17" cy="15" r="1.4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 9 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.6 9a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  chevR: '<path d="M9 18l6-6-6-6"/>',
  chevD: '<path d="M6 9l6 6 6-6"/>',
  chevL: '<path d="M15 18l-6-6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
  eye: '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7A2 2 0 0 1 22 16.9z"/>',
  star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="1"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
  userCheck: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M17 11l2 2 4-4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"/>',
  trend: '<path d="M23 6l-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/>',
  filter: '<path d="M22 3H2l8 9.4V19l4 2v-8.6z"/>',
  more: '<circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/>',
  sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>',
  clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.9 2.9 0 0 1 5.6 1c0 2-2.8 2.4-2.8 4"/><path d="M12 17.5h.01"/>',
  cmd: '<path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 0 0 3-3z"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  print: '<path d="M6 9V2h12v7"/><rect x="2" y="9" width="20" height="8" rx="2"/><path d="M6 14h12v8H6z"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  pulse: '<path d="M22 12h-4l-3 8-4-16-3 8H2"/>',
  pin: '<path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/>',
  code: '<path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/>'
};

export const icon = (name: string, size = 17, cls = ''): string =>
  `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.target}</svg>`;

/* ---------------- Toast ---------------- */
export const toast = (msg: string, type: '' | 'ok' | 'err' | 'warn' = '', ms = 2300): void => {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  const ico = type === 'ok' ? 'check' : type === 'err' ? 'x' : type === 'warn' ? 'help' : 'sparkle';
  el.className = 'toast ' + type;
  el.innerHTML = icon(ico, 15) + '<span>' + esc(msg) + '</span>';
  root.appendChild(el);
  window.setTimeout(() => {
    el.style.transition = 'opacity .2s, transform .2s';
    el.style.opacity = '0';
    el.style.transform = 'translateY(-8px)';
    window.setTimeout(() => el.remove(), 220);
  }, ms);
};

/* ---------------- 模态 ---------------- */
export interface ModalOpt {
  title?: string;
  sub?: string;
  body?: string;
  footer?: string | null;
  wide?: boolean;
  narrow?: boolean;
  okText?: string;
  onMount?: (box: HTMLElement, close: () => void) => void;
  onOk?: (box: HTMLElement, close: () => void) => boolean | void | Promise<boolean | void>;
  onCancel?: () => void;
}

export const modal = (opt: ModalOpt): (() => void) => {
  const root = document.getElementById('modal-root');
  if (!root) return () => undefined;
  const wrap = document.createElement('div');
  wrap.innerHTML = `<div class="overlay" data-close></div>
    <div class="modal ${opt.wide ? 'wide' : ''} ${opt.narrow ? 'narrow' : ''}" role="dialog" aria-modal="true">
      <div class="modal-head">
        <h3>${esc(opt.title || '')}</h3>
        ${opt.sub ? `<span class="sub" style="font-size:12px;color:var(--muted-2)">${esc(opt.sub)}</span>` : ''}
        <button class="x" data-close aria-label="关闭">${icon('x', 16)}</button>
      </div>
      <div class="modal-body">${opt.body || ''}</div>
      ${opt.footer === null ? '' : `<div class="modal-foot">${opt.footer || `<button class="btn btn-ghost" data-close>取消</button><button class="btn btn-primary" data-ok>${esc(opt.okText || '确定')}</button>`}</div>`}
    </div>`;
  root.appendChild(wrap);
  const box = wrap.querySelector<HTMLElement>('.modal')!;
  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-close]')) {
      close();
      opt.onCancel && opt.onCancel();
    }
    if (t.closest('[data-ok]')) {
      const keep = opt.onOk ? opt.onOk(box, close) : undefined;
      if (keep && typeof (keep as Promise<boolean | void>).then === 'function') {
        (keep as Promise<boolean | void>).then((r) => { if (r !== false) close(); });
      } else if (keep !== false) {
        close();
      }
    }
  });
  opt.onMount && opt.onMount(box, close);
  const first = box.querySelector<HTMLInputElement>('input,textarea,select');
  if (first) window.setTimeout(() => first.focus(), 60);
  return close;
};

export const confirmDialog = (opt: { title?: string; html?: string; text?: string; okText?: string; danger?: boolean }): Promise<boolean> =>
  new Promise((resolve) => {
    modal({
      title: opt.title || '确认操作',
      narrow: true,
      body: `<p style="font-size:13.5px;line-height:1.75;color:var(--text)">${opt.html || esc(opt.text || '')}</p>`,
      footer: `<button class="btn btn-ghost" data-close>取消</button>
               <button class="btn ${opt.danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(opt.okText || '确认')}</button>`,
      onOk: () => { resolve(true); },
      onCancel: () => resolve(false)
    });
  });

/* ---------------- 抽屉 ---------------- */
export interface DrawerOpt {
  title?: string;
  head?: string;
  body?: string;
  footer?: string;
  onMount?: (wrap: HTMLElement, close: () => void) => void;
}

export const drawer = (opt: DrawerOpt): (() => void) => {
  const root = document.getElementById('modal-root');
  if (!root) return () => undefined;
  const wrap = document.createElement('div');
  wrap.innerHTML = `<div class="overlay" data-close></div>
    <div class="drawer">
      <div class="drawer-head">${opt.head || `<h3 style="font-size:15.5px;color:var(--ink)">${esc(opt.title || '')}</h3>`}
        <button class="x" data-close style="margin-left:auto;width:30px;height:30px;border-radius:8px;display:grid;place-items:center;color:var(--muted)">${icon('x', 16)}</button>
      </div>
      <div class="drawer-body">${opt.body || ''}</div>
      ${opt.footer ? `<div class="drawer-foot">${opt.footer}</div>` : ''}
    </div>`;
  root.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-close]')) close();
  });
  opt.onMount && opt.onMount(wrap, close);
  return close;
};

/* ---------------- 表单 ---------------- */
export interface Field {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'select' | 'textarea' | 'date' | 'time' | 'checkbox' | 'password';
  options?: (string | { value: string | number; label: string })[];
  placeholder?: string;
  required?: boolean;
  full?: boolean;
  rows?: number;
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
  label2?: string;
  value?: string | number;
}

export const form = (fields: Field[], values: Record<string, unknown> = {}): string => {
  let h = '<div class="form-grid">';
  fields.forEach((f) => {
    const raw = values[f.key] != null ? values[f.key] : (f.value != null ? f.value : '');
    const v = String(raw);
    const cls = 'field' + (f.full ? ' full' : '');
    let ctl = '';
    if (f.type === 'select') {
      ctl = `<select class="select" data-field="${esc(f.key)}">${(f.options || []).map((o) => {
        const val = typeof o === 'object' ? o.value : o;
        const lab = typeof o === 'object' ? o.label : o;
        return `<option value="${esc(val)}" ${String(val) === v ? 'selected' : ''}>${esc(lab)}</option>`;
      }).join('')}</select>`;
    } else if (f.type === 'textarea') {
      ctl = `<textarea class="textarea" data-field="${esc(f.key)}" rows="${f.rows || 4}" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
    } else if (f.type === 'checkbox') {
      ctl = `<label class="check" style="height:38px"><input type="checkbox" data-field="${esc(f.key)}" ${raw ? 'checked' : ''}><span>${esc(f.label2 || '是')}</span></label>`;
    } else {
      ctl = `<input class="input" type="${f.type || 'text'}" data-field="${esc(f.key)}" value="${esc(v)}"
        placeholder="${esc(f.placeholder || '')}" ${f.min != null ? 'min=' + f.min : ''} ${f.max != null ? 'max=' + f.max : ''} ${f.step ? 'step=' + f.step : ''}>`;
    }
    h += `<div class="${cls}"><label class="${f.required ? 'req' : ''}">${esc(f.label)}</label>${ctl}${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ''}</div>`;
  });
  h += '</div>';
  return h;
};

export const readForm = (root: HTMLElement): Record<string, any> => {
  const out: Record<string, any> = {};
  root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[data-field]').forEach((el) => {
    const k = el.getAttribute('data-field')!;
    if ((el as HTMLInputElement).type === 'checkbox') out[k] = (el as HTMLInputElement).checked;
    else if ((el as HTMLInputElement).type === 'number') out[k] = el.value === '' ? null : Number(el.value);
    else out[k] = el.value;
  });
  return out;
};

export const validate = (data: Record<string, any>, fields: Field[]): string | null => {
  for (const f of fields) {
    if (!f.required) continue;
    const v = data[f.key];
    if (v === '' || v == null) return f.label + ' 不能为空';
  }
  return null;
};

/* ---------------- 表格 ---------------- */
export interface Column<T> {
  key: string;
  title: string;
  width?: string;
  align?: 'left' | 'center' | 'right';
  cls?: string;
  sortable?: boolean;
  render?: (row: T) => string;
}

export interface TableOpt<T> {
  columns: Column<T>[];
  rows: T[];
  sort?: { key: string; dir: 'asc' | 'desc' };
  rowId?: (row: T) => string;
  empty?: string;
  clickable?: boolean;
}

export const table = <T>(cfg: TableOpt<T>): string => {
  const cols = cfg.columns;
  let h = '<div class="table-wrap"><table class="tbl"><thead><tr>';
  cols.forEach((c) => {
    const sortKey = c.sortable ? c.key : null;
    h += `<th class="${sortKey ? 'sortable' : ''}" ${sortKey ? `data-sort="${esc(sortKey)}"` : ''} style="${c.width ? 'width:' + c.width : ''}${c.align ? ';text-align:' + c.align : ''}">${esc(c.title)}${sortKey && cfg.sort && cfg.sort.key === sortKey ? `<span class="arrow">${cfg.sort.dir === 'asc' ? '▲' : '▼'}</span>` : ''}</th>`;
  });
  h += '</tr></thead><tbody>';
  if (!cfg.rows.length) {
    h += `<tr><td colspan="${cols.length}"><div class="tbl-empty">${emptyInline(cfg.empty || '暂无数据')}</div></td></tr>`;
  } else {
    cfg.rows.forEach((r) => {
      const rid = cfg.rowId ? cfg.rowId(r) : '';
      h += `<tr data-row="${esc(rid)}" ${cfg.clickable === false ? '' : 'style="cursor:pointer"'}>`;
      cols.forEach((c) => {
        const val = c.render ? c.render(r) : esc((r as Record<string, unknown>)[c.key] ?? '-');
        h += `<td class="${c.cls || ''}" style="${c.align ? 'text-align:' + c.align : ''}">${val}</td>`;
      });
      h += '</tr>';
    });
  }
  h += '</tbody></table></div>';
  return h;
};

export const emptyInline = (text: string): string =>
  `<div class="empty" style="padding:26px"><div class="ico">${icon('search', 22)}</div><b>${esc(text)}</b><span class="xs">调整筛选条件试试</span></div>`;

export const empty = (title: string, sub?: string): string =>
  `<div class="empty"><div class="ico">${icon('file', 24)}</div><b>${esc(title)}</b><div class="xs">${esc(sub || '')}</div></div>`;

/* ---------------- 分页 ---------------- */
export const pager = (total: number, page: number, size: number, sizes = [10, 20, 50]): string => {
  const pages = Math.max(1, Math.ceil(total / size));
  page = clamp(page, 1, pages);
  const nums: number[] = [];
  const push = (n: number) => { if (!nums.includes(n)) nums.push(n); };
  push(1);
  for (let i = page - 1; i <= page + 1; i++) if (i > 1 && i < pages) push(i);
  if (pages > 1) push(pages);
  nums.sort((a, b) => a - b);
  let btns = '';
  nums.forEach((n, i) => {
    if (i && n - nums[i - 1] > 1) btns += '<span class="muted">…</span>';
    btns += `<button data-page="${n}" class="${n === page ? 'on' : ''}">${n}</button>`;
  });
  return `<div class="pager">
    <span>共 <b class="num" style="color:var(--ink)">${total}</b> 条</span>
    <select class="select-sm" data-size style="height:29px;font-size:12px">
      ${sizes.map((s) => `<option value="${s}" ${s === size ? 'selected' : ''}>${s} 条/页</option>`).join('')}
    </select>
    <span class="grow"></span>
    <button data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${icon('chevL', 13)}</button>
    ${btns}
    <button data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>${icon('chevR', 13)}</button>
  </div>`;
};

/* ---------------- 原子组件 ---------------- */
export const tag = (text: string, tone = ''): string => `<span class="tag ${tone}">${esc(text)}</span>`;

export const stageTag = (stage: string): string => tag(stage, stageTone(stage));

export const user = (name: string, sub?: string, size = 32): string =>
  `<div class="user-cell">${avatar(name, size)}<div style="min-width:0"><div class="u-name">${esc(name)}</div>${sub ? `<div class="u-sub">${esc(sub)}</div>` : ''}</div></div>`;

export const progress = (p: number, tone?: string): string =>
  `<div class="progress">${p > 0 ? `<i style="width:${clamp(p, 0, 100)}%;${tone ? 'background:' + tone : ''}"></i>` : ''}</div>`;

export interface KpiOpt {
  label: string;
  value: string | number;
  unit?: string;
  sub?: string;
  icon?: string;
  trend?: number;
  spark?: string;
}

export const kpi = (o: KpiOpt): string => `<div class="kpi">
  <div class="k-top"><span class="k-ico">${icon(o.icon || 'chart', 15)}</span>${esc(o.label)}</div>
  <div class="k-val num">${o.value}${o.unit ? `<small>${esc(o.unit)}</small>` : ''}</div>
  <div class="k-sub">${o.trend != null ? `<span class="trend ${o.trend > 0 ? 'up' : 'down'}">${icon(o.trend > 0 ? 'up' : 'down', 11)}${Math.abs(o.trend)}%</span>` : ''}<span>${esc(o.sub || '')}</span></div>
  ${o.spark ? `<div class="spark">${o.spark}</div>` : ''}
</div>`;

export const sectionTitle = (t: string): string => `<div class="section-title">${esc(t)}</div>`;

export const copyText = async (text: string): Promise<void> => {
  try {
    await navigator.clipboard.writeText(text);
    toast('已复制到剪贴板', 'ok');
  } catch {
    toast('复制失败，请手动选择', 'warn');
  }
};

export const pageHead = (title: string, sub: string, actions = ''): string =>
  `<div class="page-head"><div><h1>${esc(title)}</h1><p>${sub}</p></div><div class="actions">${actions}</div></div>`;

export { colorOf, pct };
