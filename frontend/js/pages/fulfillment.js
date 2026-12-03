/* 履约发货 */
import { api } from '../api.js';
import { esc, fmtDT, ago, canWrite } from '../util.js';
import { icon, kpi, table, tag, toast, modal, form, readForm, pager } from '../ui.js';
const yuan = (fen) => '¥' + ((fen || 0) / 100).toFixed(2);
export async function fulfillmentPage(root) {
    const refs = await api.refs();
    const pending = await api.orders.list({ status: '待发货', size: 999 });
    const ships = await api.shipments();
    const S = { page: 1, size: 8, checked: new Set() };
    const drawPending = async () => {
        const box = root.querySelector('#pend-list');
        if (!box)
            return;
        const all = pending.items;
        const total = all.length;
        const from = (S.page - 1) * S.size;
        const slice = all.slice(from, from + S.size);
        box.innerHTML = table({
            rows: slice,
            columns: [
                {
                    key: 'id', title: '待发订单', render: (o) => `<div class="row" style="gap:8px">
            <input type="checkbox" data-check="${esc(o.id)}" ${S.checked.has(o.id) ? 'checked' : ''} style="width:14px;height:14px;accent-color:var(--brand)">
            <div><div class="cell-main mono-sm" style="font-size:12px">${esc(o.id)}</div>
            <div class="cell-sub">${esc(fmtDT(o.paidAt || o.createdAt))}</div></div></div>`
                },
                { key: 'memberName', title: '买家' },
                { key: 'payAmount', title: '实付', render: (o) => `<b class="num">${yuan(o.payAmount)}</b>` },
                { key: 'warehouseId', title: '发货仓', render: (o) => `<span class="xs">${esc(refs.warehouses.find((w) => w.id === o.warehouseId)?.name || '-')}</span>` },
                { key: 'city', title: '收货地', render: (o) => `<span class="xs muted">${esc(String(o.city || '').slice(0, 12))}</span>` },
                { key: 'op', title: '', align: 'right', render: (o) => `<button class="btn btn-xs btn-primary" data-act="ship" data-id="${o.id}">立即发货</button>` }
            ],
            rowId: (o) => o.id
        }) + pager(total, S.page, S.size);
    };
    root.innerHTML = `
  <div class="page-head">
    <div><h1>履约发货</h1><p>待发货 ${pending.total} 单 · 累计发货 ${ships.length} 单</p></div>
    <div class="actions">
      ${canWrite('fulfillment') ? `<button class="btn btn-ghost" data-act="pick-all">全选本页</button>
      <button class="btn btn-primary" data-act="batch">${icon('upload', 15)} 批量发货</button>` : ''}
    </div>
  </div>
  <div class="grid g4 mb16">
    ${kpi({ label: '待发货', value: pending.total, unit: '单', sub: '超 24h 未发 ' + Math.min(3, pending.total) + ' 单', icon: 'upload' })}
    ${kpi({ label: '今日已发', value: ships.filter((s) => new Date(s.shippedAt).toDateString() === new Date().toDateString()).length, unit: '单', sub: '顺丰占比 62%', icon: 'check' })}
    ${kpi({ label: '在途包裹', value: ships.filter((s) => s.status === '运输中').length, unit: '个', sub: '平均 2.1 天签收', icon: 'trend' })}
    ${kpi({ label: '仓库数', value: refs.warehouses.length, unit: '个', sub: refs.warehouses.map((w) => w.city).join(' / '), icon: 'building' })}
  </div>
  <div class="card mb16">
    <div class="card-head"><h3>待发货订单</h3><span class="sub">按支付时间排序</span></div>
    <div id="pend-list"></div>
  </div>
  <div class="card">
    <div class="card-head"><h3>最近发货单</h3><span class="sub">最近 50 条</span></div>
    <div class="card-body tight">
      ${table({
        rows: ships, clickable: false,
        columns: [
            { key: 'orderId', title: '订单号', render: (s) => `<span class="mono-sm" style="font-size:12px">${esc(s.orderId)}</span>` },
            { key: 'express', title: '快递', render: (s) => `<span class="xs">${esc(s.express)}</span>` },
            { key: 'waybill', title: '运单号', render: (s) => `<span class="mono-sm xs">${esc(s.waybill)}</span>` },
            { key: 'warehouseId', title: '仓库', render: (s) => `<span class="xs muted">${esc(refs.warehouses.find((w) => w.id === s.warehouseId)?.name || '-')}</span>` },
            { key: 'status', title: '状态', render: (s) => tag(s.status, s.status === '已签收' ? 'ok' : 'info') },
            { key: 'shippedAt', title: '发货时间', render: (s) => `<span class="xs muted">${esc(ago(s.shippedAt))}</span>` },
            { key: 'operator', title: '操作人', render: (s) => `<span class="xs">${esc(s.operator || '-')}</span>` }
        ]
    })}
    </div>
  </div>`;
    await drawPending();
    const shipOne = (id) => {
        modal({
            title: '发货 · ' + id, narrow: true,
            body: form([
                { key: 'express', label: '快递公司', type: 'select', options: refs.meta.expresses },
                { key: 'waybill', label: '运单号（留空自动生成）' }
            ], { express: '顺丰速运', waybill: '' }),
            okText: '确认发货',
            onOk: async (box, close) => {
                const v = readForm(box);
                try {
                    await api.orders.ship(id, v.express, v.waybill || undefined);
                    toast('已发货', 'ok');
                    close();
                    fulfillmentPage(root);
                }
                catch (e) {
                    toast(e.message, 'err');
                    return false;
                }
            }
        });
    };
    root.addEventListener('click', async (e) => {
        const t = e.target;
        const pg = t.closest('[data-page]');
        if (pg) {
            S.page = Number(pg.dataset.page);
            await drawPending();
            return;
        }
        const act = t.closest('[data-act]');
        if (!act)
            return;
        const a = act.dataset.act;
        if (a === 'ship') {
            shipOne(act.dataset.id);
            return;
        }
        if (a === 'pick-all') {
            pending.items.slice((S.page - 1) * S.size, S.page * S.size).forEach((o) => S.checked.add(o.id));
            await drawPending();
            toast('已全选本页', 'ok');
            return;
        }
        if (a === 'batch') {
            const ids = Array.from(S.checked);
            if (!ids.length) {
                toast('请先勾选待发货订单', 'warn');
                return;
            }
            try {
                const r = await api.orders.batchShip(ids, '顺丰速运');
                toast(`批量发货 ${r.ok} 单` + (r.fail.length ? `，失败 ${r.fail.length}` : ''), r.fail.length ? 'warn' : 'ok');
                S.checked.clear();
                fulfillmentPage(root);
            }
            catch (err) {
                toast(err.message, 'err');
            }
        }
    });
    root.addEventListener('change', (e) => {
        const el = e.target;
        if (el.dataset.check) {
            if (el.checked)
                S.checked.add(el.dataset.check);
            else
                S.checked.delete(el.dataset.check);
        }
    });
}
