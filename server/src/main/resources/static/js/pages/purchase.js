/* =========================================================
 * 采购管理：供应商、采购单、审核、入库
 * ========================================================= */
import { api } from '../api.js';
import { esc, kfmt, ago, canWrite } from '../util.js';
import { icon, toast, modal, table, pager, kpi, tag } from '../ui.js';
const yuan = (fen) => '¥' + ((fen || 0) / 100).toFixed(2);
const statusTone = (s) => ({ 待审核: 'warn', 已审核: 'info', 已入库: 'ok', 已取消: 'line' }[s] || '');
export async function purchasePage(root) {
    const S = { status: '', page: 1, size: 10 };
    let sups = [];
    let opts = [];
    const draw = async () => {
        const res = await api.purchases({ status: S.status, page: S.page, size: S.size });
        const kbox = root.querySelector('#pur-kpi');
        if (kbox) {
            kbox.innerHTML = `
        ${kpi({ label: '采购单', value: res.kpi.total, unit: '张', sub: '本月累计', icon: 'download' })}
        ${kpi({ label: '待审核', value: res.kpi.pending, unit: '张', sub: '需尽快确认', icon: 'clock' })}
        ${kpi({ label: '待入库', value: res.kpi.approved, unit: '张', sub: '已审核未到货', icon: 'upload' })}
        ${kpi({ label: '采购金额', value: kfmt(Math.round(res.kpi.amount / 100)), unit: '元', sub: '含税进价合计', icon: 'wallet' })}`;
        }
        const box = root.querySelector('#pur-list');
        if (!box)
            return;
        box.innerHTML = table({
            rows: res.items,
            columns: [
                { key: 'id', title: '采购单', render: (o) => `<div><div class="cell-main mono-sm">${esc(o.id)}</div>
            <div class="cell-sub">${esc(ago(o.createdAt))}</div></div>` },
                { key: 'supplierName', title: '供应商', render: (o) => `<span class="xs">${esc(o.supplierName)}</span>` },
                { key: 'totalQty', title: '件数', align: 'right', render: (o) => `<span class="num">${o.totalQty}</span>` },
                { key: 'totalAmount', title: '采购金额', align: 'right', render: (o) => `<b class="num">${yuan(o.totalAmount)}</b>` },
                { key: 'status', title: '状态', render: (o) => tag(o.status, statusTone(o.status)) },
                { key: 'buyer', title: '采购人', render: (o) => `<span class="xs muted">${esc(o.buyer || '-')}</span>` },
                {
                    key: 'op', title: '', align: 'right', render: (o) => {
                        if (!canWrite('purchase'))
                            return `<button class="btn btn-xs btn-ghost" data-act="view" data-id="${o.id}">查看</button>`;
                        const ops = [`<button class="btn btn-xs btn-ghost" data-act="view" data-id="${o.id}">查看</button>`];
                        if (o.status === '待审核')
                            ops.unshift(`<button class="btn btn-xs btn-primary" data-act="approve" data-id="${o.id}">审核</button>`);
                        if (o.status === '已审核')
                            ops.unshift(`<button class="btn btn-xs btn-primary" data-act="receive" data-id="${o.id}">入库</button>`);
                        if (o.status === '已入库')
                            ops.unshift(`<button class="btn btn-xs btn-ghost" data-act="return" data-id="${o.id}">退货</button>`);
                        if (o.status === '待审核' || o.status === '已审核')
                            ops.push(`<button class="btn btn-xs btn-ghost" data-act="cancel" data-id="${o.id}">取消</button>`);
                        return `<div class="op">${ops.join('')}</div>`;
                    }
                }
            ],
            rowId: (o) => o.id
        }) + pager(res.total, S.page, S.size);
        box.onclick = async (e) => {
            const pg = e.target.closest('[data-page]');
            if (pg) {
                const p = Number(pg.dataset.page);
                if (!Number.isNaN(p) && p > 0) {
                    S.page = p;
                    await draw();
                }
                return;
            }
            const b = e.target.closest('[data-act]');
            if (!b)
                return;
            const id = b.dataset.id;
            const act = b.dataset.act;
            if (act === 'view') {
                await viewDetail(id);
                return;
            }
            if (act === 'approve') {
                try {
                    await api.approvePurchase(id);
                    toast('已审核，可以安排收货入库', 'ok');
                    await draw();
                }
                catch (err) {
                    toast(err.message, 'err');
                }
                return;
            }
            if (act === 'receive') {
                if (!confirm('确认这批货已经到货？入库后库存会立即增加。'))
                    return;
                try {
                    const r = await api.receivePurchase(id);
                    toast(`已入库 ${r.totalQty} 件，库存已更新`, 'ok', 3200);
                    await draw();
                }
                catch (err) {
                    toast(err.message, 'err');
                }
                return;
            }
            if (act === 'return') {
                await openReturn(id);
                return;
            }
            if (act === 'cancel') {
                if (!confirm('确定取消这张采购单？'))
                    return;
                try {
                    await api.cancelPurchase(id);
                    toast('已取消', 'ok');
                    await draw();
                }
                catch (err) {
                    toast(err.message, 'err');
                }
            }
        };
    };
    const viewDetail = async (id) => {
        const d = await api.purchaseDetail(id);
        modal({
            title: '采购单 ' + d.id, wide: true,
            body: `<div class="grid g4 mb16">
          <div><div class="xs muted">供应商</div><div>${esc(d.supplierName)}</div></div>
          <div><div class="xs muted">状态</div><div>${tag(d.status, statusTone(d.status))}</div></div>
          <div><div class="xs muted">采购人</div><div>${esc(d.buyer || '-')}</div></div>
          <div><div class="xs muted">仓库</div><div>${esc(d.warehouseId || '-')}</div></div>
        </div>
        <table class="tbl">
          <thead><tr><th>商品</th><th>规格</th><th class="right">数量</th><th class="right">进价</th><th class="right">小计</th><th class="right">已入库</th></tr></thead>
          <tbody>${d.lines.map((l) => `<tr>
            <td>${esc(l.skuName)}</td><td class="xs muted">${esc(l.spec)}</td>
            <td class="right num">${l.qty}</td><td class="right num">${yuan(l.costPrice)}</td>
            <td class="right num">${yuan(l.amount)}</td>
            <td class="right num">${l.receivedQty || 0}</td></tr>`).join('')}</tbody>
        </table>
        <div class="row between mt12"><span class="xs muted">${esc(d.remark || '')}</span>
          <b>合计 ${yuan(d.totalAmount)}</b></div>`,
            okText: '关闭'
        });
    };
    const openNew = () => {
        if (!sups.length || !opts.length) {
            toast('数据加载中，请稍后再试', 'warn');
            return;
        }
        const rows = [{ skuId: opts[0].id, qty: 50, cost: opts[0].cost || 0 }];
        const renderRows = (box) => {
            const wrap = box.querySelector('#pur-lines');
            wrap.innerHTML = rows.map((r, i) => `
        <div class="pur-line" data-i="${i}">
          <select class="select" data-sku>
            ${opts.map((o) => `<option value="${o.id}" ${o.id === r.skuId ? 'selected' : ''}>${esc(o.name)} · ${esc(o.spec)}（库存 ${o.stock}）</option>`).join('')}
          </select>
          <input class="input" type="number" min="1" data-qty value="${r.qty}" placeholder="数量">
          <input class="input" type="number" min="0" data-cost value="${r.cost}" placeholder="进价(分)">
          <button class="btn btn-xs btn-ghost" data-del="${i}">删除</button>
        </div>`).join('');
        };
        modal({
            title: '新建采购单', wide: true,
            body: `<div class="grid g2 mb16">
          <div class="field"><label class="req">供应商</label>
            <select class="select" id="pur-sup">
              ${sups.map((s) => `<option value="${s.id}">${esc(s.name)}（${esc(s.settleType)} · ${esc(s.rating)}级）</option>`).join('')}
            </select></div>
          <div class="field"><label>收货仓库</label>
            <select class="select" id="pur-wh"><option value="W01">北京亦庄中心仓</option><option value="W02">上海嘉定仓</option><option value="W03">广州白云仓</option></select></div>
        </div>
        <div class="row between mb8"><span class="xs muted">采购明细（进价单位：分）</span>
          <button class="btn btn-xs btn-ghost" id="pur-add">+ 添加一行</button></div>
        <div id="pur-lines"></div>
        <div class="field mt12"><label>备注</label><input class="input" id="pur-remark" placeholder="例如：季度补货"></div>`,
            okText: '提交采购单',
            onMount(box) {
                renderRows(box);
                box.querySelector('#pur-add').addEventListener('click', () => {
                    rows.push({ skuId: opts[0].id, qty: 20, cost: opts[0].cost || 0 });
                    renderRows(box);
                });
                box.querySelector('#pur-lines').addEventListener('click', (e) => {
                    const d = e.target.closest('[data-del]');
                    if (!d)
                        return;
                    if (rows.length <= 1) {
                        toast('至少保留一行', 'warn');
                        return;
                    }
                    rows.splice(Number(d.dataset.del), 1);
                    renderRows(box);
                });
                box.querySelector('#pur-lines').addEventListener('change', (e) => {
                    const t = e.target;
                    const line = t.closest('[data-i]');
                    if (!line)
                        return;
                    const i = Number(line.dataset.i);
                    if (t.matches('[data-sku]')) {
                        const skuId = t.value;
                        rows[i].skuId = skuId;
                        const o = opts.find((x) => x.id === skuId);
                        if (o && o.cost)
                            rows[i].cost = o.cost;
                        renderRows(box);
                    }
                    if (t.matches('[data-qty]'))
                        rows[i].qty = Math.max(1, Number(t.value));
                    if (t.matches('[data-cost]'))
                        rows[i].cost = Math.max(0, Number(t.value));
                });
            },
            onOk: async (box, close) => {
                const supplierId = (box.querySelector('#pur-sup')).value;
                const warehouseId = (box.querySelector('#pur-wh')).value;
                const remark = (box.querySelector('#pur-remark')).value;
                try {
                    const o = await api.createPurchase({ supplierId, warehouseId, remark, items: rows });
                    toast('采购单已创建：' + o.id, 'ok', 3200);
                    close();
                    S.page = 1;
                    await draw();
                }
                catch (e) {
                    toast(e.message, 'err');
                    return false;
                }
            }
        });
    };
    let tab = 'orders';
    root.innerHTML = `
  <div class="page-head">
    <div><h1>采购管理</h1><p>向供应商下采购单，审核后收货入库；质量问题可退货给供应商</p></div>
    <div class="actions">
      <div class="seg" id="pur-tab">
        <button class="on" data-tab="orders">采购单</button>
        <button data-tab="returns">退货单</button>
      </div>
      <select class="select-sm" id="f-status">
        <option value="">全部状态</option>
        <option>待审核</option><option>已审核</option><option>已入库</option><option>已取消</option>
      </select>
      ${canWrite('purchase') ? `<button class="btn btn-primary" id="btn-new">${icon('plus', 15)} 新建采购单</button>` : ''}
    </div>
  </div>
  <div class="grid g4 mb16" id="pur-kpi"></div>
  <div class="card">
    <div class="card-head"><h3>采购单</h3><span class="sub">审核通过后安排到货入库</span></div>
    <div id="pur-list"></div>
  </div>`;
    root.querySelector('#f-status').addEventListener('change', (e) => {
        S.status = e.target.value;
        S.page = 1;
        void (tab === 'orders' ? draw() : drawReturns());
    });
    root.querySelector('#pur-tab').addEventListener('click', (e) => {
        const b = e.target.closest('[data-tab]');
        if (!b)
            return;
        tab = b.dataset.tab;
        root.querySelectorAll('#pur-tab button').forEach((x) => x.classList.toggle('on', x === b));
        const st = root.querySelector('#f-status');
        st.innerHTML = tab === 'orders'
            ? '<option value="">全部状态</option><option>待审核</option><option>已审核</option><option>已入库</option><option>已取消</option>'
            : '<option value="">全部状态</option><option>待审核</option><option>已退货</option><option>已取消</option>';
        S.status = '';
        S.page = 1;
        const title = root.querySelector('.card-head h3');
        if (title)
            title.textContent = tab === 'orders' ? '采购单' : '退货单';
        void (tab === 'orders' ? draw() : drawReturns());
    });
    root.querySelector('#btn-new')?.addEventListener('click', () => openNew());
    /* ---------- 退货单 ---------- */
    const drawReturns = async () => {
        const res = await api.purchaseReturns({ status: S.status, page: S.page, size: S.size });
        const kbox = root.querySelector('#pur-kpi');
        if (kbox) {
            kbox.innerHTML = `
        ${kpi({ label: '退货单', value: res.kpi.total, unit: '张', sub: '累计退货', icon: 'refresh' })}
        ${kpi({ label: '待审核', value: res.kpi.pending, unit: '张', sub: '待确认出库', icon: 'clock' })}
        ${kpi({ label: '已退货', value: res.kpi.done, unit: '张', sub: '库存已扣减', icon: 'check' })}
        ${kpi({ label: '退货金额', value: kfmt(Math.round(res.kpi.amount / 100)), unit: '元', sub: '可冲抵应付', icon: 'wallet' })}`;
        }
        const box = root.querySelector('#pur-list');
        if (!box)
            return;
        box.innerHTML = table({
            rows: res.items,
            columns: [
                { key: 'id', title: '退货单', render: (r) => `<div><div class="cell-main mono-sm">${esc(r.id)}</div>
            <div class="cell-sub">${esc(ago(r.createdAt))}</div></div>` },
                { key: 'purchaseId', title: '原采购单', render: (r) => `<span class="mono-sm xs">${esc(r.purchaseId)}</span>` },
                { key: 'supplierName', title: '供应商', render: (r) => `<span class="xs">${esc(r.supplierName)}</span>` },
                { key: 'totalQty', title: '数量', align: 'right', render: (r) => `<span class="num">${r.totalQty}</span>` },
                { key: 'totalAmount', title: '退货金额', align: 'right', render: (r) => `<b class="num">${yuan(r.totalAmount)}</b>` },
                { key: 'reason', title: '原因', render: (r) => `<span class="xs muted">${esc(r.reason || '-')}</span>` },
                { key: 'status', title: '状态', render: (r) => tag(r.status, r.status === '已退货' ? 'ok' : r.status === '待审核' ? 'warn' : 'line') },
                {
                    key: 'op', title: '', align: 'right', render: (r) => canWrite('purchase') && r.status === '待审核'
                        ? `<div class="op">
                 <button class="btn btn-xs btn-primary" data-ra="${r.id}">确认退货</button>
                 <button class="btn btn-xs btn-ghost" data-rc="${r.id}">取消</button></div>`
                        : ''
                }
            ],
            rowId: (r) => r.id
        }) + pager(res.total, S.page, S.size);
        box.onclick = async (e) => {
            const t = e.target;
            const pg = t.closest('[data-page]');
            if (pg) {
                const p = Number(pg.dataset.page);
                if (!Number.isNaN(p) && p > 0) {
                    S.page = p;
                    await drawReturns();
                }
                return;
            }
            const a = t.closest('[data-ra]');
            if (a) {
                if (!confirm('确认退货出库？库存会立即扣减。'))
                    return;
                try {
                    const r = await api.approvePurchaseReturn(a.dataset.ra);
                    toast(`已退货 ${r.totalQty} 件，库存已扣减`, 'ok', 3200);
                    await drawReturns();
                }
                catch (err) {
                    toast(err.message, 'err');
                }
                return;
            }
            const c = t.closest('[data-rc]');
            if (c) {
                try {
                    await api.cancelPurchaseReturn(c.dataset.rc);
                    toast('已取消', 'ok');
                    await drawReturns();
                }
                catch (err) {
                    toast(err.message, 'err');
                }
            }
        };
    };
    /* 对某张已入库采购单发起退货 */
    const openReturn = async (purchaseId) => {
        const lines = await api.receivedLines(purchaseId);
        if (!lines.length) {
            toast('该采购单没有可退明细', 'warn');
            return;
        }
        const rowsSel = lines.map((l) => ({ ...l, ret: 0 }));
        modal({
            title: '采购退货 · ' + purchaseId, wide: true,
            body: `<div class="xs muted mb12">填写退货数量（0 表示不退）。库存不足时会拒绝出库。</div>
        <table class="tbl"><thead><tr><th>商品</th><th>规格</th><th class="right">采购数量</th><th class="right">当前库存</th><th class="right">退货数量</th></tr></thead>
        <tbody>${rowsSel.map((l, i) => `<tr>
          <td>${esc(l.skuName)}</td><td class="xs muted">${esc(l.spec)}</td>
          <td class="right num">${l.qty}</td><td class="right num">${l.stock}</td>
          <td class="right"><input class="input" style="width:90px;height:30px" type="number" min="0" max="${l.qty}" value="0" data-ret="${i}"></td>
        </tr>`).join('')}</tbody></table>
        <div class="field mt12"><label>退货原因</label>
          <select class="select" id="ret-reason"><option>质量问题</option><option>包装破损</option><option>型号发错</option><option>滞销退回</option></select></div>`,
            okText: '提交退货单',
            onOk: async (box, close) => {
                const items = [];
                box.querySelectorAll('[data-ret]').forEach((inp) => {
                    const i = Number(inp.dataset.ret);
                    const q = Number(inp.value || 0);
                    if (q > 0)
                        items.push({ skuId: rowsSel[i].skuId, qty: q });
                });
                if (!items.length) {
                    toast('请至少填写一个退货数量', 'warn');
                    return false;
                }
                const reason = (box.querySelector('#ret-reason')).value;
                try {
                    const r = await api.createPurchaseReturn({ purchaseId, reason, items });
                    toast('退货单已创建：' + r.id, 'ok', 3200);
                    close();
                    tab = 'returns';
                    root.querySelectorAll('#pur-tab button').forEach((x) => x.classList.toggle('on', x.dataset.tab === 'returns'));
                    const title = root.querySelector('.card-head h3');
                    if (title)
                        title.textContent = '退货单';
                    await drawReturns();
                }
                catch (e) {
                    toast(e.message, 'err');
                    return false;
                }
            }
        });
    };
    sups = await api.suppliers();
    opts = await api.purchaseOptions();
    await draw();
}
