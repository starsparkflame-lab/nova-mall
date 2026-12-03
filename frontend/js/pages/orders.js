/* 订单中心 */
import { api } from '../api.js';
import { esc, fmtDate, fmtDT, fmtTime, exportCsv, canWrite } from '../util.js';
import { icon, kpi, table, pager, tag, toast, modal, drawer, form, readForm, sectionTitle } from '../ui.js';
const yuan = (fen) => '¥' + ((fen || 0) / 100).toFixed(2);
const statusTone = (s) => ({ '待支付': 'warn', '待发货': 'info', '待收货': 'violet', '已完成': 'ok', '已取消': 'line', '退款中': 'danger', '已退款': 'danger' }[s] || '');
/** 状态流转时间轴 */
function flowHtml(o) {
    const steps = [
        { name: '提交订单', at: o.createdAt, done: true },
        { name: '买家付款', at: o.paidAt, done: !!o.paidAt },
        { name: '仓库发货', at: o.shippedAt, done: !!o.shippedAt },
        { name: '确认收货', at: o.finishedAt, done: !!o.finishedAt }
    ];
    const voided = ['已取消', '已退款', '退款中'].includes(o.status);
    if (o.status === '已取消')
        steps[3] = { name: '订单关闭', at: o.closedAt, done: !!o.closedAt };
    if (['已退款'].includes(o.status))
        steps[3] = { name: '退款完成', at: o.finishedAt, done: !!o.finishedAt };
    const dots = steps.map((s, i) => {
        const isCur = !s.done ? steps.slice(0, i).every((x) => x.done) : false;
        const cls = s.done ? 'done' : (isCur ? 'cur' : '');
        return `<div class="flow-step ${cls}">
      <div class="dot">${s.done ? '✓' : i + 1}</div>
      <b>${esc(s.name)}</b>
      <span>${s.at ? esc(fmtDT(s.at).slice(5)) : '待处理'}</span>
    </div>`;
    }).join('');
    const tip = voided
        ? `<div class="flow-void">${icon('help', 13)} 当前订单已进入${o.status === '退款中' ? '售后处理' : o.status}流程${o.remark ? '：' + esc(o.remark) : ''}</div>`
        : '';
    return `<div class="flow">${dots}</div>${tip}`;
}
export async function ordersPage(root, params) {
    const refs = await api.refs();
    const S = { kw: params.kw || '', status: params.status || '', channel: '', page: 1, size: 10, sort: 'createdAt', dir: 'desc', checked: new Set() };
    const draw = async () => {
        const res = await api.orders.list({ kw: S.kw, status: S.status, channel: S.channel, page: S.page, size: S.size, sort: S.sort, dir: S.dir });
        const box = root.querySelector('#order-list');
        if (!box)
            return;
        box.innerHTML = table({
            rows: res.items, sort: { key: S.sort, dir: S.dir },
            columns: [
                {
                    key: 'id', title: '订单号', sortable: true, render: (o) => `<div class="row" style="gap:8px">
            <input type="checkbox" data-check="${esc(o.id)}" ${S.checked.has(o.id) ? 'checked' : ''} style="width:14px;height:14px;accent-color:var(--brand)">
            <div><div class="cell-main mono-sm" style="font-size:12px">${esc(o.id)}</div>
            <div class="cell-sub">${esc(fmtDT(o.createdAt))}</div></div></div>`
                },
                { key: 'memberName', title: '买家', render: (o) => `<div><div style="font-size:12.5px;font-weight:600;color:var(--ink)">${esc(o.memberName)}</div>
          <div class="cell-sub">${esc(o.channel)}</div></div>` },
                { key: 'payAmount', title: '实付', sortable: true, render: (o) => `<b class="num" style="color:var(--ink)">${yuan(o.payAmount)}</b><div class="cell-sub">${o.skuLines} 种 / ${o.itemCount} 件</div>` },
                { key: 'status', title: '状态', render: (o) => tag(o.status, statusTone(o.status)) },
                { key: 'payType', title: '支付', render: (o) => `<span class="xs muted">${esc(o.payType || '—')}</span>` },
                { key: 'warehouseId', title: '仓库', render: (o) => `<span class="xs muted">${esc(refs.warehouses.find((w) => w.id === o.warehouseId)?.name || '-')}</span>` },
                {
                    key: 'op', title: '', align: 'right', render: (o) => `<div class="op">
            ${o.status === '待发货' && canWrite('fulfillment') ? `<button class="btn btn-xs btn-soft" data-act="ship" data-id="${o.id}">发货</button>` : ''}
            ${o.status === '待支付' && canWrite('orders') ? `<button class="btn btn-xs btn-soft" data-act="pay" data-id="${o.id}">收款</button>` : ''}
            <button class="btn btn-xs btn-ghost" data-act="view" data-id="${o.id}">详情</button></div>`
                }
            ],
            rowId: (o) => o.id
        }) + pager(res.total, S.page, S.size);
        const k = res.kpi;
        const kbox = root.querySelector('#order-kpi');
        if (kbox) {
            kbox.innerHTML = `
        ${kpi({ label: '订单总量', value: k.total, unit: '单', sub: 'GMV ' + yuan(k.gmv), icon: 'clipboard' })}
        ${kpi({ label: '待支付', value: k.unpaid, unit: '单', sub: '30 分钟后自动关闭', icon: 'clock' })}
        ${kpi({ label: '待发货', value: k.pendingShip, unit: '单', sub: '待履约', icon: 'upload', trend: -4.1 })}
        ${kpi({ label: '待收货', value: k.shipping, unit: '单', sub: '已完成 ' + k.finished, icon: 'trend' })}`;
        }
    };
    const orderDetail = async (id) => {
        const d = await api.orders.detail(id);
        const o = d.order;
        const canPay = o.status === '待支付';
        const canShip = o.status === '待发货';
        const canReceive = o.status === '待收货';
        const canRefund = ['待发货', '待收货', '已完成'].includes(o.status);
        const body = `
      <div class="row" style="gap:10px;align-items:flex-start;flex-wrap:wrap">
        <div style="flex:1;min-width:200px">
          <div class="row" style="gap:8px">${tag(o.status, statusTone(o.status))}<span class="xs muted">${esc(fmtDT(o.createdAt))} · ${esc(o.channel)} · ${esc(o.payType || '未支付')}</span></div>
          <div class="xs muted mt4">买家 ${esc(o.memberName)}（${esc(o.memberId)}）</div>
        </div>
        <div style="text-align:right"><div class="b num" style="font-size:20px;color:var(--brand-700)">${yuan(o.payAmount)}</div>
          <div class="xs muted">商品 ${yuan(o.totalAmount)} + 运费 ${yuan(o.freight)} - 优惠 ${yuan(o.discount)}</div>
          ${o.couponAmount ? `<div class="xs" style="color:var(--ok)">其中优惠券抵扣 ${yuan(o.couponAmount)}</div>` : ''}</div>
      </div>

      <div class="row wrap mt12" style="gap:8px">
        ${canPay && canWrite('orders') ? `<button class="btn btn-sm btn-primary" data-step="pay">收款</button><button class="btn btn-sm btn-ghost" data-step="cancel">取消订单</button>` : ''}
        ${canShip && canWrite('fulfillment') ? `<button class="btn btn-sm btn-primary" data-step="ship">发货</button>` : ''}
        ${canReceive && canWrite('fulfillment') ? `<button class="btn btn-sm btn-primary" data-step="receive">确认签收</button>` : ''}
        ${canRefund && canWrite('afterSale') ? `<button class="btn btn-sm btn-ghost" data-step="refund">申请售后</button>` : ''}
      </div>

      <div class="divider"></div>
      ${sectionTitle('状态流转')}
      ${flowHtml(o)}

      <div class="divider"></div>
      ${sectionTitle('收货信息')}
      <div class="dl">
        <dt>收货人</dt><dd>${esc(o.receiver)} · ${esc(o.phone)}</dd>
        <dt>地址</dt><dd>${esc(o.address)}</dd>
        <dt>仓库</dt><dd>${esc(refs.warehouses.find((w) => w.id === o.warehouseId)?.name || '-')}</dd>
        <dt>买家</dt><dd>${esc(o.memberName)}（${esc(o.memberId)}）</dd>
      </div>

      <div class="divider"></div>
      ${sectionTitle('商品明细')}
      ${table({
            rows: d.items, clickable: false,
            columns: [
                { key: 'title', title: '商品', render: (i) => `<div><div style="font-size:12.5px;font-weight:600;color:var(--ink)">${esc(i.title)}</div>
              <div class="cell-sub">${esc(i.spec)}</div></div>` },
                { key: 'price', title: '单价', render: (i) => `<span class="num">${yuan(i.price)}</span>` },
                { key: 'qty', title: '数量', render: (i) => `<span class="num">×${i.qty}</span>` },
                { key: 'amount', title: '小计', render: (i) => `<b class="num">${yuan(i.amount)}</b>` },
                { key: 'refundStatus', title: '售后', render: (i) => i.refundStatus === '无' ? '<span class="xs muted">—</span>' : tag(i.refundStatus, 'warn') }
            ]
        })}

      ${d.shipment ? `<div class="divider"></div>${sectionTitle('物流信息')}
        <div class="dl">
          <dt>快递</dt><dd>${esc(d.shipment.express)}</dd>
          <dt>运单号</dt><dd class="mono-sm">${esc(d.shipment.waybill)}</dd>
          <dt>发货时间</dt><dd>${esc(fmtDT(d.shipment.shippedAt))}</dd>
          <dt>状态</dt><dd>${tag(d.shipment.status, d.shipment.status === '已签收' ? 'ok' : 'info')}</dd>
        </div>` : ''}

      ${d.refunds.length ? `<div class="divider"></div>${sectionTitle('售后记录')}
        ${d.refunds.map((r) => `<div class="card mb12" style="box-shadow:none"><div class="card-body" style="padding:12px">
          <div class="between"><div><b style="font-size:12.8px">${esc(r.id)} · ${esc(r.type)}</b>
            <div class="xs muted">${esc(r.reason)} · ${esc(fmtDT(r.createdAt))}</div></div>
            <div style="text-align:right">${tag(r.status, r.status === '已退款' ? 'ok' : r.status === '已拒绝' ? 'danger' : 'warn')}
              <div class="xs num">${yuan(r.amount)}</div></div></div>
          ${r.remark ? `<div class="xs mt8" style="color:var(--muted)">处理说明：${esc(r.remark)}</div>` : ''}
        </div></div>`).join('')}` : ''}

      <div class="divider"></div>
      ${sectionTitle('库存流水（本单）')}
      ${d.stockLogs.length ? table({
            rows: d.stockLogs, clickable: false,
            columns: [
                { key: 'at', title: '时间', render: (l) => `<span class="xs muted">${esc(fmtTime(l.at))}</span>` },
                { key: 'type', title: '类型', render: (l) => tag(l.type, 'line') },
                { key: 'qty', title: '数量', render: (l) => `<span class="num">${l.qty}</span>` },
                { key: 'change', title: '变化', render: (l) => `<span class="num xs muted">${l.before} → ${l.after}</span>` },
                { key: 'remark', title: '备注', render: (l) => `<span class="xs muted">${esc(l.remark)}</span>` }
            ]
        }) : `<div class="xs muted">暂无流水</div>`}`;
        drawer({
            title: '订单详情',
            head: `<b style="font-size:15px;color:var(--ink)">订单详情</b><span class="mono-sm xs muted" style="margin-left:8px">${esc(o.id)}</span>
        <button class="x" data-close style="margin-left:auto;width:30px;height:30px;border-radius:8px;display:grid;place-items:center;color:var(--muted)">${icon('x', 16)}</button>`,
            body,
            footer: `<button class="btn btn-ghost" data-close>关闭</button><button class="btn btn-primary" data-copy>复制订单号</button>`,
            onMount(wrap, close) {
                wrap.addEventListener('click', async (e) => {
                    const t = e.target;
                    if (t.closest('[data-copy]')) {
                        navigator.clipboard?.writeText(o.id);
                        toast('已复制订单号', 'ok');
                        return;
                    }
                    const step = t.closest('[data-step]');
                    if (!step)
                        return;
                    const s = step.dataset.step;
                    try {
                        if (s === 'pay') {
                            await api.orders.pay(o.id, '微信支付');
                            toast('收款成功，订单进入待发货', 'ok');
                        }
                        if (s === 'ship') {
                            await api.orders.ship(o.id, '顺丰速运');
                            toast('已发货', 'ok');
                        }
                        if (s === 'receive') {
                            await api.orders.receive(o.id);
                            toast('已确认签收', 'ok');
                        }
                        if (s === 'cancel') {
                            if (!(await confirmShip('确认取消该订单？', '取消后锁定库存会立即释放。')))
                                return;
                            await api.orders.cancel(o.id, '运营取消');
                            toast('订单已取消，库存已释放', 'ok');
                        }
                        if (s === 'refund') {
                            close();
                            refundForm(o.id, '仅退款');
                            return;
                        }
                        close();
                        ordersPage(root, params);
                    }
                    catch (err) {
                        toast(err.message, 'err');
                    }
                });
            }
        });
    };
    function confirmShip(title, text) {
        return new Promise((resolve) => {
            modal({
                title, narrow: true,
                body: `<p style="font-size:13.5px;line-height:1.7">${esc(text)}</p>`,
                footer: `<button class="btn btn-ghost" data-close>取消</button><button class="btn btn-danger" data-ok>确认</button>`,
                onOk: () => resolve(true),
                onCancel: () => resolve(false)
            });
        });
    }
    const refundForm = (orderId, type) => {
        modal({
            title: '申请售后 · ' + orderId, narrow: true,
            body: form([
                { key: 'type', label: '售后类型', type: 'select', options: refs.meta.refundTypes },
                { key: 'reason', label: '申请原因', type: 'textarea', rows: 3, required: true, full: true },
                { key: 'amount', label: '退款金额（分，可空）', type: 'number', min: 0 }
            ], { type, reason: '', amount: '' }),
            okText: '提交',
            onOk: async (box, close) => {
                const v = readForm(box);
                if (!v.reason) {
                    toast('请填写原因', 'err');
                    return false;
                }
                try {
                    await api.orders.refund(orderId, v.type, v.reason, v.amount ? Number(v.amount) : undefined);
                    toast('售后单已提交', 'ok');
                    close();
                    ordersPage(root, params);
                }
                catch (e) {
                    toast(e.message, 'err');
                    return false;
                }
            }
        });
    };
    const shipForm = (orderId) => {
        modal({
            title: '订单发货', narrow: true,
            body: form([
                { key: 'express', label: '快递公司', type: 'select', options: refs.meta.expresses },
                { key: 'waybill', label: '运单号（可空，留空自动生成）' }
            ], { express: '顺丰速运', waybill: '' }),
            okText: '确认发货',
            onOk: async (box, close) => {
                const v = readForm(box);
                try {
                    await api.orders.ship(orderId, v.express, v.waybill || undefined);
                    toast('已发货', 'ok');
                    close();
                    ordersPage(root, params);
                }
                catch (e) {
                    toast(e.message, 'err');
                    return false;
                }
            }
        });
    };
    const createForm = async () => {
        const skus = (await api.skus.list({ size: 200 })).items.filter((s) => s.stock > 0);
        const pmap = new Map(refs.products.map((p) => [p.id, p]));
        modal({
            title: '手工下单（模拟前台建单）', wide: true,
            body: `<div class="xs muted mb12">提交时会走完整的库存锁定、优惠券规则与幂等校验，可在订单详情里看到库存流水。</div>
        ${form([
                { key: 'memberId', label: '会员', type: 'select', required: true, options: refs.members.map((m) => ({ value: m.id, label: `${m.nickname}（${m.level} · ${m.phone}）` })) },
                { key: 'channel', label: '来源渠道', type: 'select', options: refs.meta.channels },
                { key: 'skuId', label: '商品 SKU', type: 'select', required: true, options: skus.slice(0, 200).map((s) => ({ value: s.id, label: `${pmap.get(s.productId)?.name || ''} ${s.spec} · ¥${(s.price / 100).toFixed(2)} · 库存${s.stock}` })) },
                { key: 'qty', label: '数量', type: 'number', min: 1, value: 1 },
                { key: 'coupon', label: '优惠券', type: 'select', options: [{ value: '', label: '不使用优惠券' }] },
                { key: 'receiver', label: '收货人', placeholder: '默认取会员昵称' },
                { key: 'phone', label: '手机号', placeholder: '默认取会员手机' },
                { key: 'address', label: '收货地址', full: true, placeholder: '默认取会员城市' }
            ], { channel: 'App', qty: 1 })}`,
            okText: '创建订单',
            onMount(box) {
                const memberSel = box.querySelector('[data-field="memberId"]');
                const couponSel = box.querySelector('[data-field="coupon"]');
                const load = async () => {
                    try {
                        const res = await api.coupons.available(memberSel.value, 0);
                        couponSel.innerHTML = `<option value="">不使用优惠券</option>` + res.items.map((c) => `<option value="${c.userCouponId}">${esc(c.name)}${c.usable ? '' : '（本单不适用）'}</option>`).join('');
                    }
                    catch {
                        /* 忽略：券服务不可用时不阻塞下单 */
                    }
                };
                memberSel.addEventListener('change', load);
                load();
            },
            onOk: async (box, close) => {
                const v = readForm(box);
                if (!v.memberId || !v.skuId) {
                    toast('请选择会员与商品', 'err');
                    return false;
                }
                try {
                    const order = await api.orders.create({
                        memberId: v.memberId, items: [{ skuId: v.skuId, qty: Number(v.qty || 1) }],
                        clientToken: 'ui-' + Date.now(), channel: v.channel,
                        receiver: v.receiver, phone: v.phone, address: v.address,
                        couponIds: v.coupon ? [v.coupon] : null
                    });
                    toast('订单已创建：' + order.id + (order.couponAmount ? `，用券抵扣 ¥${(order.couponAmount / 100).toFixed(2)}` : ''), 'ok');
                    close();
                    ordersPage(root, params);
                }
                catch (e) {
                    toast(e.message, 'err');
                    return false;
                }
            }
        });
    };
    /* 首屏 */
    const first = await api.orders.list({ kw: S.kw, status: S.status, channel: S.channel, page: 1, size: S.size, sort: S.sort, dir: S.dir });
    root.innerHTML = `
  <div class="page-head">
    <div><h1>订单中心</h1><p>订单状态机 · 库存扣减 · 履约与售后全链路</p></div>
    <div class="actions">
      <button class="btn btn-ghost" data-act="export">${icon('download', 15)} 导出</button>
      ${canWrite('fulfillment') ? `<button class="btn btn-ghost" data-act="batch">${icon('upload', 15)} 批量发货</button>` : ''}
      ${canWrite('orders') ? `<button class="btn btn-primary" data-act="new">${icon('plus', 15)} 手工下单</button>` : ''}
    </div>
  </div>
  <div class="grid g4 mb16" id="order-kpi"></div>
  <div class="card">
    <div class="toolbar">
      <div class="search-box">${icon('search', 15)}<input class="input" id="kw" placeholder="搜索订单号 / 买家 / 手机号" value="${esc(S.kw)}"></div>
      <select class="select-sm" id="f-status"><option value="">全部状态</option>${refs.meta.orderStatuses.map((s) => `<option ${S.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
      <select class="select-sm" id="f-channel"><option value="">全部渠道</option>${refs.meta.channels.map((c) => `<option>${esc(c)}</option>`).join('')}</select>
      <span class="grow"></span>
      <span class="xs muted">共 ${first.total} 单</span>
    </div>
    <div id="order-list"></div>
  </div>`;
    const kbox = root.querySelector('#order-kpi');
    kbox.innerHTML = `
    ${kpi({ label: '订单总量', value: first.kpi.total, unit: '单', sub: 'GMV ' + yuan(first.kpi.gmv), icon: 'clipboard' })}
    ${kpi({ label: '待支付', value: first.kpi.unpaid, unit: '单', sub: '30 分钟后自动关闭', icon: 'clock' })}
    ${kpi({ label: '待发货', value: first.kpi.pendingShip, unit: '单', sub: '待履约', icon: 'upload', trend: -4.1 })}
    ${kpi({ label: '待收货', value: first.kpi.shipping, unit: '单', sub: '已完成 ' + first.kpi.finished, icon: 'trend' })}`;
    await draw();
    root.addEventListener('click', async (e) => {
        const t = e.target;
        const pg = t.closest('[data-page]');
        if (pg) {
            S.page = Number(pg.dataset.page);
            await draw();
            return;
        }
        const th = t.closest('[data-sort]');
        if (th) {
            const k = th.dataset.sort;
            S.dir = S.sort === k && S.dir === 'desc' ? 'asc' : 'desc';
            S.sort = k;
            await draw();
            return;
        }
        const act = t.closest('[data-act]');
        if (act) {
            const a = act.dataset.act;
            if (a === 'new') {
                await createForm();
                return;
            }
            if (a === 'export') {
                const all = (await api.orders.list({ kw: S.kw, status: S.status, channel: S.channel, size: 999 })).items;
                exportCsv('订单_' + fmtDate(Date.now()) + '.csv', all.map((o) => ({
                    订单号: o.id, 买家: o.memberName, 实付: (o.payAmount / 100).toFixed(2), 状态: o.status,
                    渠道: o.channel, 支付方式: o.payType, 下单时间: fmtDT(o.createdAt), 仓库: o.warehouseId
                })));
                toast('已导出', 'ok');
                return;
            }
            if (a === 'batch') {
                const ids = Array.from(S.checked);
                if (!ids.length) {
                    toast('请先在列表中勾选订单', 'warn');
                    return;
                }
                try {
                    const r = await api.orders.batchShip(ids, '顺丰速运');
                    toast(`批量发货成功 ${r.ok} 单` + (r.fail.length ? `，失败 ${r.fail.length} 单` : ''), r.fail.length ? 'warn' : 'ok');
                    S.checked.clear();
                    ordersPage(root, params);
                }
                catch (err) {
                    toast(err.message, 'err');
                }
                return;
            }
            if (a === 'ship') {
                shipForm(act.dataset.id);
                return;
            }
            if (a === 'pay') {
                try {
                    await api.orders.pay(act.dataset.id, '微信支付');
                    toast('收款成功', 'ok');
                    ordersPage(root, params);
                }
                catch (err) {
                    toast(err.message, 'err');
                }
                return;
            }
            if (a === 'view') {
                await orderDetail(act.dataset.id);
                return;
            }
        }
        if (t.closest('[data-check]'))
            return;
        const tr = t.closest('tr[data-row]');
        if (tr && !t.closest('button') && !t.closest('input'))
            await orderDetail(tr.dataset.row);
    });
    root.addEventListener('change', async (e) => {
        const el = e.target;
        if (el.type === 'checkbox' && el.dataset.check) {
            if (el.checked)
                S.checked.add(el.dataset.check);
            else
                S.checked.delete(el.dataset.check);
            return;
        }
        if (el.id === 'f-status') {
            S.status = el.value;
            S.page = 1;
            await draw();
        }
        if (el.id === 'f-channel') {
            S.channel = el.value;
            S.page = 1;
            await draw();
        }
        if (el.dataset.size) {
            S.size = Number(el.value);
            S.page = 1;
            await draw();
        }
    });
    let timer = 0;
    root.addEventListener('input', (e) => {
        const el = e.target;
        if (el.id !== 'kw')
            return;
        window.clearTimeout(timer);
        timer = window.setTimeout(async () => { S.kw = el.value.trim(); S.page = 1; await draw(); }, 250);
    });
}
