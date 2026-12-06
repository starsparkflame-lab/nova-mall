/* =========================================================
 * charts.ts —— 零依赖 SVG 图表
 * ========================================================= */
import { esc, sum, clamp } from './util.js';

let seq = 0;
const rid = (): string => 'ch' + ++seq + Math.random().toString(36).slice(2, 6);

interface Series {
  name: string;
  color: string;
  data: number[];
  dash?: boolean;
}

interface AxisCfg {
  width?: number;
  height?: number;
  labels?: string[];
  pad?: { l?: number; r?: number; t?: number; b?: number };
  yFmt?: (v: number) => string;
  unit?: string;
  maxLabels?: number;
}

function niceMax(v: number): number {
  if (!isFinite(v) || v <= 0) return 10;
  const e = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / e;
  const n = m <= 1 ? 1 : m <= 1.5 ? 1.5 : m <= 2 ? 2 : m <= 3 ? 3 : m <= 4 ? 4 : m <= 5 ? 5 : m <= 8 ? 8 : 10;
  return n * e;
}

const ticks = (max: number, count: number): number[] =>
  Array.from({ length: count + 1 }, (_, i) => (max / count) * i);

/* ---------- 折线 / 面积 ---------- */
export function line(cfg: AxisCfg & { series: Series[]; smooth?: boolean; area?: boolean; dots?: boolean }): string {
  const W = cfg.width || 760;
  const H = cfg.height || 230;
  const pad = { l: 46, r: 18, t: 18, b: 30, ...(cfg.pad || {}) };
  const labels = cfg.labels || [];
  const series = cfg.series || [];
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const max = niceMax(Math.max(...series.flatMap((s) => s.data), 1) * 1.08);
  const n = labels.length || 1;
  const X = (i: number) => pad.l + (n === 1 ? iw / 2 : (iw / (n - 1)) * i);
  const Y = (v: number) => pad.t + ih - (v / max) * ih;
  const id = rid();
  let s = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img"><defs>`;
  series.forEach((se, i) => {
    s += `<linearGradient id="${id}g${i}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${se.color}" stop-opacity="${cfg.area === false ? 0 : 0.22}"/>
      <stop offset="100%" stop-color="${se.color}" stop-opacity="0"/></linearGradient>`;
  });
  s += '</defs>';
  ticks(max, 4).forEach((t) => {
    s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="currentColor" stroke-opacity=".09" stroke-dasharray="3 4"/>`;
    s += `<text x="${pad.l - 9}" y="${Y(t) + 4}" text-anchor="end" font-size="10.5" fill="currentColor" opacity=".45">${esc(cfg.yFmt ? cfg.yFmt(t) : Math.round(t))}</text>`;
  });
  const every = Math.ceil(n / (cfg.maxLabels || 8));
  labels.forEach((lb, i) => {
    if (i % every !== 0 && i !== n - 1) return;
    s += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity=".45">${esc(lb)}</text>`;
  });
  series.forEach((se, si) => {
    const pts = se.data.map((v, i) => [X(i), Y(v)] as [number, number]);
    let d = '';
    if (cfg.smooth) {
      d = pts.reduce((acc, p, i) => {
        if (i === 0) return `M${p[0]},${p[1]}`;
        const prev = pts[i - 1];
        const cx = (prev[0] + p[0]) / 2;
        return acc + ` C${cx},${prev[1]} ${cx},${p[1]} ${p[0]},${p[1]}`;
      }, '');
    } else {
      d = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ',' + p[1]).join(' ');
    }
    if (cfg.area !== false) {
      s += `<path d="${d} L${pts[pts.length - 1][0]},${Y(0)} L${pts[0][0]},${Y(0)} Z" fill="url(#${id}g${si})"/>`;
    }
    s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" ${se.dash ? 'stroke-dasharray="5 5"' : ''}/>`;
    pts.forEach((p, i) => {
      s += `<circle cx="${p[0]}" cy="${p[1]}" r="9" fill="transparent" data-tip="${esc(labels[i] || '')} · ${esc(se.name)}：${se.data[i]}${esc(cfg.unit || '')}"/>`;
      s += `<circle cx="${p[0]}" cy="${p[1]}" r="${cfg.dots === false ? 0 : 2.8}" fill="#fff" stroke="${se.color}" stroke-width="2" pointer-events="none"/>`;
    });
  });
  s += '</svg>';
  return s;
}

/* ---------- 柱状 ---------- */
export function bar(cfg: AxisCfg & { series: Series[] }): string {
  const W = cfg.width || 760;
  const H = cfg.height || 230;
  const pad = { l: 46, r: 18, t: 18, b: 30, ...(cfg.pad || {}) };
  const labels = cfg.labels || [];
  const series = cfg.series || [];
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const n = labels.length || 1;
  const m = series.length || 1;
  const max = niceMax(Math.max(...series.flatMap((s) => s.data), 1) * 1.1);
  const gw = iw / n;
  const bw = Math.min(26, (gw * 0.62) / m);
  const Y = (v: number) => pad.t + ih - (v / max) * ih;
  let s = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img">`;
  ticks(max, 4).forEach((t) => {
    s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="currentColor" stroke-opacity=".09" stroke-dasharray="3 4"/>`;
    s += `<text x="${pad.l - 9}" y="${Y(t) + 4}" text-anchor="end" font-size="10.5" fill="currentColor" opacity=".45">${esc(cfg.yFmt ? cfg.yFmt(t) : Math.round(t))}</text>`;
  });
  labels.forEach((lb, i) => {
    const gx = pad.l + gw * i + gw / 2;
    s += `<text x="${gx}" y="${H - 8}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity=".45">${esc(lb)}</text>`;
    series.forEach((se, j) => {
      const v = se.data[i] || 0;
      const h = Math.max(1, (v / max) * ih);
      const x = gx - (bw * m + 3 * (m - 1)) / 2 + j * (bw + 3);
      s += `<rect x="${x}" y="${pad.t + ih - h}" width="${bw}" height="${h}" rx="3.5" fill="${se.color}" opacity=".92" data-tip="${esc(lb)} · ${esc(se.name)}：${v}${esc(cfg.unit || '')}"/>`;
    });
  });
  s += '</svg>';
  return s;
}

/* ---------- 环形 ---------- */
export function donut(cfg: {
  size?: number; thick?: number; centerVal?: string | number; centerLabel?: string;
  data: { label: string; value: number; color: string }[];
}): string {
  const size = cfg.size || 190;
  const thick = cfg.thick || 22;
  const data = (cfg.data || []).filter((d) => d.value > 0);
  const total = sum(data, (d) => d.value) || 1;
  const R = (size - thick) / 2;
  const cx = size / 2;
  const cy = size / 2;
  let a = -Math.PI / 2;
  let s = `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img">`;
  s += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="currentColor" stroke-opacity=".08" stroke-width="${thick}"/>`;
  data.forEach((d) => {
    const ang = (d.value / total) * Math.PI * 2;
    const x1 = cx + R * Math.cos(a);
    const y1 = cy + R * Math.sin(a);
    const x2 = cx + R * Math.cos(a + ang - 0.008);
    const y2 = cy + R * Math.sin(a + ang - 0.008);
    const large = ang > Math.PI ? 1 : 0;
    s += `<path d="M${x1},${y1} A${R},${R} 0 ${large} 1 ${x2},${y2}" fill="none" stroke="${d.color}" stroke-width="${thick}" stroke-linecap="round" data-tip="${esc(d.label)}：${d.value}（${Math.round(d.value / total * 100)}%）"/>`;
    a += ang;
  });
  s += `<text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="${Math.round(size * 0.16)}" font-weight="700" fill="currentColor">${esc(cfg.centerVal != null ? cfg.centerVal : total)}</text>`;
  if (cfg.centerLabel) s += `<text x="${cx}" y="${cy + size * 0.13}" text-anchor="middle" font-size="11" fill="currentColor" opacity=".5">${esc(cfg.centerLabel)}</text>`;
  s += '</svg>';
  return s;
}

/* ---------- 漏斗 ---------- */
export function funnel(cfg: { data: { label: string; value: number }[] }): string {
  const data = cfg.data || [];
  const total = data[0] ? data[0].value || 1 : 1;
  let s = '<div class="col" style="gap:10px">';
  data.forEach((d, i) => {
    const p = Math.max(3, Math.round((d.value / total) * 100));
    const prev = i ? data[i - 1].value : d.value;
    const conv = i ? Math.round((d.value / (prev || 1)) * 100) : 100;
    const color = ['#00BEBD', '#2ED3C6', '#5AD9C0', '#7A5AF8', '#2E90FA', '#94A3B8'][Math.min(i, 5)];
    s += `<div>
      <div class="between xs" style="margin-bottom:5px">
        <span style="color:var(--ink-2);font-weight:600">${esc(d.label)}</span>
        <span class="muted"><b class="num" style="color:var(--ink)">${d.value}</b> · 转化 ${conv}%</span>
      </div>
      <div style="height:22px;border-radius:6px;background:var(--line-2);overflow:hidden">
        <div style="width:${p}%;height:100%;border-radius:6px;background:linear-gradient(90deg,${color},${color}cc);transition:width .5s"></div>
      </div>
    </div>`;
  });
  s += '</div>';
  return s;
}

/* ---------- 迷你曲线 ---------- */
export function spark(data: number[], color: string, w = 120, h = 40): string {
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const span = max - min || 1;
  const pts = data.map((v, i) => [(w / (data.length - 1 || 1)) * i, h - ((v - min) / span) * (h - 6) - 3] as [number, number]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const id = rid();
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${color}" stop-opacity=".3"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/>
    </linearGradient></defs>
    <path d="${d} L${w},${h} L0,${h} Z" fill="url(#${id})"/>
    <path d="${d}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

/* ---------- 进度环 ---------- */
export function ring(p: number, color: string, size = 84, thick = 8, label?: string): string {
  const R = (size - thick) / 2;
  const C = 2 * Math.PI * R;
  const dash = (clamp(p, 0, 100) / 100) * C;
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${R}" fill="none" stroke="currentColor" stroke-opacity=".1" stroke-width="${thick}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${R}" fill="none" stroke="${color}" stroke-width="${thick}"
      stroke-linecap="round" stroke-dasharray="${dash} ${C}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    <text x="${size / 2}" y="${size / 2 + 5}" text-anchor="middle" font-size="${size * 0.22}" font-weight="700" fill="currentColor">${label != null ? esc(label) : p + '%'}</text>
  </svg>`;
}

export function legend(items: { label: string; color: string }[]): string {
  return '<div class="legend">' + items.map((i) => `<span><i style="background:${i.color}"></i>${esc(i.label)}</span>`).join('') + '</div>';
}

/* ---------- tooltip ---------- */
document.addEventListener('mouseover', (e) => {
  const target = (e.target as HTMLElement).closest && (e.target as HTMLElement).closest('[data-tip]');
  let tip = document.querySelector<HTMLElement>('.chart-tip');
  if (!target) {
    if (tip) tip.style.display = 'none';
    return;
  }
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'chart-tip';
    document.body.appendChild(tip);
  }
  tip.textContent = target.getAttribute('data-tip');
  tip.style.display = 'block';
  const r = target.getBoundingClientRect();
  tip.style.left = r.left + r.width / 2 + 'px';
  tip.style.top = r.top + 'px';
});
document.addEventListener('scroll', () => {
  const tip = document.querySelector<HTMLElement>('.chart-tip');
  if (tip) tip.style.display = 'none';
}, true);
