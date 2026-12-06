/* 经营看板 */
import { api } from '../api.js';
import type { DashboardData } from '../types.js';
import { esc, kfmt, ago, fmtTime, pct } from '../util.js';
import { icon, kpi, progress, table, toast, tag } from '../ui.js';
import * as Chart from '../charts.js';

const yuan = (fen: number): string => '¥' + kfmt(Math.round((fen || 0) / 100));

const statusTone = (s: string): string =>
  ({ '待支付': 'warn', '待发货': 'info', '待收货': 'violet', '已完成': 'ok', '已取消': 'line', '退款中': 'danger', '已退款': 'danger' } as Record<string, string>)[s] || '';

export async function dashboardPage(root: HTMLElement): Promise<void> {
  const d: DashboardData = await api.dashboard();
  const u = (window as any).NovaApp?.user?.() || { name: '访客' };
  const hour = new Date().getHours();
  const greet = hour < 9 ? '早上好' : hour < 12 ? '上午好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
  const today = new Date();
  const ms = d.trend;
  const last = ms[ms.length - 1];
  const prev = ms[ms.length - 2] || { gmv: 0 };
  const gmvTrend = prev.gmv ? Math.round(((last.gmv - prev.gmv) / prev.gmv) * 100) : 0;

  root.innerHTML = `
  <div class="card mb16" style="background:linear-gradient(115deg,#2b1204,#331a0c 45%,#4a1f0a);border:0;overflow:hidden;position:relative">
    <div style="position:absolute;right:-40px;top:-60px;width:300px;height:300px;border-radius:50%;background:radial-gradient(circle,rgba(255,138,76,.38),transparent 65%)"></div>
    <div class="card-body" style="padding:22px 24px;position:relative;display:flex;align-items:center;gap:18px;flex-wrap:wrap">
      <div style="flex:1;min-width:260px">
        <div style="color:#d3b6a4;font-size:12.5px">${esc(today.getFullYear() + ' 年 ' + (today.getMonth() + 1) + ' 月 ' + today.getDate() + ' 日 · 星期' + '日一二三四五六'[today.getDay()])}</div>
        <h2 style="color:#fff;font-size:22px;margin:6px 0 8px;letter-spacing:-.3px">${greet}，${esc(u.name)}</h2>
        <div style="color:#e0c8b8;font-size:13px">今日 GMV ${yuan(d.kpi.todayGmv)} · 待发货 <b style="color:#fff">${d.kpi.pendingShip}</b> 单 · 库存预警 <b style="color:#fff">${d.kpi.lowStock}</b> 个 SKU · 售后待审 <b style="color:#fff">${d.kpi.unpaid}</b> 待支付</div>
      </div>
      <div class="row" style="gap:9px;flex-wrap:wrap">
        <button class="btn" style="background:rgba(255,255,255,.14);color:#fff;border:1px solid rgba(255,255,255,.2)" data-go="orders">${icon('clipboard', 15)} 订单中心</button>
        <button class="btn" style="background:rgba(255,255,255,.14);color:#fff;border:1px solid rgba(255,255,255,.2)" data-go="inventory">${icon('building', 15)} 库存预警</button>
        <button class="btn" style="background:var(--brand);color:#fff" data-go="fulfillment">${icon('upload', 15)} 立即发货</button>
      </div>
    </div>
  </div>

  <div class="grid g4 mb16">
    ${kpi({ label: '累计 GMV', value: yuan(d.kpi.totalGmv).replace('¥', ''), unit: '元', sub: '今日 ' + yuan(d.kpi.todayGmv), icon: 'wallet', trend: gmvTrend, spark: Chart.spark(ms.map((m) => m.gmv), '#FF5A1F', 96, 34) })}
    ${kpi({ label: '订单量', value: d.kpi.totalOrders, unit: '单', sub: '今日 ' + d.kpi.todayOrders + ' 单', icon: 'clipboard', trend: 8.6, spark: Chart.spark(ms.map((m) => m.orders), '#2E90FA', 96, 34) })}
    ${kpi({ label: '客单价', value: yuan(d.kpi.avgOrder).replace('¥', ''), unit: '元', sub: '支付率 ' + d.kpi.payRate + '%', icon: 'trend', trend: 2.4 })}
    ${kpi({ label: '售后率', value: d.kpi.refundRate, unit: '%', sub: '待发货 ' + d.kpi.pendingShip + ' 单', icon: 'refresh', trend: -1.2 })}
  </div>

  <div class="grid mb16" style="grid-template-columns:1.5fr 1fr;gap:16px">
    <div class="card">
      <div class="card-head"><h3>GMV 与订单量趋势</h3><span class="sub">${esc(d.periodLabel || '10 月 1 日至今')}</span>
        <div class="right">${Chart.legend([{ label: 'GMV', color: '#FF5A1F' }, { label: '订单量', color: '#2E90FA' }])}</div></div>
      <div class="card-body">${Chart.line({
        height: 236, smooth: true, labels: ms.map((m) => m.label), maxLabels: 10,
        yFmt: (v) => kfmt(Math.round(v / 100)),
        series: [
          { name: 'GMV', color: '#FF5A1F', data: ms.map((m) => m.gmv) },
          { name: '订单量', color: '#2E90FA', data: ms.map((m) => m.orders) }
        ]
      })}</div>
    </div>
    <div class="card">
      <div class="card-head"><h3>订单状态分布</h3></div>
      <div class="card-body center">
        ${Chart.donut({
          size: 168, thick: 22, centerVal: d.kpi.totalOrders, centerLabel: '订单',
          data: Object.entries(d.statusDist).map(([k, v], i) => ({
            label: k, value: v as number,
            color: ['#FF5A1F', '#2E90FA', '#7A5AF8', '#12B76A', '#94A3B8', '#F04438', '#DC6803'][i % 7]
          }))
        })}
        <div class="col" style="gap:5px;margin-top:12px">
          ${Object.entries(d.statusDist).map(([k, v], i) => `<div class="between xs"><span class="muted"><i style="display:inline-block;width:7px;height:7px;border-radius:2px;background:${['#FF5A1F', '#2E90FA', '#7A5AF8', '#12B76A', '#94A3B8', '#F04438', '#DC6803'][i % 7]};margin-right:6px"></i>${esc(k)}</span><b class="num">${v}</b></div>`).join('')}
        </div>
      </div>
    </div>
  </div>

  <div class="grid mb16" style="grid-template-columns:1fr 1fr;gap:16px">
    <div class="card">
      <div class="card-head"><h3>类目销售</h3><span class="sub">按 GMV</span></div>
      <div class="card-body">${Chart.bar({
        height: 190, labels: d.category.map((c) => c.name),
        yFmt: (v) => kfmt(Math.round(v / 100)),
        series: [{ name: 'GMV', color: '#FF5A1F', data: d.category.map((c) => c.amount) }]
      })}</div>
    </div>
    <div class="card">
      <div class="card-head"><h3>渠道分布</h3><span class="sub">订单来源</span></div>
      <div class="card-body">
        ${Chart.funnel({ data: Object.entries(d.channel).sort((a, b) => (b[1] as number) - (a[1] as number)).map(([k, v]) => ({ label: k, value: v as number })) })}
      </div>
    </div>
  </div>

  <div class="grid mb16" style="grid-template-columns:1.4fr 1fr;gap:16px">
    <div class="card">
      <div class="card-head"><h3>最新订单</h3><span class="sub">实时</span>
        <div class="right"><button class="btn btn-xs btn-ghost" data-go="orders">全部订单</button></div></div>
      <div class="card-body tight">${table({
        rows: d.recentOrders, rowId: (r) => r.id,
        columns: [
          { key: 'id', title: '订单号', render: (r) => `<span class="mono-sm" style="font-size:12px">${esc(r.id)}</span>` },
          { key: 'memberName', title: '买家' },
          { key: 'payAmount', title: '金额', render: (r) => `<b class="num">${yuan(r.payAmount)}</b>` },
          { key: 'status', title: '状态', render: (r) => tag(r.status, statusTone(r.status)) },
          { key: 'channel', title: '渠道', render: (r) => `<span class="xs muted">${esc(r.channel)}</span>` }
        ]
      })}</div>
    </div>
    <div class="card">
      <div class="card-head"><h3>库存预警</h3><span class="sub">低于 20 件</span>
        <div class="right"><button class="btn btn-xs btn-ghost" data-go="inventory">去补货</button></div></div>
      <div class="card-body" style="padding:6px 18px 14px">
        ${d.lowStock.length ? d.lowStock.map((s) => `<div class="between" style="padding:9px 0;border-bottom:1px solid var(--line-2)">
          <div style="min-width:0"><div style="font-size:12.8px;font-weight:600;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.name)}</div>
          <div class="xs muted">${esc(s.spec)}</div></div>
          <div style="text-align:right"><b class="num" style="color:${s.stock <= 5 ? 'var(--danger)' : 'var(--warn)'}">${s.stock}</b><div class="xs muted">锁定 ${s.locked}</div></div>
        </div>`).join('') : '<div class="xs muted" style="padding:24px 0;text-align:center">库存健康</div>'}
      </div>
    </div>
  </div>

  <div class="card">
    <div class="card-head"><h3>操作日志</h3><span class="sub">团队动作流</span></div>
    <div class="card-body">
      <div class="timeline">${d.logs.slice(0, 6).map((l) => `<div class="tl-item">
        <div class="tl-time">${esc(ago(l.at))} · ${esc(l.who)}</div>
        <div class="tl-text" style="font-size:12.8px">${esc(l.text)}</div></div>`).join('')}</div>
    </div>
  </div>`;

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const g = t.closest<HTMLElement>('[data-go]');
    if (g) { (window as any).NovaApp.go(g.dataset.go); return; }
    const tr = t.closest<HTMLElement>('tr[data-row]');
    if (tr) (window as any).NovaApp.go('orders', { kw: tr.dataset.row! });
  });
}
