/* 商品中心 */
import { api } from '../api.js';
import { esc, fmtDate, hl, kfmt, exportCsv, canWrite } from '../util.js';
import { icon, kpi, table, pager, tag, toast, modal, drawer, form, readForm, validate, sectionTitle } from '../ui.js';
const yuan = (fen) => '¥' + kfmt(Math.round((fen || 0) / 100));
const statusTone = (s) => (s === '在售' ? 'ok' : 'line');
export async function productsPage(root) {
    const refs = await api.refs();
    const S = { kw: '', category: '', status: '', page: 1, size: 10, sort: 'updated', dir: 'desc' };
    const myCats = ((window.NovaApp?.user?.() || {}).categories || '');
    const all = (await api.products.list({ size: 999 })).items;
    const onSale = all.filter((p) => p.status === '在售').length;
    const draw = async () => {
        const res = await api.products.list({ kw: S.kw, category: S.category, status: S.status, page: S.page, size: S.size, sort: S.sort, dir: S.dir });
        const box = root.querySelector('#prd-list');
        if (!box)
            return;
        box.innerHTML = table({
            rows: res.items, sort: { key: S.sort, dir: S.dir },
            columns: [
                {
                    key: 'name', title: '商品', sortable: true, render: (p) => `<div class="row" style="gap:9px">
            <span style="width:34px;height:34px;border-radius:8px;background:var(--brand-soft);display:grid;place-items:center;color:var(--brand-700);flex:0 0 34px">${icon('grid', 16)}</span>
            <div style="min-width:0"><div class="cell-main">${hl(p.name, S.kw)}</div><div class="cell-sub">${esc(p.id)} · ${esc(p.brand)}</div></div></div>`
                },
                { key: 'category', title: '类目', render: (p) => tag(p.category, 'line') },
                { key: 'priceMin', title: '价格', sortable: true, render: (p) => `<span class="num b" style="color:var(--brand-700)">${p.priceMin === p.priceMax ? yuan(p.priceMin) : yuan(p.priceMin) + ' - ' + yuan(p.priceMax)}</span>` },
                { key: 'sales', title: '销量', sortable: true, render: (p) => `<span class="num">${p.sales}</span>` },
                { key: 'rating', title: '评分', render: (p) => `<span class="num" style="color:var(--warn)">★ ${p.rating}</span>` },
                { key: 'status', title: '状态', render: (p) => tag(p.status, statusTone(p.status)) },
                { key: 'updated', title: '更新', render: (p) => `<span class="xs muted nowrap">${esc(fmtDate(p.updated))}</span>` },
                {
                    key: 'op', title: '', align: 'right', render: (p) => `<div class="op">
            <button class="btn btn-xs btn-ghost" data-act="view" data-id="${p.id}">详情</button>
            ${canWrite('products') ? `<button class="btn btn-xs btn-ghost" data-act="toggle" data-id="${p.id}">${p.status === '在售' ? '下架' : '上架'}</button>` : ''}</div>`
                }
            ],
            rowId: (p) => p.id
        }) + pager(res.total, S.page, S.size);
    };
    const productForm = (p) => {
        const isEdit = !!p;
        const fields = [
            { key: 'name', label: '商品名称', required: true, placeholder: '如：iPhone 15 Pro 256G' },
            { key: 'brand', label: '品牌', required: true, placeholder: '如：Apple' },
            { key: 'category', label: '类目', type: 'select', required: true, options: refs.meta.categories },
            { key: 'status', label: '状态', type: 'select', options: ['在售', '已下架'] },
            { key: 'priceMin', label: '最低价（分）', type: 'number', min: 1, required: true, hint: '例：799900 = ¥7,999' },
            { key: 'priceMax', label: '最高价（分）', type: 'number', min: 1, required: true },
            { key: 'tags', label: '标签（逗号分隔）', full: true, placeholder: '包邮, 7天无理由' },
            { key: 'description', label: '商品描述', type: 'textarea', full: true, rows: 5 }
        ];
        modal({
            title: isEdit ? '编辑商品' : '新增商品', wide: true,
            body: form(fields, (p || { status: '在售', category: '手机数码', priceMin: 9900, priceMax: 9900 }))
                + (!isEdit ? `<div class="divider"></div>${sectionTitle('默认 SKU')}
          ${form([
                    { key: 'skuSpec', label: '规格', placeholder: '颜色:曜石黑;容量:256G' },
                    { key: 'skuPrice', label: '售价（分）', type: 'number', min: 1 },
                    { key: 'skuStock', label: '初始库存', type: 'number', min: 0 }
                ], { skuSpec: '默认规格', skuPrice: 9900, skuStock: 100 })}` : ''),
            okText: isEdit ? '保存' : '创建',
            onOk: async (box, close) => {
                const v = readForm(box);
                const err = validate(v, fields);
                if (err) {
                    toast(err, 'err');
                    return false;
                }
                const payload = {
                    name: v.name, brand: v.brand, category: v.category, status: v.status,
                    priceMin: Number(v.priceMin), priceMax: Number(v.priceMax), tags: v.tags, description: v.description
                };
                if (!isEdit) {
                    payload.skus = [{ spec: v.skuSpec || '默认规格', price: Number(v.skuPrice || v.priceMin), stock: Number(v.skuStock || 0) }];
                }
                try {
                    if (isEdit)
                        await api.products.update(p.id, payload);
                    else
                        await api.products.create(payload);
                    toast(isEdit ? '已保存' : '商品已创建', 'ok');
                    close();
                    api.refs(true).then(() => productsPage(root));
                }
                catch (e) {
                    toast(e.message, 'err');
                    return false;
                }
            }
        });
    };
    const productDetail = async (id) => {
        const d = await api.products.detail(id);
        const p = d.product;
        const lowStock = d.skus.filter((s) => s.stock <= 20).length;
        drawer({
            title: '商品详情',
            head: `<div class="row" style="gap:9px"><b style="font-size:15px;color:var(--ink)">${esc(p.name)}</b>${tag(p.status, statusTone(p.status))}</div>
        <button class="x" data-close style="margin-left:auto;width:30px;height:30px;border-radius:8px;display:grid;place-items:center;color:var(--muted)">${icon('x', 16)}</button>`,
            body: `<div class="grid g3" style="gap:10px">
          <div class="card" style="box-shadow:none"><div class="card-body" style="padding:11px"><div class="xs muted">SKU 数</div><b class="num" style="font-size:18px">${d.skus.length}</b></div></div>
          <div class="card" style="box-shadow:none"><div class="card-body" style="padding:11px"><div class="xs muted">总库存</div><b class="num" style="font-size:18px">${d.totalStock}</b></div></div>
          <div class="card" style="box-shadow:none"><div class="card-body" style="padding:11px"><div class="xs muted">预警 SKU</div><b class="num" style="font-size:18px;color:${lowStock ? 'var(--danger)' : 'var(--ink)'}">${lowStock}</b></div></div>
        </div>
        <div class="divider"></div>
        ${sectionTitle('SKU 列表')}
        ${table({
                rows: d.skus, clickable: false,
                columns: [
                    { key: 'code', title: '编码', render: (s) => `<span class="mono-sm" style="font-size:11.5px">${esc(s.code)}</span>` },
                    { key: 'spec', title: '规格', render: (s) => `<span class="xs">${esc(s.spec)}</span>` },
                    { key: 'price', title: '售价', render: (s) => `<b class="num">${yuan(s.price)}</b>` },
                    { key: 'cost', title: '成本', render: (s) => `<span class="xs muted num">${yuan(s.cost)}</span>` },
                    { key: 'stock', title: '可用', render: (s) => `<b class="num" style="color:${s.stock <= 20 ? 'var(--danger)' : 'var(--ink)'}">${s.stock}</b>` },
                    { key: 'locked', title: '锁定', render: (s) => `<span class="xs muted num">${s.locked}</span>` }
                ]
            })}
        <div class="divider"></div>
        ${sectionTitle('商品描述')}
        <div style="background:var(--bg);border-radius:10px;padding:14px;font-size:12.5px;line-height:1.95;white-space:pre-wrap;color:var(--ink-2)">${esc(p.description || '暂无描述')}</div>`,
            footer: `<button class="btn btn-ghost" data-act="stock">去库存中心</button><button class="btn btn-primary" data-act="edit">编辑商品</button>`,
            onMount(wrap, close) {
                wrap.addEventListener('click', (e) => {
                    const b = e.target.closest('[data-act]');
                    if (!b)
                        return;
                    if (b.dataset.act === 'edit') {
                        close();
                        productForm(p);
                    }
                    if (b.dataset.act === 'stock') {
                        close();
                        window.NovaApp.go('inventory');
                    }
                });
            }
        });
    };
    root.innerHTML = `
  <div class="page-head">
    <div><h1>商品中心</h1><p>${all.length} 个商品 · ${onSale} 个在售 · 覆盖 ${refs.meta.categories.length} 个类目</p></div>
    <div class="actions">
      <button class="btn btn-ghost" data-act="export">${icon('download', 15)} 导出</button>
      ${canWrite('products') ? `<button class="btn btn-primary" data-act="new">${icon('plus', 15)} 新增商品</button>` : ''}
    </div>
  </div>
  ${myCats ? `<div class="card mb16" style="box-shadow:none;border-color:transparent;background:var(--brand-soft)"><div class="card-body" style="padding:10px 14px;display:flex;align-items:center;gap:8px">${icon('lock', 14)}<span style="font-size:12.5px;color:var(--brand-700);font-weight:600">数据范围：仅显示我负责的类目（${esc(myCats)}），共 ${all.length} 个商品</span></div></div>` : ''}
  <div class="grid g4 mb16">
    ${kpi({ label: '商品总数', value: all.length, unit: '个', sub: '在售 ' + onSale, icon: 'grid' })}
    ${kpi({ label: '类目数', value: refs.meta.categories.length, unit: '个', sub: refs.meta.categories.slice(0, 2).join(' / '), icon: 'grid' })}
    ${kpi({ label: '品牌数', value: refs.meta.brands.length, unit: '个', sub: '覆盖主流品牌', icon: 'star' })}
    ${kpi({ label: '累计销量', value: kfmt(all.reduce((s, p) => s + p.sales, 0)), sub: '件（含历史）', icon: 'trend', trend: 6.2 })}
  </div>
  <div class="card">
    <div class="toolbar">
      <div class="search-box">${icon('search', 15)}<input class="input" id="kw" placeholder="搜索商品 / 品牌 / 类目" value="${esc(S.kw)}"></div>
      <select class="select-sm" id="f-cat"><option value="">全部类目</option>${refs.meta.categories.map((c) => `<option>${esc(c)}</option>`).join('')}</select>
      <select class="select-sm" id="f-status"><option value="">全部状态</option>${['在售', '已下架'].map((s) => `<option>${s}</option>`).join('')}</select>
      <span class="grow"></span>
      <span class="xs muted">共 ${all.length} 个商品</span>
    </div>
    <div id="prd-list"></div>
  </div>`;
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
                productForm();
                return;
            }
            if (a === 'export') {
                exportCsv('商品列表_' + fmtDate(Date.now()) + '.csv', all.map((p) => ({
                    商品编号: p.id, 名称: p.name, 品牌: p.brand, 类目: p.category,
                    最低价: (p.priceMin / 100).toFixed(2), 最高价: (p.priceMax / 100).toFixed(2),
                    销量: p.sales, 评分: p.rating, 状态: p.status
                })));
                toast('已导出 CSV', 'ok');
                return;
            }
            if (a === 'view') {
                await productDetail(act.dataset.id);
                return;
            }
            if (a === 'toggle') {
                const p = all.find((x) => x.id === act.dataset.id);
                const next = p && p.status === '在售' ? '已下架' : '在售';
                await api.products.setStatus(act.dataset.id, next);
                toast('已' + (next === '在售' ? '上架' : '下架'), 'ok');
                productsPage(root);
                return;
            }
        }
        const tr = t.closest('tr[data-row]');
        if (tr && !t.closest('button'))
            await productDetail(tr.dataset.row);
    });
    let timer;
    root.addEventListener('input', (e) => {
        const el = e.target;
        if (el.id !== 'kw')
            return;
        window.clearTimeout(timer);
        timer = window.setTimeout(async () => { S.kw = el.value.trim(); S.page = 1; await draw(); }, 220);
    });
    root.addEventListener('change', async (e) => {
        const el = e.target;
        if (el.id === 'f-cat') {
            S.category = el.value;
            S.page = 1;
            await draw();
        }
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
