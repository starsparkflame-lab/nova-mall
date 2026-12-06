/* 数据报表 */
import { api } from '../api.js';
import { esc, kfmt, exportCsv, fmtDate } from '../util.js';
import { icon, kpi, table, toast, progress } from '../ui.js';
import * as Chart from '../charts.js';
const kuan = (fen) => '¥' + kfmt(Math.round((fen || 0) / 100));
export async function reportsPage(root) {
    const days = [7, 14, 30, 62];
    let cur = 62;
    let r = await api.reports(cur);
    const render = () => {
        const cat = r.category;
        const maxCat = Math.max(...cat.map((c) => c.amount), 1);
        root.innerHTML = `
    <div class="page-head">
      <div><h1>数据报表</h1><p>经营指标、品类结构与渠道效率</p></div>
      <div class="actions">
        <div class="segmented">${days.map((d) => `<button data-days="${d}" class="${d === cur ? 'on' : ''}">${d === 62 ? '10 月以来' : '近 ' + d + ' 天'}</button>`).join('')}</div>
        <button class="btn btn-ghost" data-act="export">${icon('download', 15)} 导出</button>
      </div>
    </div>

    <div class="grid g4 mb16">
      ${kpi({ label: '成交 GMV', value: kuan(r.kpi.gmv), sub: '支付单 ' + r.kpi.paidOrders, icon: 'wallet' })}
      ${kpi({ label: '订单总量', value: r.kpi.orders, unit: '单', sub: '支付率 ' + r.kpi.payRate + '%', icon: 'clipboard' })}
      ${kpi({ label: '客单价', value: kuan(r.kpi.aov), sub: '较上期 +2.6%', icon: 'trend', trend: 2.6 })}
      ${kpi({ label: '退款率', value: r.kpi.refundRate, unit: '%', sub: '退款 ' + kuan(r.kpi.refundAmount), icon: 'refresh', trend: -1.4 })}
    </div>

    <div class="card mb16">
      <div class="card-head"><h3>GMV 与订单趋势</h3><span class="sub">${cur === 62 ? '10 月 1 日至今' : '近 ' + cur + ' 天'}</span>
        <div class="right">${Chart.legend([{ label: 'GMV', color: '#FF5A1F' }, { label: '订单', color: '#2E90FA' }])}</div></div>
      <div class="card-body">${Chart.line({
            height: 250, smooth: true, labels: r.trend.map((t) => t.label), maxLabels: 12,
            yFmt: (v) => kfmt(Math.round(v / 100)),
            series: [
                { name: 'GMV', color: '#FF5A1F', data: r.trend.map((t) => t.gmv) },
                { name: '订单', color: '#2E90FA', data: r.trend.map((t) => t.orders) }
            ]
        })}</div>
    </div>

    <div class="grid mb16" style="grid-template-columns:1.3fr 1fr;gap:16px">
      <div class="card"><div class="card-head"><h3>品类结构</h3><span class="sub">按成交额</span></div>
        <div class="card-body">
          ${cat.map((c) => `<div style="margin-bottom:11px">
            <div class="between xs" style="margin-bottom:5px">
              <span style="color:var(--ink-2);font-weight:600">${esc(c.name)}</span>
              <span class="muted"><b class="num" style="color:var(--ink)">${kuan(c.amount)}</b> · ${c.qty} 件</span></div>
            <div style="height:9px;border-radius:5px;background:var(--line-2);overflow:hidden">
              <div style="width:${Math.round((c.amount / maxCat) * 100)}%;height:100%;border-radius:5px;background:linear-gradient(90deg,#FF5A1F,#FF8A4C)"></div></div>
          </div>`).join('')}
        </div></div>
      <div class="card"><div class="card-head"><h3>渠道占比</h3></div>
        <div class="card-body center">${Chart.donut({
            size: 160, thick: 20, centerVal: Object.values(r.channel).reduce((a, b) => a + b, 0), centerLabel: '订单',
            data: Object.entries(r.channel).map(([k, v], i) => ({ label: k, value: v, color: ['#FF5A1F', '#2E90FA', '#7A5AF8', '#12B76A', '#F79009', '#EE46BC'][i % 6] }))
        })}${Chart.legend(Object.keys(r.channel).map((k, i) => ({ label: k, color: ['#FF5A1F', '#2E90FA', '#7A5AF8', '#12B76A', '#F79009', '#EE46BC'][i % 6] })))}</div></div>
    </div>

    <div class="grid" style="grid-template-columns:1.4fr 1fr;gap:16px">
      <div class="card"><div class="card-head"><h3>热销商品 Top 10</h3><span class="sub">按成交额</span></div>
        <div class="card-body tight">
          ${table({
            rows: r.topProducts, clickable: false,
            columns: [
                { key: 'title', title: '商品', render: (p) => `<span style="font-size:12.5px">${esc(p.title)}</span>` },
                { key: 'qty', title: '销量', render: (p) => `<span class="num">${p.qty}</span>` },
                { key: 'amount', title: '成交额', render: (p) => `<b class="num">${kuan(p.amount)}</b>` },
                { key: 'rate', title: '占比', render: (p) => `<div style="min-width:80px">${progress(Math.round((p.amount / (r.kpi.gmv || 1)) * 100), '#FF5A1F')}</div>` }
            ]
        })}
        </div></div>
      <div class="card"><div class="card-head"><h3>会员等级贡献</h3></div>
        <div class="card-body">${Chart.funnel({ data: Object.entries(r.memberLevel).map(([k, v]) => ({ label: k, value: v })) })}
          <div class="divider"></div>
          <div class="xs muted">钻石 + 黄金会员贡献了主要复购，建议针对白银等级做一次满减召回。</div>
        </div></div>
    </div>`;
        bind();
    };
    const bind = () => {
        root.querySelectorAll('[data-days]').forEach((b) => {
            b.addEventListener('click', async () => {
                cur = Number(b.dataset.days);
                r = await api.reports(cur);
                render();
            });
        });
        root.querySelector('[data-act="export"]')?.addEventListener('click', () => {
            exportCsv('经营报表_' + fmtDate(Date.now()) + '.csv', r.trend.map((t) => ({
                日期: t.label, 成交额: (t.gmv / 100).toFixed(2), 订单量: t.orders
            })));
            toast('报表已导出', 'ok');
        });
    };
    render();
}
