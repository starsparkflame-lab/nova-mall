/* 库存中心 */
import { api } from '../api.js';
import { esc, kfmt, ago, fmtDate, exportCsv, canWrite } from '../util.js';
import { icon, kpi, table, pager, tag, toast, modal, form, readForm, progress } from '../ui.js';
import * as Chart from '../charts.js';
const yuan = (fen) => '¥' + kfmt(Math.round((fen || 0) / 100));
export async function inventoryPage(root) {
    const refs = await api.refs();
    const whs = await api.warehouses();
    const pmap = new Map(refs.products.map((p) => [p.id, p]));
    const S = { kw: '', low: 0, page: 1, size: 10 };
    const draw = async () => {
        const res = await api.skus.list({ kw: S.kw, low: S.low, page: S.page, size: S.size });
        const box = root.querySelector('#sku-list');
        if (!box)
            return;
        box.innerHTML = table({
            rows: res.items,
            columns: [
                {
                    key: 'id', title: '商品 / SKU', render: (s) => {
                        const p = pmap.get(s.productId);
                        return `<div><div class="cell-main">${esc(p ? p.name : '-')}</div>
              <div class="cell-sub">${esc(s.code)} · ${esc(s.spec)}</div></div>`;
                    }
                },
                { key: 'price', title: '售价', render: (s) => `<span class="num b">${yuan(s.price)}</span>` },
                { key: 'cost', title: '成本', render: (s) => `<span class="num xs muted">${yuan(s.cost)}</span>` },
                {
                    key: 'stock', title: '可用库存', render: (s) => `<div class="row" style="gap:7px;min-width:110px">
            <div style="flex:1">${progress(Math.min(100, (s.stock / 200) * 100), s.stock <= 20 ? 'var(--danger)' : undefined)}</div>
            <b class="num" style="color:${s.stock <= 20 ? 'var(--danger)' : 'var(--ink)'}">${s.stock}</b></div>`
                },
                { key: 'locked', title: '锁定', render: (s) => `<span class="num xs" style="color:var(--warn)">${s.locked}</span>` },
                { key: 'state', title: '状态', render: (s) => s.stock <= 20 ? tag('需补货', 'danger') : s.stock <= 50 ? tag('偏低', 'warn') : tag('充足', 'ok') },
                {
                    key: 'op', title: '', align: 'right', render: (s) => `<div class="op">
            ${canWrite('inventory') ? `<button class="btn btn-xs btn-soft" data-act="in" data-id="${s.id}">补货</button>` : ''}
            <button class="btn btn-xs btn-ghost" data-act="log" data-id="${s.id}">流水</button></div>`
                }
            ],
            rowId: (s) => s.id
        }) + pager(res.total, S.page, S.size);
        const sum = root.querySelector('#sku-summary');
        if (sum)
            sum.innerHTML = `共 <b class="num" style="color:var(--ink)">${res.summary.totalStock}</b> 件可用 · ${res.summary.totalLocked} 件锁定 · <b style="color:var(--danger)">${res.summary.lowStock}</b> 个 SKU 需补货`;
    };
    const logs = await api.stockLogs(undefined, 20);
    root.innerHTML = `
  <div class="page-head">
    <div><h1>库存中心</h1><p>多仓库存与流水追溯，可定位每一次库存变动</p></div>
    <div class="actions">
      <button class="btn btn-ghost" data-act="export">${icon('download', 15)} 导出库存</button>
      <button class="btn btn-primary" data-act="low">${icon('filter', 15)} 只看预警</button>
    </div>
  </div>
  <div class="grid g4 mb16" id="sku-kpi">
    ${kpi({ label: 'SKU 总数', value: refs.products.length ? '—' : 0, sub: '在售商品规格', icon: 'grid' })}
    ${kpi({ label: '可用库存', value: '—', sub: '件', icon: 'building' })}
    ${kpi({ label: '锁定库存', value: '—', sub: '已下单未出库', icon: 'lock' })}
    ${kpi({ label: '仓库数', value: whs.length, unit: '个', sub: whs.map((w) => w.city).slice(0, 3).join(' / '), icon: 'building' })}
  </div>

  <div class="grid mb16" style="grid-template-columns:1.5fr 1fr;gap:16px">
    <div class="card">
      <div class="card-head"><h3>仓库容量</h3><span class="sub">占用率</span></div>
      <div class="card-body">
        ${whs.map((w) => `<div class="between" style="padding:8px 0">
          <div><div style="font-size:12.8px;font-weight:600;color:var(--ink)">${esc(w.name)}</div>
            <div class="xs muted">${esc(w.manager)} · 容量 ${kfmt(w.capacity)}</div></div>
          <div class="row" style="gap:9px;width:180px"><div style="flex:1">${progress(Math.round((w.used / w.capacity) * 100))}</div>
            <span class="xs num muted">${Math.round((w.used / w.capacity) * 100)}%</span></div>
        </div>`).join('')}
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h3>库存分布</h3><span class="sub">按仓库占用</span></div>
      <div class="card-body center">${Chart.donut({
        size: 160, thick: 20, centerVal: whs.length, centerLabel: '仓库',
        data: whs.map((w, i) => ({ label: w.name, value: w.used, color: ['#FF5A1F', '#2E90FA', '#7A5AF8', '#12B76A', '#F79009', '#EE46BC'][i % 6] }))
    })}</div>
    </div>
  </div>

  <div class="card mb16">
    <div class="toolbar">
      <div class="search-box">${icon('search', 15)}<input class="input" id="kw" placeholder="搜索商品名 / SKU 编码" value="${esc(S.kw)}"></div>
      <button class="chip ${S.low ? 'on' : ''}" data-act="toggle-low">只看预警</button>
      <span class="grow"></span>
      <span class="xs muted" id="sku-summary"></span>
    </div>
    <div id="sku-list"></div>
  </div>

  <div class="card">
    <div class="card-head"><h3>库存流水</h3><span class="sub">最近 20 条变动</span></div>
    <div class="card-body tight">
      ${table({
        rows: logs, clickable: false,
        columns: [
            { key: 'at', title: '时间', render: (l) => `<span class="xs muted nowrap">${esc(ago(l.at))}</span>` },
            { key: 'skuName', title: '商品', render: (l) => `<span style="font-size:12.5px">${esc(l.skuName)}</span>` },
            { key: 'type', title: '类型', render: (l) => tag(l.type, l.type === '锁定' ? 'warn' : l.type === '出库扣减' ? 'info' : l.type === '退款回补' ? 'ok' : l.type === '释放' ? 'violet' : 'line') },
            { key: 'qty', title: '数量', render: (l) => `<span class="num">${l.qty}</span>` },
            { key: 'change', title: '库存变化', render: (l) => `<span class="num xs muted">${l.before} → ${l.after}</span>` },
            { key: 'orderNo', title: '关联订单', render: (l) => l.orderNo ? `<span class="mono-sm xs">${esc(l.orderNo)}</span>` : '<span class="xs muted">—</span>' },
            { key: 'operator', title: '操作人', render: (l) => `<span class="xs">${esc(l.operator || '系统')}</span>` },
            { key: 'remark', title: '备注', render: (l) => `<span class="xs muted">${esc(l.remark)}</span>` }
        ]
    })}
    </div>
  </div>`;
    await draw();
    /* 填 KPI */
    const stat = await api.skus.list({ size: 1 });
    const kpiBox = root.querySelector('#sku-kpi');
    if (kpiBox) {
        kpiBox.innerHTML = `
      ${kpi({ label: 'SKU 总数', value: stat.total, unit: '个', sub: '全部规格', icon: 'grid' })}
      ${kpi({ label: '可用库存', value: kfmt(stat.summary.totalStock), unit: '件', sub: '可售数量', icon: 'building' })}
      ${kpi({ label: '锁定库存', value: kfmt(stat.summary.totalLocked), unit: '件', sub: '已下单未出库', icon: 'lock' })}
      ${kpi({ label: '需补货 SKU', value: stat.summary.lowStock, unit: '个', sub: '低于 20 件', icon: 'help', trend: -3.2 })}`;
    }
    const adjustForm = (sku) => {
        const p = pmap.get(sku.productId);
        modal({
            title: '库存调整 · ' + (p ? p.name : sku.code), narrow: true,
            body: `<div class="xs muted mb12">${esc(sku.spec)} · 当前可用 <b style="color:var(--ink)">${sku.stock}</b> 件</div>
        ${form([
                { key: 'action', label: '操作', type: 'select', options: [{ value: 'in', label: '补货入库' }, { value: 'out', label: '盘点扣减' }] },
                { key: 'qty', label: '数量', type: 'number', min: 1, required: true }
            ], { action: 'in', qty: 50 })}`,
            okText: '确认',
            onOk: async (box, close) => {
                const v = readForm(box);
                if (!v.qty || Number(v.qty) <= 0) {
                    toast('请输入数量', 'err');
                    return false;
                }
                try {
                    await api.skus.adjust(sku.id, v.action, Number(v.qty));
                    toast('库存已更新', 'ok');
                    close();
                    inventoryPage(root);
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
            await draw();
            return;
        }
        const act = t.closest('[data-act]');
        if (act) {
            const a = act.dataset.act;
            if (a === 'low') {
                S.low = 1;
                S.page = 1;
                root.querySelector('[data-act="toggle-low"]')?.classList.add('on');
                await draw();
                return;
            }
            if (a === 'toggle-low') {
                S.low = S.low ? 0 : 1;
                act.classList.toggle('on', !!S.low);
                S.page = 1;
                await draw();
                return;
            }
            if (a === 'export') {
                const allSku = (await api.skus.list({ size: 999 })).items;
                exportCsv('库存_' + fmtDate(Date.now()) + '.csv', allSku.map((s) => {
                    const p = pmap.get(s.productId);
                    return { 商品: p ? p.name : '', SKU编码: s.code, 规格: s.spec, 售价分: s.price, 成本分: s.cost, 可用: s.stock, 锁定: s.locked };
                }));
                toast('已导出', 'ok');
                return;
            }
            if (a === 'in') {
                const sku = (await api.skus.list({ size: 999 })).items.find((x) => x.id === act.dataset.id);
                if (sku)
                    adjustForm(sku);
                return;
            }
            if (a === 'log') {
                const list = await api.stockLogs(act.dataset.id, 20);
                modal({
                    title: '库存流水', wide: true, footer: `<button class="btn btn-ghost" data-close>关闭</button>`,
                    body: list.length ? table({
                        rows: list, clickable: false,
                        columns: [
                            { key: 'at', title: '时间', render: (l) => `<span class="xs muted">${esc(ago(l.at))}</span>` },
                            { key: 'type', title: '类型', render: (l) => tag(l.type, 'line') },
                            { key: 'qty', title: '数量', render: (l) => `<span class="num">${l.qty}</span>` },
                            { key: 'change', title: '变化', render: (l) => `<span class="num xs">${l.before} → ${l.after}</span>` },
                            { key: 'orderNo', title: '订单', render: (l) => `<span class="mono-sm xs">${esc(l.orderNo || '—')}</span>` },
                            { key: 'remark', title: '备注', render: (l) => `<span class="xs muted">${esc(l.remark)}</span>` }
                        ]
                    }) : `<div class="empty"><b>暂无流水</b></div>`
                });
                return;
            }
        }
    });
    let timer = 0;
    root.addEventListener('input', (e) => {
        const el = e.target;
        if (el.id !== 'kw')
            return;
        window.clearTimeout(timer);
        timer = window.setTimeout(async () => { S.kw = el.value.trim(); S.page = 1; await draw(); }, 220);
    });
}
