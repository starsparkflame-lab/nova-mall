/* =========================================================
 * util.ts —— 通用工具函数
 * ========================================================= */

const PALETTE = ['#0E9F6E', '#2E90FA', '#7A5AF8', '#F79009', '#EE46BC', '#12B76A', '#F04438', '#00BEBD', '#6172F3', '#DD2590', '#0BA5EC', '#DC6803'];

export const pad = (n: number): string => (n < 10 ? '0' + n : String(n));

export const esc = (s: unknown): string =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export const sum = <T>(arr: T[], f?: (x: T) => number): number =>
  arr.reduce((s, x) => s + (f ? f(x) : (x as unknown as number)), 0);

export const uniq = <T>(arr: T[]): T[] => Array.from(new Set(arr));

export const groupBy = <T>(arr: T[], f: (x: T) => string): Record<string, T[]> =>
  arr.reduce((m, x) => {
    const k = f(x);
    (m[k] = m[k] || []).push(x);
    return m;
  }, {} as Record<string, T[]>);

export const parseDate = (d: unknown): Date => {
  if (!d) return new Date(NaN);
  return new Date(String(d));
};

export const fmtDate = (d: unknown): string => {
  const x = parseDate(d);
  return isNaN(x.getTime()) ? '-' : `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};

export const fmtTime = (d: unknown): string => {
  const x = parseDate(d);
  return isNaN(x.getTime()) ? '-' : `${pad(x.getHours())}:${pad(x.getMinutes())}`;
};

export const fmtDT = (d: unknown): string => {
  const x = parseDate(d);
  return isNaN(x.getTime()) ? '-' : `${fmtDate(x)} ${fmtTime(x)}`;
};

export const fmtMD = (d: unknown): string => {
  const x = parseDate(d);
  return isNaN(x.getTime()) ? '-' : `${x.getMonth() + 1}/${x.getDate()}`;
};

export const ago = (d: unknown): string => {
  const t = parseDate(d).getTime();
  if (isNaN(t)) return '-';
  const s = (Date.now() - t) / 1000;
  if (s < 60) return '刚刚';
  if (s < 3600) return `${Math.floor(s / 60)} 分钟前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小时前`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} 天前`;
  return fmtDate(d);
};

export const kfmt = (n: number): string => {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1e8) return (v / 1e8).toFixed(1) + '亿';
  if (Math.abs(v) >= 1e4) return (v / 1e4).toFixed(v % 1e4 === 0 ? 0 : 1) + '万';
  return String(v);
};

export const money = (n: number): string => '¥' + kfmt(n);

export const pct = (a: number, b: number): number => (b ? Math.round((a / b) * 100) : 0);

export const initials = (name: string): string => {
  const s = String(name || '?').trim();
  if (/[\u4e00-\u9fa5]/.test(s)) return s.length > 2 ? s.slice(-2) : s;
  return s.slice(0, 2).toUpperCase();
};

export const colorOf = (s: string): string => {
  let h = 0;
  const t = String(s || '');
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
};

export const avatar = (name: string, size = 34): string =>
  `<span class="avatar" style="--sz:${size}px;background:${colorOf(name)}">${esc(initials(name))}</span>`;

export const escapeReg = (s: string): string => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const hl = (text: unknown, kw?: string): string => {
  const t = esc(text);
  if (!kw) return t;
  return t.replace(new RegExp('(' + escapeReg(kw) + ')', 'gi'),
    '<mark style="background:rgba(0,190,189,.22);color:inherit;border-radius:3px;padding:0 1px">$1</mark>');
};

export const debounce = <F extends (...args: any[]) => void>(fn: F, ms = 200): F => {
  let t: number;
  return function (this: unknown, ...args: any[]) {
    window.clearTimeout(t);
    t = window.setTimeout(() => fn.apply(this, args), ms);
  } as F;
};

export const download = (filename: string, content: string, mime = 'text/plain'): void => {
  const blob = new Blob([content], { type: mime + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 400);
};

export const exportCsv = (filename: string, rows: Record<string, unknown>[], headers?: string[]): void => {
  if (!rows || !rows.length) return;
  const cols = headers || Object.keys(rows[0]);
  const q = (v: unknown) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const csv = [cols.map(q).join(',')].concat(rows.map((r) => cols.map((c) => q(r[c])).join(','))).join('\r\n');
  download(filename, '\uFEFF' + csv, 'text/csv');
};

export const qs = <T extends Element>(sel: string, el: ParentNode = document): T | null =>
  el.querySelector<T>(sel);

export const qsa = <T extends Element>(sel: string, el: ParentNode = document): T[] =>
  Array.from(el.querySelectorAll<T>(sel));

export const sortRows = <T>(rows: T[], key: keyof T, dir: 'asc' | 'desc'): T[] => {
  const d = dir === 'asc' ? 1 : -1;
  return rows.slice().sort((a, b) => {
    const x = a[key] as unknown as string | number;
    const y = b[key] as unknown as string | number;
    if (x == null) return 1;
    if (y == null) return -1;
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'zh')) * d;
  });
};

export const stageTone = (stage: string): string =>
  ({ '新简历': 'info', '筛选中': 'violet', '面试中': 'warn', 'Offer': 'brand', '已入职': 'ok', '已淘汰': 'line' } as Record<string, string>)[stage] || '';

/**
 * 当前登录角色是否有某个写操作权限。
 * 前端只用于隐藏按钮，真正的校验在服务端拦截器。
 */
export const canWrite = (scope: string): boolean => {
  const app = (window as any).NovaApp;
  if (!app || typeof app.canWrite !== 'function') return true;
  return !!app.canWrite(scope);
};

/**
 * 把用户选择的图片压缩成 dataURL（聊天发图用）。
 * 默认最长边 900px、JPEG 质量 0.75，避免 base64 过大。
 */
export async function fileToCompressedDataUrl(file: File, maxSize = 900, quality = 0.75): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error('读取图片失败'));
    fr.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('图片解析失败'));
    i.src = raw;
  });
  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return raw;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}
