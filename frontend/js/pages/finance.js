/* 财务对账 */
import { api } from '../api.js';
import { esc, fmtDate, fmtDT, kfmt, exportCsv } from '../util.js';
import { icon, kpi, table, tag, toast, progress, modal } from '../ui.js';
import * as Chart from '../charts.js';
const yuan = (fen) => '¥' + ((fen || 0) / 100).toFixed(2);
const kuan = (fen) => '¥' + kfmt(Math.round((fen || 0) / 100));
export async function financePage(root) {
    const refs = await api.refs();
    const report = await api.reports(62);
    const paid = (await api.orders.list({ size: 999 })).items
        .filter((o) => !['待支付', '已取消'].includes(o.status));
    const refunds = (await api.refunds.list({ size: 999 })).items;
    /* 按日汇总 */
    const byDay = {};
    paid.forEach((o) => {
        const d = fmtDate(o.createdAt);
        byDay[d] = byDay[d] || { gmv: 0, refund: 0, orders: 0 };
        byDay[d].gmv += o.payAmount;
        byDay[d].orders += 1;
    });
    refunds.filter((r) => ['已退款', '已完成'].includes(r.status)).forEach((r) => {
        const d = fmtDate(r.handledAt || r.createdAt);
        byDay[d] = byDay[d] || { gmv: 0, refund: 0, orders: 0 };
        byDay[d].refund += r.amount;
    });
    const days = Object.keys(byDay).sort().slice(-14);
    const totalRefund = refunds.filter((r) => ['已退款', '已完成'].includes(r.status)).reduce((s, r) => s + r.amount, 0);
    const net = report.kpi.gmv - totalRefund;
    root.innerHTML = `
  <div class="page-head">
    <div><h1>财务对账</h1><p>交易流水、退款冲账与净收入核算</p></div>
    <div class="actions">
      <button class="btn btn-ghost" data-act="export">${icon('download', 15)} 导出对账单</button>
      <button class="btn btn-primary" data-act="print">${icon('print', 15)} 生成月结单</button>
    </div>
  </div>
  <div class="grid g4 mb16">
    ${kpi({ label: '成交 GMV', value: kuan(report.kpi.gmv), sub: '已支付 ' + report.kpi.paidOrders + ' 单', icon: 'wallet' })}
    ${kpi({ label: '退款冲账', value: kuan(totalRefund), sub: '退款率 ' + report.kpi.refundRate + '%', icon: 'refresh' })}
    ${kpi({ label: '净收入', value: kuan(net), sub: 'GMV - 退款', icon: 'trend', trend: 3.8 })}
    ${kpi({ label: '客单价 AOV', value: kuan(report.kpi.aov), sub: '支付率 ' + report.kpi.payRate + '%', icon: 'chart' })}
  </div>

  <div class="grid mb16" style="grid-template-columns:1.5fr 1fr;gap:16px">
    <div class="card"><div class="card-head"><h3>每日成交与退款</h3><span class="sub">最近 14 天</span>
      <div class="right">${Chart.legend([{ label: '成交', color: '#FF5A1F' }, { label: '退款', color: '#2E90FA' }])}</div></div>
      <div class="card-body">${Chart.bar({
        height: 220, labels: days.map((d) => d.slice(5)),
        yFmt: (v) => kfmt(Math.round(v / 100)),
        series: [
            { name: '成交', color: '#FF5A1F', data: days.map((d) => byDay[d].gmv) },
            { name: '退款', color: '#2E90FA', data: days.map((d) => byDay[d].refund) }
        ]
    })}</div></div>
    <div class="card"><div class="card-head"><h3>支付方式</h3></div>
      <div class="card-body center">${Chart.donut({
        size: 158, thick: 20, centerVal: report.kpi.paidOrders, centerLabel: '支付单',
        data: Object.entries(report.payType).map(([k, v], i) => ({ label: k, value: v, color: ['#FF5A1F', '#2E90FA', '#7A5AF8', '#12B76A', '#F79009'][i % 5] }))
    })}${Chart.legend(Object.keys(report.payType).map((k, i) => ({ label: k, color: ['#FF5A1F', '#2E90FA', '#7A5AF8', '#12B76A', '#F79009'][i % 5] })))}</div></div>
  </div>

  <div class="card mb16">
    <div class="card-head"><h3>每日对账明细</h3><span class="sub">成交 / 退款 / 净额</span></div>
    <div class="card-body tight">
      ${table({
        rows: days.slice().reverse().map((d) => ({ d, ...byDay[d] })), clickable: false,
        columns: [
            { key: 'd', title: '日期', render: (r) => `<span class="num" style="font-size:12.5px">${esc(r.d)}</span>` },
            { key: 'orders', title: '成交单数', render: (r) => `<span class="num">${r.orders}</span>` },
            { key: 'gmv', title: '成交金额', render: (r) => `<b class="num">${yuan(r.gmv)}</b>` },
            { key: 'refund', title: '退款金额', render: (r) => `<span class="num" style="color:var(--danger)">${r.refund ? '-' + yuan(r.refund) : '—'}</span>` },
            { key: 'net', title: '净收入', render: (r) => `<b class="num" style="color:var(--ok)">${yuan(r.gmv - r.refund)}</b>` },
            { key: 'rate', title: '退款占比', render: (r) => `<div class="row" style="gap:6px;min-width:110px"><div style="flex:1">${progress(r.gmv ? Math.round((r.refund / r.gmv) * 100) : 0, '#F04438')}</div>
            <span class="xs num muted">${r.gmv ? Math.round((r.refund / r.gmv) * 100) : 0}%</span></div>` }
        ]
    })}
    </div>
  </div>

  <div class="card">
    <div class="card-head"><h3>退款流水</h3><span class="sub">已退款 / 已完成</span></div>
    <div class="card-body tight">
      ${table({
        rows: refunds.filter((r) => ['已退款', '已完成'].includes(r.status)).slice(0, 20), clickable: false,
        columns: [
            { key: 'id', title: '售后单', render: (r) => `<span class="mono-sm xs">${esc(r.id)}</span>` },
            { key: 'orderId', title: '订单号', render: (r) => `<span class="mono-sm xs">${esc(r.orderId)}</span>` },
            { key: 'memberName', title: '买家' },
            { key: 'type', title: '类型', render: (r) => tag(r.type, 'line') },
            { key: 'amount', title: '退款金额', render: (r) => `<b class="num" style="color:var(--danger)">-${yuan(r.amount)}</b>` },
            { key: 'handledAt', title: '处理时间', render: (r) => `<span class="xs muted">${esc(fmtDT(r.handledAt))}</span>` },
            { key: 'operator', title: '处理人', render: (r) => `<span class="xs">${esc(r.operator || '-')}</span>` }
        ]
    })}
    </div>
  </div>`;
    root.addEventListener('click', async (e) => {
        const t = e.target;
        const act = t.closest('[data-act]');
        if (!act)
            return;
        if (act.dataset.act === 'export') {
            exportCsv('对账单_' + fmtDate(Date.now()) + '.csv', days.map((d) => ({
                日期: d, 成交单数: byDay[d].orders,
                成交金额: (byDay[d].gmv / 100).toFixed(2),
                退款金额: (byDay[d].refund / 100).toFixed(2),
                净收入: ((byDay[d].gmv - byDay[d].refund) / 100).toFixed(2)
            })));
            toast('对账单已导出', 'ok');
        }
        if (act.dataset.act === 'print') {
            modal({
                title: '月结单', wide: true,
                body: `<div style="padding:6px">
          <div style="text-align:center;font-size:18px;font-weight:700;color:var(--ink);letter-spacing:3px;margin-bottom:12px">NovaMall 交易结算单</div>
          <div class="dl">
            <dt>结算周期</dt><dd>${esc(days[0] || '-')} 至 ${esc(days[days.length - 1] || '-')}</dd>
            <dt>成交 GMV</dt><dd class="num">${kuan(report.kpi.gmv)}</dd>
            <dt>支付订单</dt><dd class="num">${report.kpi.paidOrders} 单</dd>
            <dt>退款金额</dt><dd class="num">${kuan(totalRefund)}</dd>
            <dt>净收入</dt><dd class="num b">${kuan(net)}</dd>
            <dt>客单价</dt><dd class="num">${kuan(report.kpi.aov)}</dd>
            <dt>退款率</dt><dd class="num">${report.kpi.refundRate}%</dd>
          </div>
          <div class="divider"></div>
          <div class="xs muted">制单人：${esc((window.NovaApp?.user?.() || {}).name || '-')} · 生成时间 ${esc(fmtDT(new Date().toISOString()))}</div>
        </div>`,
                footer: `<button class="btn btn-ghost" data-close>关闭</button><button class="btn btn-primary" data-print>打印</button>`,
                onMount(box) {
                    box.querySelector('[data-print]')?.addEventListener('click', () => window.print());
                }
            });
        }
    });
}
