/* 营销中心 · 优惠券 */
import { api } from '../api.js';
import { esc, fmtDate, kfmt, exportCsv, canWrite } from '../util.js';
import { icon, kpi, table, pager, tag, toast, modal, form, readForm, progress, sectionTitle } from '../ui.js';
import * as Chart from '../charts.js';
const yuan = (fen) => '¥' + ((fen || 0) / 100).toFixed(2);
const kuan = (fen) => '¥' + kfmt(Math.round((fen || 0) / 100));
function couponValue(c) {
    if (c.type === '折扣')
        return (c.discount || 100) / 10 + ' 折';
    return yuan(c.amount || 0);
}
function thresholdText(c) {
    if (!c.threshold)
        return '无门槛';
    return '满 ' + yuan(c.threshold);
}
export async function marketingPage(root) {
    const refs = await api.refs();
    const data = await api.coupons.list();
    const S = { page: 1, size: 10, status: '' };
    const drawRecords = async () => {
        const res = await api.coupons.userCoupons({ status: S.status, page: S.page, size: S.size });
        const box = root.querySelector('#uc-list');
        if (!box)
            return;
        box.innerHTML = table({
            rows: res.items, clickable: false,
            columns: [
                { key: 'couponName', title: '优惠券', render: (u) => `<div><div class="cell-main">${esc(u.couponName)}</div><div class="cell-sub">${esc(u.couponId)} · ${esc(u.id)}</div></div>` },
                { key: 'memberName', title: '会员', render: (u) => `<div><div style="font-size:12.5px">${esc(u.memberName)}</div><div class="cell-sub">${esc(u.memberId)}</div></div>` },
                { key: 'status', title: '状态', render: (u) => tag(u.status, u.status === '未使用' ? 'warn' : u.status === '已使用' ? 'ok' : 'line') },
                { key: 'gotAt', title: '领取时间', render: (u) => `<span class="xs muted">${esc(fmtDate(u.gotAt))}</span>` },
                { key: 'usedAt', title: '使用时间', render: (u) => `<span class="xs muted">${u.usedAt ? esc(fmtDate(u.usedAt)) : '—'}</span>` },
                { key: 'discountAmount', title: '抵扣', render: (u) => u.discountAmount ? `<b class="num" style="color:var(--ok)">-${yuan(u.discountAmount)}</b>` : '<span class="xs muted">—</span>' },
                { key: 'orderId', title: '关联订单', render: (u) => u.orderId ? `<span class="mono-sm xs">${esc(u.orderId)}</span>` : '<span class="xs muted">—</span>' }
            ]
        }) + pager(res.total, S.page, S.size);
    };
    const k = data.kpi;
    root.innerHTML = `
  <div class="page-head">
    <div><h1>营销中心</h1><p>优惠券规则、发行与核销跟踪</p></div>
    <div class="actions">
      <button class="btn btn-ghost" data-act="export">${icon('download', 15)} 导出</button>
      ${canWrite('marketing') ? `<button class="btn btn-primary" data-act="new">${icon('plus', 15)} 新建优惠券</button>` : ''}
    </div>
  </div>

  <div class="grid g4 mb16">
    ${kpi({ label: '券模板', value: k.templates, unit: '个', sub: '进行中 ' + k.running, icon: 'file' })}
    ${kpi({ label: '已发放', value: kfmt(k.issued), unit: '张', sub: '人均领取 2.1 张', icon: 'users' })}
    ${kpi({ label: '已核销', value: kfmt(k.used), unit: '张', sub: '核销率 ' + k.useRate + '%', icon: 'check', trend: 6.4 })}
    ${kpi({ label: '核销率', value: k.useRate, unit: '%', sub: '行业均值 32%', icon: 'trend', trend: 3.1 })}
  </div>

  <div class="grid mb16" style="grid-template-columns:1.5fr 1fr;gap:16px">
    <div class="card">
      <div class="card-head"><h3>券模板</h3><span class="sub">规则与库存</span></div>
      <div class="card-body tight">
        ${table({
        rows: data.items, clickable: false,
        columns: [
            {
                key: 'name', title: '优惠券', render: (c) => `<div><div class="cell-main">${esc(c.name)}</div>
                <div class="cell-sub">${esc(c.remark || '')}</div></div>`
            },
            { key: 'value', title: '面额', render: (c) => `<b class="num" style="color:var(--brand-700);font-size:14px">${couponValue(c)}</b>` },
            { key: 'threshold', title: '门槛', render: (c) => `<span class="xs">${thresholdText(c)}</span>` },
            { key: 'scope', title: '范围', render: (c) => tag(c.scope === '类目' ? (c.category || '类目') : '全场', c.scope === '类目' ? 'violet' : 'line') },
            {
                key: 'stock', title: '领取 / 核销', render: (c) => `<div style="min-width:120px">
                <div class="between xs" style="margin-bottom:4px"><span class="muted">${c.issued}/${c.total}</span>
                <span class="muted">核销 ${c.used}</span></div>${progress(Math.round((c.issued / (c.total || 1)) * 100))}</div>`
            },
            { key: 'endAt', title: '有效期至', render: (c) => `<span class="xs muted">${esc(fmtDate(c.endAt))}</span>` },
            { key: 'status', title: '状态', render: (c) => tag(c.status, c.status === '进行中' ? 'ok' : 'line') },
            {
                key: 'op', title: '', align: 'right', render: (c) => `<div class="op">
                ${canWrite('marketing') ? `<button class="btn btn-xs btn-soft" data-act="issue" data-id="${c.id}">发券</button>
                <button class="btn btn-xs btn-ghost" data-act="toggle" data-id="${c.id}">${c.status === '进行中' ? '停用' : '启用'}</button>` : ''}</div>`
            }
        ]
    })}
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h3>核销漏斗</h3></div>
      <div class="card-body">
        ${Chart.funnel({
        data: [
            { label: '已发放', value: k.issued },
            { label: '已核销', value: k.used }
        ]
    })}
        <div class="divider"></div>
        ${sectionTitle('叠加规则')}
        <div class="xs muted" style="line-height:1.9">
          · 一次最多使用 <b style="color:var(--ink)">2 张</b>券<br/>
          · 「满减 / 无门槛」互斥，只能选一张<br/>
          · 「折扣券」可与满减券叠加，受封顶限制<br/>
          · 门槛按券的适用范围计算（全场看商品总额，类目券只看该类目）<br/>
          · 取消订单后券自动退回
        </div>
      </div>
    </div>
  </div>

  <div class="card">
    <div class="toolbar">
      <h3 style="font-size:14.5px;color:var(--ink);font-weight:650">领券记录</h3>
      <select class="select-sm" id="f-status"><option value="">全部状态</option>${['未使用', '已使用', '已过期'].map((s) => `<option>${s}</option>`).join('')}</select>
      <span class="grow"></span>
      <span class="xs muted">共 ${Object.values(data.kpi).length ? '' : ''}${data.items.length} 个券模板</span>
    </div>
    <div id="uc-list"></div>
  </div>`;
    await drawRecords();
    const issueForm = (c) => {
        modal({
            title: '发放优惠券 · ' + c.name, narrow: true,
            body: `${form([
                { key: 'mode', label: '发放方式', type: 'select', options: [{ value: 'random', label: '随机发放给在库会员' }, { value: 'member', label: '指定会员 ID' }] },
                { key: 'count', label: '随机发放数量', type: 'number', min: 1, max: 200, value: 20 },
                { key: 'memberIds', label: '指定会员 ID（逗号分隔）', placeholder: 'M30001,M30002' }
            ], { mode: 'random', count: 20 })}
      <div class="hint mt8">发行量 ${c.issued}/${c.total}，每人限领 ${c.perLimit} 张。</div>`,
            okText: '发放',
            onOk: async (box, close) => {
                const v = readForm(box);
                try {
                    const body = v.mode === 'member' && v.memberIds
                        ? { memberIds: String(v.memberIds).split(/[,，\s]+/).filter(Boolean) }
                        : { count: Number(v.count || 20) };
                    const r = await api.coupons.issue(c.id, body);
                    toast('已发放 ' + r.issued + ' 张', 'ok');
                    close();
                    marketingPage(root);
                }
                catch (e) {
                    toast(e.message, 'err');
                    return false;
                }
            }
        });
    };
    const newForm = () => {
        modal({
            title: '新建优惠券', wide: true,
            body: form([
                { key: 'name', label: '券名称', required: true, placeholder: '如：满 299 减 30' },
                { key: 'type', label: '类型', type: 'select', options: ['满减', '折扣', '无门槛'] },
                { key: 'threshold', label: '门槛（分）', type: 'number', min: 0, hint: '0 表示无门槛' },
                { key: 'amount', label: '满减金额（分）', type: 'number', min: 0 },
                { key: 'discount', label: '折扣（88 = 8.8 折）', type: 'number', min: 1, max: 99 },
                { key: 'maxDiscount', label: '折扣封顶（分）', type: 'number', min: 0 },
                { key: 'scope', label: '适用范围', type: 'select', options: ['全场', '类目'] },
                { key: 'category', label: '类目名（scope=类目时填）', type: 'select', options: refs.meta.categories },
                { key: 'total', label: '发行总量', type: 'number', min: 1 },
                { key: 'perLimit', label: '每人限领', type: 'number', min: 1 }
            ], { type: '满减', threshold: 19900, amount: 2000, total: 1000, perLimit: 1, scope: '全场' }),
            okText: '创建',
            onOk: async (box, close) => {
                const v = readForm(box);
                if (!v.name) {
                    toast('请填写券名称', 'err');
                    return false;
                }
                try {
                    await api.coupons.create({
                        name: v.name, type: v.type, threshold: Number(v.threshold || 0),
                        amount: v.amount ? Number(v.amount) : null,
                        discount: v.discount ? Number(v.discount) : null,
                        maxDiscount: v.maxDiscount ? Number(v.maxDiscount) : null,
                        scope: v.scope, category: v.scope === '类目' ? v.category : null,
                        total: Number(v.total || 1000), perLimit: Number(v.perLimit || 1)
                    });
                    toast('优惠券已创建', 'ok');
                    close();
                    marketingPage(root);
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
            await drawRecords();
            return;
        }
        const act = t.closest('[data-act]');
        if (!act)
            return;
        const id = act.dataset.id;
        if (act.dataset.act === 'new') {
            newForm();
            return;
        }
        if (act.dataset.act === 'export') {
            exportCsv('优惠券_' + fmtDate(Date.now()) + '.csv', data.items.map((c) => ({
                编号: c.id, 名称: c.name, 类型: c.type, 门槛: c.threshold, 面额: c.amount,
                折扣: c.discount, 范围: c.scope, 发行: c.total, 已领: c.issued, 已核销: c.used, 状态: c.status
            })));
            toast('已导出', 'ok');
            return;
        }
        if (act.dataset.act === 'issue') {
            const c = data.items.find((x) => x.id === id);
            if (c)
                issueForm(c);
            return;
        }
        if (act.dataset.act === 'toggle') {
            const c = data.items.find((x) => x.id === id);
            if (!c)
                return;
            try {
                await api.coupons.setStatus(id, c.status === '进行中' ? '已停用' : '进行中');
                toast('状态已更新', 'ok');
                marketingPage(root);
            }
            catch (err) {
                toast(err.message, 'err');
            }
        }
    });
    root.addEventListener('change', async (e) => {
        const el = e.target;
        if (el.id === 'f-status') {
            S.status = el.value;
            S.page = 1;
            await drawRecords();
        }
        if (el.dataset.size) {
            S.size = Number(el.value);
            S.page = 1;
            await drawRecords();
        }
    });
}
