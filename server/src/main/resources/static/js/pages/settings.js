/* 系统设置 */
import { api } from '../api.js';
import { esc, ago, fmtDT, canWrite } from '../util.js';
import { icon, table, tag, toast, modal, form, readForm } from '../ui.js';
const roleName = (r) => ({ admin: '超级管理员', ops: '运营', cs: '客服', finance: '财务', viewer: '只读' }[r] || r);
export async function settingsPage(root) {
    const refs = await api.refs();
    const users = await api.users();
    const matrix = await api.permissionMatrix();
    const logs = await api.logs(20);
    const modules = refs.meta.modules;
    root.innerHTML = `
  <div class="page-head">
    <div><h1>系统设置</h1><p>账号权限、业务字典与操作审计</p></div>
    <div class="actions">
      ${canWrite('settings') ? `<button class="btn btn-primary" data-act="new">${icon('plus', 15)} 新增账号</button>` : ''}
    </div>
  </div>

  <div class="grid g4 mb16">
    ${[
        { l: '账号数', v: users.length, s: '含 1 个停用' },
        { l: '角色数', v: refs.meta.roles.length, s: 'RBAC 角色' },
        { l: '业务模块', v: modules.length, s: '按权限控制可见' },
        { l: '服务端', v: 'v1.0.0', s: 'Spring Boot 3.2.5' }
    ].map((k) => `<div class="kpi"><div class="k-top"><span class="k-ico">${icon('settings', 15)}</span>${k.l}</div>
      <div class="k-val num" style="font-size:${String(k.v).length > 4 ? '20px' : '29px'}">${esc(k.v)}</div>
      <div class="k-sub">${esc(k.s)}</div></div>`).join('')}
  </div>

  <div class="card mb16">
    <div class="card-head"><h3>账号管理</h3><span class="sub">登录账号与角色</span></div>
    <div class="card-body tight">
      ${table({
        rows: users, clickable: false,
        columns: [
            { key: 'name', title: '姓名', render: (u) => `<div><div class="cell-main">${esc(u.name)}</div><div class="cell-sub">${esc(u.account)}</div></div>` },
            { key: 'role', title: '角色', render: (u) => tag(roleName(u.role), u.role === 'admin' ? 'brand' : u.role === 'viewer' ? 'line' : 'info') },
            { key: 'email', title: '邮箱', render: (u) => `<span class="xs muted">${esc(u.email)}</span>` },
            { key: 'applyReason', title: '申请理由', render: (u) => u.status === '待审批' ? `<span class="xs" style="color:var(--warn)">${esc(u.applyReason || '未填写')}</span>` : '<span class="xs muted">—</span>' },
            { key: 'status', title: '状态', render: (u) => tag(u.status, u.status === '正常' ? 'ok' : u.status === '待审批' ? 'warn' : 'danger') },
            { key: 'last', title: '最近登录', render: (u) => `<span class="xs muted">${esc(ago(u.last))}</span>` },
            {
                key: 'op', title: '', align: 'right', render: (u) => u.status === '待审批'
                    ? `<div class="op">
                   <button class="btn btn-xs btn-ghost" data-act="reject-apply" data-id="${u.id}">拒绝</button>
                   <button class="btn btn-xs btn-primary" data-act="approve" data-id="${u.id}">批准</button></div>`
                    : `<div class="op">
                   <button class="btn btn-xs btn-ghost" data-act="role" data-id="${u.id}">改角色</button>
                   <button class="btn btn-xs btn-ghost" data-act="toggle" data-id="${u.id}">${u.status === '正常' ? '停用' : '启用'}</button></div>`
            }
        ]
    })}
    </div>
  </div>

  <div class="card mb16">
    <div class="card-head"><h3>权限矩阵</h3><span class="sub">角色 × 模块</span></div>
    <div class="card-body" style="overflow-x:auto">
      <table class="matrix">
        <thead><tr><th>模块</th>${Object.keys(matrix).map((rid) => `<th>${esc(matrix[rid].name)}</th>`).join('')}</tr></thead>
        <tbody>
          ${modules.map((m) => `<tr><td>${esc(m.name)}</td>${Object.keys(matrix).map((rid) => {
        const has = matrix[rid].modules.includes(m.key);
        return `<td>${has
            ? `<span style="color:var(--ok);font-weight:700">✓</span>`
            : `<span style="color:var(--muted-2)">—</span>`}</td>`;
    }).join('')}</tr>`).join('')}
        </tbody>
      </table>
    </div>
  </div>

  <div class="grid mb16" style="grid-template-columns:1fr 1fr;gap:16px">
    <div class="card">
      <div class="card-head"><h3>业务字典</h3></div>
      <div class="card-body">
        ${[
        { k: '商品类目', v: refs.meta.categories.join('、') },
        { k: '订单状态', v: refs.meta.orderStatuses.join(' → ') },
        { k: '售后类型', v: refs.meta.refundTypes.join('、') },
        { k: '来源渠道', v: refs.meta.channels.join('、') },
        { k: '快递公司', v: refs.meta.expresses.join('、') },
        { k: '支付方式', v: refs.meta.payTypes.join('、') }
    ].map((x) => `<div style="padding:9px 0;border-bottom:1px solid var(--line-2)">
          <div class="xs muted" style="margin-bottom:3px">${esc(x.k)}</div>
          <div style="font-size:12.5px;color:var(--ink-2)">${esc(x.v)}</div></div>`).join('')}
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h3>操作审计</h3><span class="sub">最近 20 条</span></div>
      <div class="card-body" style="max-height:420px;overflow-y:auto">
        <div class="timeline">${logs.map((l) => `<div class="tl-item">
          <div class="tl-time">${esc(fmtDT(l.at))} · ${esc(l.who)}</div>
          <div class="tl-text" style="font-size:12.5px">${esc(l.text)}</div></div>`).join('')}</div>
      </div>
    </div>
  </div>

  <div class="card">
    <div class="card-head"><h3>技术信息</h3></div>
    <div class="card-body">
      <div class="dl">
        <dt>后端</dt><dd>Java 17 · Spring Boot 3.2.5 · Spring Data JPA · H2</dd>
        <dt>前端</dt><dd>TypeScript 5.4（ES Modules，无框架）· 自研 SVG 图表</dd>
        <dt>鉴权</dt><dd>JWT（HS256）· 12 小时有效 · 拦截器统一校验</dd>
        <dt>核心设计</dt><dd>原子扣库存防超卖 · clientToken 幂等下单 · 订单状态机 · 库存流水可追溯 · 退款逆向回补</dd>
        <dt>数据规模</dt><dd>61 个商品 · 114 个 SKU · 300 名会员 · 600 笔订单 · 50 张售后单</dd>
      </div>
    </div>
  </div>`;
    const userForm = () => {
        modal({
            title: '新增账号', narrow: true,
            body: form([
                { key: 'name', label: '姓名', required: true },
                { key: 'account', label: '登录账号', required: true },
                { key: 'password', label: '初始密码', placeholder: '默认 123456' },
                { key: 'role', label: '角色', type: 'select', options: refs.meta.roles.map((r) => ({ value: r.id, label: r.name })) },
                { key: 'email', label: '邮箱' }
            ], { role: 'ops', password: '123456' }),
            okText: '创建',
            onOk: async (box, close) => {
                const v = readForm(box);
                if (!v.name || !v.account) {
                    toast('请填写姓名与账号', 'err');
                    return false;
                }
                try {
                    await api.createUser(v);
                    toast('账号已创建', 'ok');
                    close();
                    settingsPage(root);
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
        const act = t.closest('[data-act]');
        if (!act)
            return;
        const id = act.dataset.id;
        if (act.dataset.act === 'new') {
            userForm();
            return;
        }
        if (act.dataset.act === 'approve') {
            const u = users.find((x) => x.id === id);
            if (!u)
                return;
            modal({
                title: '批准账号 · ' + u.name, narrow: true,
                body: `<div class="xs muted mb12">${esc(u.account)} · 申请角色：${esc(roleName(u.role))}${u.applyReason ? '<br/>申请理由：' + esc(u.applyReason) : ''}</div>
          ${form([{ key: 'role', label: '分配角色', type: 'select', options: refs.meta.roles.map((r) => ({ value: r.id, label: r.name + '（' + r.desc + '）' })) }], { role: u.role })}
          <div class="hint mt8">批准后该账号可立即登录，权限按所选角色生效。</div>`,
                okText: '批准并开通',
                onOk: async (box, close) => {
                    const v = readForm(box);
                    try {
                        await api.updateUser(id, { status: '正常', role: v.role });
                        toast('已批准，账号可登录', 'ok');
                        close();
                        settingsPage(root);
                    }
                    catch (err) {
                        toast(err.message, 'err');
                        return false;
                    }
                }
            });
            return;
        }
        if (act.dataset.act === 'reject-apply') {
            try {
                await api.updateUser(id, { status: '已拒绝' });
                toast('已拒绝该申请', 'ok');
                settingsPage(root);
            }
            catch (err) {
                toast(err.message, 'err');
            }
            return;
        }
        if (act.dataset.act === 'role') {
            const u = users.find((x) => x.id === id);
            if (!u)
                return;
            modal({
                title: '修改角色 · ' + u.name, narrow: true,
                body: form([{ key: 'role', label: '角色', type: 'select', options: refs.meta.roles.map((r) => ({ value: r.id, label: r.name + '（' + r.desc + '）' })) }], { role: u.role }),
                onOk: async (box, close) => {
                    const v = readForm(box);
                    try {
                        await api.updateUser(id, { role: v.role });
                        toast('角色已更新', 'ok');
                        close();
                        settingsPage(root);
                    }
                    catch (err) {
                        toast(err.message, 'err');
                        return false;
                    }
                }
            });
            return;
        }
        if (act.dataset.act === 'toggle') {
            const u = users.find((x) => x.id === id);
            if (!u)
                return;
            try {
                await api.updateUser(id, { status: u.status === '正常' ? '停用' : '正常' });
                toast('状态已更新', 'ok');
                settingsPage(root);
            }
            catch (err) {
                toast(err.message, 'err');
            }
        }
    });
}
