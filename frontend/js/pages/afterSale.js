/* 售后管理 */
import { api } from '../api.js';
import { esc, fmtDT, ago, kfmt, canWrite } from '../util.js';
import { icon, kpi, table, pager, tag, toast, modal, form, readForm } from '../ui.js';
import * as Chart from '../charts.js';
const yuan = (fen) => '¥' + ((fen || 0) / 100).toFixed(2);
const tone = (s) => ({ '待审核': 'warn', '已同意': 'info', '已拒绝': 'danger', '已退款': 'ok', '已完成': 'ok' }[s] || 'line');
export async function afterSalePage(root) {
    const refs = await api.refs();
    const S = { status: '', page: 1, size: 10 };
    let dataScope = null;
    const draw = async () => {
        const res = await api.refunds.list({ status: S.status, page: S.page, size: S.size });
        dataScope = res.dataScope || null;
        const box = root.querySelector('#refund-list');
        if (!box)
            return;
        box.innerHTML = table({
            rows: res.items,
            columns: [
                { key: 'id', title: '售后单', render: (r) => `<div><div class="cell-main mono-sm" style="font-size:12px">${esc(r.id)}</div>
            <div class="cell-sub">${esc(ago(r.createdAt))}</div></div>` },
                { key: 'orderId', title: '关联订单', render: (r) => `<span class="mono-sm xs">${esc(r.orderId)}</span>` },
                { key: 'memberName', title: '买家' },
                { key: 'type', title: '类型', render: (r) => tag(r.type, 'line') },
                { key: 'amount', title: '金额', render: (r) => `<b class="num">${yuan(r.amount)}</b>` },
                { key: 'reason', title: '原因', render: (r) => `<span class="xs muted" style="display:block;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.reason)}</span>` },
                { key: 'status', title: '状态', render: (r) => tag(r.status, tone(r.status)) },
                {
                    key: 'assignee', title: '负责人', render: (r) => r.assigneeName
                        ? `<span class="xs">${esc(r.assigneeName)}</span>`
                        : `<span class="tag warn" style="font-size:10.5px">待领取</span>`
                },
                { key: 'operator', title: '处理人', render: (r) => `<span class="xs muted">${esc(r.operator || '-')}</span>` },
                {
                    key: 'op', title: '', align: 'right', render: (r) => r.status === '待审核' && canWrite('afterSale')
                        ? `<div class="op">
                 ${!r.assignee ? `<button class="btn btn-xs btn-soft" data-act="claim" data-id="${r.id}">领取</button>` : ''}
                 <button class="btn btn-xs btn-ghost" data-act="reject" data-id="${r.id}">拒绝</button>
                 <button class="btn btn-xs btn-primary" data-act="approve" data-id="${r.id}">同意退款</button></div>`
                        : `<button class="btn btn-xs btn-ghost" data-act="view" data-id="${r.id}">查看</button>`
                }
            ],
            rowId: (r) => r.id
        }) + pager(res.total, S.page, S.size);
        const kbox = root.querySelector('#refund-kpi');
        if (kbox) {
            kbox.innerHTML = `
        ${kpi({ label: '待审核', value: res.kpi.pending, unit: '单', sub: '需 24h 内处理', icon: 'clock', trend: -8 })}
        ${kpi({ label: '已退款', value: res.kpi.refunded, unit: '单', sub: '含仅退款/退货退款', icon: 'check' })}
        ${kpi({ label: '退款总额', value: kfmt(Math.round(res.kpi.amount / 100)), unit: '元', sub: '占 GMV 约 9.5%', icon: 'wallet' })}
        ${kpi({ label: '售后单量', value: res.kpi.total, unit: '单', sub: '退货退款占比最高', icon: 'refresh' })}`;
        }
    };
    /* 售后类型分布 */
    const all = (await api.refunds.list({ size: 999 })).items;
    const byType = {};
    all.forEach((r) => { byType[r.type] = (byType[r.type] || 0) + 1; });
    const byStatus = {};
    all.forEach((r) => { byStatus[r.status] = (byStatus[r.status] || 0) + 1; });
    root.innerHTML = `
  <div class="page-head">
    <div><h1>售后管理</h1><p>退款 / 退货退款 / 换货的逆向流程，同意后自动回补库存</p></div>
    <div class="actions">
      <select class="select-sm" id="f-status"><option value="">全部状态</option>${refs.meta.refundStatuses.map((s) => `<option>${esc(s)}</option>`).join('')}</select>
    </div>
  </div>
  ${dataScope ? `<div class="card mb16" style="box-shadow:none;border-color:transparent;background:var(--brand-soft)">
      <div class="card-body" style="padding:10px 14px;display:flex;align-items:center;gap:8px">
        ${icon('lock', 14)}<span style="font-size:12.5px;color:var(--brand-700);font-weight:600">数据范围：${esc(dataScope)}</span>
      </div></div>` : ''}
  <div class="grid g4 mb16" id="refund-kpi"></div>
  <div class="grid mb16" style="grid-template-columns:1fr 1fr;gap:16px">
    <div class="card"><div class="card-head"><h3>售后类型分布</h3></div>
      <div class="card-body center">${Chart.donut({
        size: 160, thick: 20, centerVal: all.length, centerLabel: '售后单',
        data: Object.entries(byType).map(([k, v], i) => ({ label: k, value: v, color: ['#FF5A1F', '#2E90FA', '#7A5AF8'][i % 3] }))
    })}${Chart.legend(Object.keys(byType).map((k, i) => ({ label: k, color: ['#FF5A1F', '#2E90FA', '#7A5AF8'][i % 3] })))}</div></div>
    <div class="card"><div class="card-head"><h3>处理状态</h3></div>
      <div class="card-body">${Chart.funnel({ data: Object.entries(byStatus).map(([k, v]) => ({ label: k, value: v })) })}</div></div>
  </div>
  <div class="card">
    <div class="card-head"><h3>售后单列表</h3><span class="sub">待审核优先</span></div>
    <div id="refund-list"></div>
  </div>`;
    await draw();
    const handle = async (id, action) => {
        if (action === 'approve') {
            modal({
                title: '同意退款', narrow: true,
                body: `<p class="xs muted mb12">同意后订单将置为「已退款」，并把商品库存回补到对应 SKU。</p>
          ${form([{ key: 'remark', label: '处理说明', type: 'textarea', rows: 3, full: true }], { remark: '客服核实无误，同意退款' })}`,
                okText: '确认退款',
                onOk: async (box, close) => {
                    const v = readForm(box);
                    try {
                        await api.refunds.handle(id, 'approve', v.remark);
                        toast('已退款，库存已回补', 'ok');
                        close();
                        afterSalePage(root);
                    }
                    catch (e) {
                        toast(e.message, 'err');
                        return false;
                    }
                }
            });
        }
        else {
            modal({
                title: '拒绝售后', narrow: true,
                body: form([{ key: 'remark', label: '拒绝原因', type: 'textarea', rows: 3, full: true, required: true }], { remark: '' }),
                okText: '确认拒绝',
                onOk: async (box, close) => {
                    const v = readForm(box);
                    if (!v.remark) {
                        toast('请填写拒绝原因', 'err');
                        return false;
                    }
                    try {
                        await api.refunds.handle(id, 'reject', v.remark);
                        toast('已拒绝', 'ok');
                        close();
                        afterSalePage(root);
                    }
                    catch (e) {
                        toast(e.message, 'err');
                        return false;
                    }
                }
            });
        }
    };
    root.addEventListener('click', async (e) => {
        const t = e.target;
        const pg = t.closest('[data-page]');
        if (pg) {
            S.page = Number(pg.dataset.page);
            await draw();
            return;
        }
        const act = t.closest('[data-act]');
        if (!act)
            return;
        const id = act.dataset.id;
        if (act.dataset.act === 'claim') {
            try {
                await api.refunds.claim(id);
                toast('已领取该售后单', 'ok');
                afterSalePage(root);
            }
            catch (err) {
                toast(err.message, 'err');
            }
            return;
        }
        if (act.dataset.act === 'approve') {
            await handle(id, 'approve');
            return;
        }
        if (act.dataset.act === 'reject') {
            await handle(id, 'reject');
            return;
        }
        if (act.dataset.act === 'view') {
            const r = all.find((x) => x.id === id);
            if (!r)
                return;
            modal({
                title: '售后单 ' + r.id, narrow: true, footer: `<button class="btn btn-ghost" data-close>关闭</button>`,
                body: `<div class="dl">
          <dt>关联订单</dt><dd class="mono-sm">${esc(r.orderId)}</dd>
          <dt>买家</dt><dd>${esc(r.memberName)}</dd>
          <dt>类型</dt><dd>${esc(r.type)}</dd>
          <dt>金额</dt><dd class="num">${yuan(r.amount)}</dd>
          <dt>原因</dt><dd>${esc(r.reason)}</dd>
          <dt>状态</dt><dd>${tag(r.status, tone(r.status))}</dd>
          <dt>提交时间</dt><dd>${esc(fmtDT(r.createdAt))}</dd>
          <dt>处理时间</dt><dd>${esc(r.handledAt ? fmtDT(r.handledAt) : '-')}</dd>
          <dt>处理人</dt><dd>${esc(r.operator || '-')}</dd>
          <dt>处理说明</dt><dd>${esc(r.remark || '-')}</dd>
        </div>`
            });
        }
    });
    root.addEventListener('change', async (e) => {
        const el = e.target;
        if (el.id === 'f-status') {
            S.status = el.value;
            S.page = 1;
            await draw();
        }
        if (el.dataset.size) {
            S.size = Number(el.value);
            S.page = 1;
            await draw();
        }
    });
}
