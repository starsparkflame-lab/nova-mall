/* =========================================================
 * app.ts —— 外壳：登录 / 布局 / 路由 / 命令面板
 * ========================================================= */
import { api, setToken, getToken, setUser, cachedUser, ApiError } from './api.js';
import { esc, ago, debounce } from './util.js';
import { icon, toast, modal, drawer, form, readForm, validate } from './ui.js';
import { dashboardPage } from './pages/dashboard.js';
import { productsPage } from './pages/products.js';
import { inventoryPage } from './pages/inventory.js';
import { ordersPage } from './pages/orders.js';
import { fulfillmentPage } from './pages/fulfillment.js';
import { afterSalePage } from './pages/afterSale.js';
import { chatPage } from './pages/chat.js';
import { purchasePage } from './pages/purchase.js';
import { membersPage } from './pages/members.js';
import { marketingPage } from './pages/marketing.js';
import { financePage } from './pages/finance.js';
import { reportsPage } from './pages/reports.js';
import { settingsPage } from './pages/settings.js';
const ROUTES = [
    { key: 'dashboard', name: '经营看板', group: '概览', icon: 'home', page: dashboardPage },
    { key: 'products', name: '商品中心', group: '商品', icon: 'grid', page: productsPage },
    { key: 'inventory', name: '库存中心', group: '商品', icon: 'building', page: inventoryPage },
    { key: 'orders', name: '订单中心', group: '交易', icon: 'clipboard', page: ordersPage },
    { key: 'fulfillment', name: '履约发货', group: '交易', icon: 'upload', page: fulfillmentPage },
    { key: 'afterSale', name: '售后管理', group: '交易', icon: 'refresh', page: afterSalePage },
    { key: 'chat', name: '客服会话', group: '交易', icon: 'mail', page: chatPage },
    { key: 'purchase', name: '采购管理', group: '交易', icon: 'download', page: purchasePage },
    { key: 'marketing', name: '营销中心', group: '增长', icon: 'sparkle', page: marketingPage },
    { key: 'members', name: '会员运营', group: '增长', icon: 'users', page: membersPage },
    { key: 'finance', name: '财务对账', group: '增长', icon: 'wallet', page: financePage },
    { key: 'reports', name: '数据报表', group: '分析', icon: 'chart', page: reportsPage },
    { key: 'settings', name: '系统设置', group: '系统', icon: 'settings', page: settingsPage }
];
const GROUP_ORDER = ['概览', '商品', '交易', '增长', '分析', '系统'];
let currentUser = null;
let perms = { modules: [], writeScopes: [] };
let shellEl = null;
let viewEl = null;
function parseHash() {
    const raw = location.hash.replace(/^#\/?/, '');
    const [path, query] = raw.split('?');
    const parts = (path || 'dashboard').split('/');
    const params = {};
    if (parts[1])
        params.id = decodeURIComponent(parts[1]);
    if (query)
        new URLSearchParams(query).forEach((v, k) => { params[k] = v; });
    return { key: parts[0] || 'dashboard', params };
}
export function go(key, params, id) {
    let hash = '#/' + key;
    if (id)
        hash += '/' + encodeURIComponent(id);
    if (params && Object.keys(params).length) {
        const q = new URLSearchParams();
        Object.entries(params).forEach(([k, v]) => v != null && v !== '' && q.append(k, v));
        const s = q.toString();
        if (s)
            hash += '?' + s;
    }
    if (location.hash === hash)
        renderRoute();
    else
        location.hash = hash;
}
/* ---------------- 登录 ---------------- */
function renderLogin() {
    const app = document.getElementById('app');
    app.innerHTML = `
  <div class="auth">
    <div class="auth-card" id="auth-card">
      <div class="auth-stripe"></div>

      <div class="auth-head">
        <div class="auth-logo">N</div>
        <div class="auth-brand">
          <b>NovaMall 交易中台</b>
          <small>商品 · 库存 · 订单 · 履约 · 售后</small>
        </div>
      </div>

      <div class="auth-body">
        <div class="auth-title">登录</div>
        <div class="auth-sub">请使用公司分配的员工账号</div>

        <label class="auth-label" for="acc">员工账号</label>
        <div class="auth-input">
          ${icon('users', 15)}
          <input id="acc" class="auth-field" placeholder="请输入账号" autocomplete="username">
        </div>

        <label class="auth-label" for="pwd">密码</label>
        <div class="auth-input">
          ${icon('lock', 15)}
          <input id="pwd" class="auth-field" type="password" placeholder="请输入密码" autocomplete="current-password">
          <button type="button" class="auth-eye" id="pwd-eye" title="显示 / 隐藏密码">${icon('eye', 15)}</button>
        </div>

        <div class="auth-row">
          <label class="check"><input type="checkbox" id="remember" checked><span>记住我</span></label>
          <a href="javascript:void 0" id="forget">忘记密码？</a>
        </div>

        <button class="auth-submit" id="do-login">登 录</button>

        <div class="auth-links">
          <a href="javascript:void 0" id="member-register">注册会员</a>
          <span>·</span>
          <a href="javascript:void 0" id="register">申请账号</a>
        </div>
      </div>
    </div>

    <div class="auth-footer">
      <span>内部系统 · 仅限授权员工</span>
      <span>技术支持：IT 服务台 分机 8100</span>
    </div>
  </div>`;
    const acc = document.querySelector('#acc');
    const pwd = document.querySelector('#pwd');
    acc.value = 'admin';
    pwd.value = '123456';
    const doLogin = async () => {
        const btn = document.querySelector('#do-login');
        btn.disabled = true;
        btn.textContent = '登录中…';
        try {
            const r = await api.login(acc.value.trim(), pwd.value);
            setToken(r.token);
            setUser(r.user);
            currentUser = r.user;
            perms = { modules: r.user.modules || [], writeScopes: r.user.writeScopes || [] };
            await boot();
        }
        catch (e) {
            toast(e.message || '登录失败', 'err');
            btn.disabled = false;
            btn.textContent = '登录';
            /* 失败时卡片轻微抖动，给一点即时反馈 */
            const card = document.getElementById('auth-card');
            if (card) {
                card.classList.add('shake');
                window.setTimeout(() => card.classList.remove('shake'), 420);
            }
            pwd.focus();
            pwd.select();
        }
    };
    document.querySelector('#do-login').addEventListener('click', doLogin);
    pwd.addEventListener('keydown', (e) => { if (e.key === 'Enter')
        doLogin(); });
    acc.addEventListener('keydown', (e) => { if (e.key === 'Enter')
        pwd.focus(); });
    /* 密码显示 / 隐藏 */
    document.querySelector('#pwd-eye').addEventListener('click', () => {
        const btn = document.getElementById('pwd-eye');
        const show = pwd.type === 'password';
        pwd.type = show ? 'text' : 'password';
        btn.classList.toggle('on', show);
        pwd.focus();
    });
    document.querySelector('#forget').addEventListener('click', () => toast('请联系系统管理员重置密码（演示环境：任意账号 + 123456）', '', 3200));
    document.querySelector('#register').addEventListener('click', () => openRegister(acc, pwd));
    document.querySelector('#member-register').addEventListener('click', () => openMemberRegister(acc, pwd));
}
function roleName(role) {
    return { admin: '超级管理员', ops: '运营', cs: '客服', finance: '财务', viewer: '只读' }[role] || role;
}
/**
 * C 端会员自助注册（消费者，注册即送新人券）
 */
function openMemberRegister(accInput, pwdInput) {
    const fields = [
        { key: 'nickname', label: '昵称', required: true, placeholder: '怎么称呼你' },
        { key: 'phone', label: '手机号', required: true, placeholder: '11 位手机号，用于登录' },
        { key: 'password', label: '密码', type: 'password', required: true, placeholder: '至少 6 位' },
        { key: 'password2', label: '确认密码', type: 'password', required: true },
        {
            key: 'city', label: '所在城市', type: 'select',
            options: ['北京', '上海', '深圳', '杭州', '成都', '广州', '武汉', '南京', '西安', '苏州']
        }
    ];
    modal({
        title: '注册会员', wide: true,
        sub: '注册即送新人券',
        body: `<div class="xs muted mb12" style="line-height:1.8">
        注册后可在 App / 小程序登录下单。<b style="color:var(--brand-700)">新用户自动发放「新人无门槛 10 元」优惠券</b>，
        可在下单时直接抵扣。
      </div>${form(fields, { city: '北京' })}`,
        okText: '注册',
        onOk: async (box, close) => {
            const v = readForm(box);
            const err = validate(v, fields);
            if (err) {
                toast(err, 'err');
                return false;
            }
            if (v.password !== v.password2) {
                toast('两次输入的密码不一致', 'err');
                return false;
            }
            try {
                const r = await api.memberRegister({
                    nickname: v.nickname, phone: v.phone, password: v.password, city: v.city
                });
                toast(r.msg, 'ok', 4000);
                close();
                accInput.value = v.phone;
                pwdInput.value = '';
            }
            catch (e) {
                toast(e.message, 'err');
                return false;
            }
        }
    });
}
/**
 * 账号申请（B 端没有自助注册：提交后由管理员审批并分配角色）
 */
function openRegister(accInput, pwdInput) {
    const fields = [
        { key: 'name', label: '姓名', required: true, placeholder: '真实姓名' },
        { key: 'account', label: '登录账号', required: true, placeholder: '至少 3 个字符' },
        { key: 'password', label: '密码', type: 'password', required: true, placeholder: '至少 6 位' },
        { key: 'password2', label: '确认密码', type: 'password', required: true },
        { key: 'email', label: '企业邮箱' },
        {
            key: 'applyRole', label: '申请角色', type: 'select', options: [
                { value: 'viewer', label: '只读（仅看数据与报表）' },
                { value: 'cs', label: '客服（订单与售后）' },
                { value: 'ops', label: '运营（商品、库存、订单、发货、营销）' },
                { value: 'finance', label: '财务（对账与退款审核）' }
            ]
        },
        { key: 'reason', label: '申请理由', type: 'textarea', full: true, rows: 3, placeholder: '说明你负责的业务范围，方便管理员分配权限' }
    ];
    modal({
        title: '申请开通账号', wide: true,
        sub: '提交后由管理员审批',
        body: `<div class="xs muted mb12" style="line-height:1.8">
        后台账号不开放自助注册。提交申请后进入「待审批」，管理员确认身份并分配角色后才能登录。
      </div>${form(fields, { applyRole: 'viewer' })}`,
        okText: '提交申请',
        onOk: async (box, close) => {
            const v = readForm(box);
            const err = validate(v, fields);
            if (err) {
                toast(err, 'err');
                return false;
            }
            if (v.password !== v.password2) {
                toast('两次输入的密码不一致', 'err');
                return false;
            }
            try {
                const r = await api.register({
                    name: v.name, account: v.account, password: v.password,
                    email: v.email, applyRole: v.applyRole, reason: v.reason
                });
                toast(r.msg, 'ok', 3600);
                accInput.value = v.account;
                pwdInput.value = '';
                close();
            }
            catch (e) {
                toast(e.message, 'err');
                return false;
            }
        }
    });
}
/* ---------------- 布局 ---------------- */
function renderShell() {
    const app = document.getElementById('app');
    const visible = ROUTES.filter((r) => perms.modules.includes(r.key));
    const groups = GROUP_ORDER.filter((g) => visible.some((r) => r.group === g));
    app.innerHTML = `
  <div class="shell" id="shell">
    <aside class="sidebar">
      <div class="sidebar-logo">
        <span class="mark">N</span>
        <div class="name">NovaMall<small>交易中台 · TRADE</small></div>
      </div>
      <div class="side-nav">
        ${groups.map((g) => `<div class="nav-group">
          <div class="nav-group-title">${esc(g)}</div>
          ${visible.filter((r) => r.group === g).map((r) => `<div class="nav-item" data-nav="${r.key}" title="${esc(r.name)}">${icon(r.icon, 17)}<span class="lbl">${esc(r.name)}</span></div>`).join('')}
        </div>`).join('')}
      </div>
      <div class="side-foot">
        <div class="side-user" id="user-btn">
          <span class="avatar" style="--sz:30px;background:#FF5A1F">${esc((currentUser?.name || '访').slice(-2))}</span>
          <div class="meta"><b>${esc(currentUser?.name || '')}</b><span>${esc(roleName(currentUser?.role || ''))}</span></div>
        </div>
      </div>
    </aside>
    <div class="main">
      <header class="topbar">
        <button class="btn btn-icon btn-ghost" id="collapse" title="折叠菜单">${icon('menu', 17)}</button>
        <div class="crumb"><b id="crumb-title">经营看板</b><span class="sep">/</span><span id="crumb-sub">概览</span></div>
        <div class="top-search">
          ${icon('search', 15)}
          <input class="input" id="global-search" placeholder="搜索模块…">
          <kbd>Ctrl K</kbd>
        </div>
        <button class="btn btn-icon btn-ghost" id="theme-btn" title="切换主题">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', 17)}</button>
        <button class="btn btn-icon btn-ghost" id="log-btn" title="操作日志">${icon('pulse', 17)}</button>
        <button class="btn btn-icon btn-ghost" id="help-btn" title="快捷键">${icon('help', 17)}</button>
      </header>
      <div class="page" id="view"></div>
    </div>
  </div>`;
    shellEl = document.querySelector('#shell');
    viewEl = document.querySelector('#view');
    document.querySelector('#collapse').addEventListener('click', () => shellEl.classList.toggle('collapsed'));
    document.querySelector('#theme-btn').addEventListener('click', toggleTheme);
    document.querySelector('#log-btn').addEventListener('click', openLogs);
    document.querySelector('#help-btn').addEventListener('click', openShortcuts);
    document.querySelector('#user-btn').addEventListener('click', openUserMenu);
    document.querySelector('#global-search').addEventListener('focus', () => openCommand());
    document.querySelector('#global-search').addEventListener('input', debounce((e) => {
        const v = e.target.value.trim();
        if (v)
            openCommand(v);
    }, 150));
    shellEl.querySelector('.side-nav').addEventListener('click', (e) => {
        const item = e.target.closest('[data-nav]');
        if (item)
            go(item.dataset.nav);
    });
}
function updateNav() {
    if (!shellEl)
        return;
    const { key } = parseHash();
    shellEl.querySelectorAll('[data-nav]').forEach((el) => {
        el.classList.toggle('active', el.dataset.nav === key);
    });
}
/* ---------------- 路由 ---------------- */
async function renderRoute() {
    if (!viewEl)
        return;
    const { key, params } = parseHash();
    const route = ROUTES.find((r) => r.key === key) || ROUTES[0];
    const t = document.querySelector('#crumb-title');
    const s = document.querySelector('#crumb-sub');
    if (t)
        t.textContent = route.name;
    if (s)
        s.textContent = route.group;
    document.title = route.name + ' · NovaMall 交易中台';
    updateNav();
    viewEl.innerHTML = `<div style="padding:60px;text-align:center;color:var(--muted-2)">加载中…</div>`;
    /* 前端兜底：没有该模块权限直接拦截（真正的边界在服务端） */
    if (perms.modules.length && !perms.modules.includes(route.key)) {
        viewEl.innerHTML = `<div class="card" style="max-width:560px;margin:60px auto"><div class="card-body">
      <div class="empty"><div class="ico" style="background:rgba(240,68,56,.1);color:var(--danger)">${icon('lock', 24)}</div>
        <b style="font-size:15px">无权访问「${esc(route.name)}」</b>
        <div class="xs" style="margin:6px 0 14px">当前角色：${esc(roleName(perms.modules.length ? (currentUser?.role || '') : ''))}，该模块未授权</div>
        <button class="btn btn-primary btn-sm" onclick="location.hash='#/dashboard'">返回经营看板</button>
      </div></div></div>`;
        return;
    }
    try {
        await route.page(viewEl, params);
    }
    catch (e) {
        /* 便于排查：把路由渲染异常挂在全局，控制台可直接查看 */
        window.__routeErr = {
            route: route.key, msg: e?.message, status: e?.status
        };
        if (e instanceof ApiError && e.status === 401) {
            setToken('');
            setUser(null);
            renderLogin();
            return;
        }
        console.error(e);
        viewEl.innerHTML = `<div class="card"><div class="card-body">
      <div class="empty"><div class="ico">${icon('help', 22)}</div><b>页面加载失败</b>
      <div class="xs">${esc(e.message || '未知错误')}</div></div></div></div>`;
    }
}
/* ---------------- 主题 ---------------- */
function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    localStorage.setItem('nova.mall.theme', t);
    const btn = document.querySelector('#theme-btn');
    if (btn)
        btn.innerHTML = icon(t === 'dark' ? 'sun' : 'moon', 17);
}
function toggleTheme() {
    applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
}
/* ---------------- 日志抽屉 ---------------- */
async function openLogs() {
    let logs = [];
    try {
        logs = await api.logs(40);
    }
    catch (e) {
        toast(e.message, 'err');
    }
    drawer({
        head: `<b style="font-size:15px;color:var(--ink)">操作日志</b><button class="x" data-close style="margin-left:auto;width:30px;height:30px;border-radius:8px;display:grid;place-items:center;color:var(--muted)">${icon('x', 16)}</button>`,
        body: `<div class="timeline">${logs.map((l) => `<div class="tl-item">
        <div class="tl-time">${esc(ago(l.at))} · ${esc(l.who)}</div>
        <div class="tl-text" style="font-size:12.8px">${esc(l.text)}</div></div>`).join('') || '<div class="xs muted">暂无日志</div>'}</div>`
    });
}
/* ---------------- 用户菜单 ---------------- */
function openUserMenu() {
    drawer({
        head: `<b style="font-size:15px;color:var(--ink)">账号中心</b><button class="x" data-close style="margin-left:auto;width:30px;height:30px;border-radius:8px;display:grid;place-items:center;color:var(--muted)">${icon('x', 16)}</button>`,
        body: `<div class="row" style="gap:12px;align-items:center">
        <span class="avatar" style="--sz:52px;background:#FF5A1F;font-size:20px">${esc((currentUser?.name || '').slice(-2))}</span>
        <div><b style="font-size:16px;color:var(--ink)">${esc(currentUser?.name || '')}</b>
        <div class="xs muted">${esc(currentUser?.account || '')} · ${esc(roleName(currentUser?.role || ''))}</div></div>
      </div>
      <div class="divider"></div>
      <div class="dl">
        <dt>角色</dt><dd>${esc(roleName(currentUser?.role || ''))}</dd>
        <dt>邮箱</dt><dd>${esc(currentUser?.email || '-')}</dd>
        <dt>认证</dt><dd>JWT（HS256）· 12 小时有效</dd>
        <dt>服务端</dt><dd>Spring Boot 3.2.5 · Java 17</dd>
      </div>
      <div class="divider"></div>
      <div class="col" style="gap:8px">
        <button class="btn btn-ghost" data-theme-toggle>${icon('moon', 15)} 切换深色模式</button>
        ${currentUser?.role === 'admin' ? `<button class="btn btn-ghost" data-api>${icon('code', 15)} 接口文档（仅管理员）</button>` : ''}
        <button class="btn btn-danger" data-logout>${icon('logout', 15)} 退出登录</button>
      </div>`,
        onMount(wrap, close) {
            wrap.querySelector('[data-theme-toggle]')?.addEventListener('click', toggleTheme);
            wrap.querySelector('[data-api]')?.addEventListener('click', () => {
                close();
                modal({
                    title: 'REST 接口速览', wide: true, footer: `<button class="btn btn-ghost" data-close>关闭</button>`,
                    body: `<div class="xs muted mb12">仅管理员可见 · 所有接口需携带 <code class="mono-sm">Authorization: Bearer &lt;token&gt;</code></div>
            <div style="background:var(--bg);border-radius:10px;padding:14px;font-size:12px;line-height:2;font-family:ui-monospace,Menlo,monospace;white-space:pre-wrap;color:var(--ink-2)">POST   /api/auth/login                登录换取 JWT
GET    /api/refs                     元数据 + 商品 / 会员简表
GET    /api/dashboard                经营看板聚合
GET    /api/products                 商品分页
POST   /api/products                 新增商品（含 SKU）
PATCH  /api/products/{id}/status     上下架
GET    /api/skus                     库存列表（low=1 只看预警）
PATCH  /api/skus/{id}/stock          补货 / 盘点
GET    /api/stock-logs               库存流水
GET    /api/orders                   订单分页（kw, status, channel）
POST   /api/orders                   下单（幂等 clientToken）
GET    /api/orders/{id}              订单详情（明细 + 物流 + 售后 + 库存流水）
POST   /api/orders/{id}/pay          支付：待支付 → 待发货
POST   /api/orders/{id}/ship         发货：待发货 → 待收货
POST   /api/orders/{id}/receive      签收：待收货 → 已完成
POST   /api/orders/{id}/cancel       取消：释放锁定库存
POST   /api/orders/{id}/refund       申请售后
GET    /api/refunds                  售后单列表
POST   /api/refunds/{id}/handle      审核（同意回补库存 / 拒绝）
GET    /api/shipments                发货单
GET    /api/members                  会员
GET    /api/reports/overview         报表聚合
GET    /api/users                    账号
GET    /api/logs                     操作日志</div>`
                });
            });
            wrap.querySelector('[data-logout]')?.addEventListener('click', () => {
                close();
                setToken('');
                setUser(null);
                currentUser = null;
                location.hash = '';
                renderLogin();
            });
        }
    });
}
/* ---------------- 快捷键 / 命令面板 ---------------- */
function openShortcuts() {
    modal({
        title: '快捷键', narrow: true, footer: `<button class="btn btn-ghost" data-close>知道了</button>`,
        body: `<div class="dl">
      <dt>Ctrl / ⌘ + K</dt><dd>命令面板，快速跳转模块</dd>
      <dt>Ctrl / ⌘ + B</dt><dd>折叠侧边栏</dd>
      <dt>Esc</dt><dd>关闭弹窗 / 抽屉</dd>
      <dt>订单详情</dt><dd>可查看状态机流转、物流、售后与库存流水</dd>
    </div>
    <div class="divider"></div>
    <div class="xs muted">前端 TypeScript（ES Modules）· 后端 Spring Boot 3 + JPA + H2 · 鉴权 JWT</div>`
    });
}
let cmdEl = null;
function openCommand(prefill = '') {
    if (cmdEl)
        return;
    const items = ROUTES.map((r) => ({ key: r.key, label: r.name, group: r.group, icon: r.icon }));
    const wrap = document.createElement('div');
    wrap.innerHTML = `<div class="overlay" data-close></div>
    <div class="cmdk">
      <input id="cmd-input" placeholder="搜索模块…（↑↓ 选择，Enter 打开）" value="${esc(prefill)}">
      <div class="cmdk-list" id="cmd-list"></div>
    </div>`;
    document.getElementById('modal-root').appendChild(wrap);
    cmdEl = wrap;
    const input = wrap.querySelector('#cmd-input');
    const list = wrap.querySelector('#cmd-list');
    let idx = 0;
    let shown = items;
    const draw = () => {
        list.innerHTML = shown.length
            ? shown.map((it, i) => `<div class="cmdk-item ${i === idx ? 'on' : ''}" data-cmd="${it.key}">
          ${icon(it.icon, 15)}<span>${esc(it.label)}</span><span class="k">${esc(it.group)}</span></div>`).join('')
            : `<div class="cmdk-item"><span class="muted">没有匹配的模块</span></div>`;
    };
    const close = () => { wrap.remove(); cmdEl = null; };
    wrap.addEventListener('click', (e) => {
        if (e.target.closest('[data-close]'))
            close();
        const it = e.target.closest('[data-cmd]');
        if (it) {
            close();
            go(it.dataset.cmd);
        }
    });
    input.addEventListener('input', () => {
        const v = input.value.trim().toLowerCase();
        shown = items.filter((it) => it.label.toLowerCase().includes(v) || it.group.includes(v));
        idx = 0;
        draw();
    });
    input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
            idx = Math.min(shown.length - 1, idx + 1);
            draw();
            e.preventDefault();
        }
        if (e.key === 'ArrowUp') {
            idx = Math.max(0, idx - 1);
            draw();
            e.preventDefault();
        }
        if (e.key === 'Enter' && shown[idx]) {
            close();
            go(shown[idx].key);
        }
        if (e.key === 'Escape')
            close();
    });
    draw();
    setTimeout(() => input.focus(), 40);
}
/* ---------------- 启动 ---------------- */
async function boot() {
    applyTheme(localStorage.getItem('nova.mall.theme') || 'light');
    await api.refs(true);
    renderShell();
    if (!location.hash)
        location.hash = '#/dashboard';
    else
        renderRoute();
    window.addEventListener('hashchange', renderRoute);
}
async function main() {
    applyTheme(localStorage.getItem('nova.mall.theme') || 'light');
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (currentUser)
                openCommand();
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
            e.preventDefault();
            shellEl && shellEl.classList.toggle('collapsed');
        }
        if (e.key === 'Escape' && cmdEl) {
            cmdEl.remove();
            cmdEl = null;
        }
    });
    const token = getToken();
    const user = cachedUser();
    if (token && user) {
        try {
            const me = await api.me();
            currentUser = { ...user, ...me };
            perms = { modules: me.modules || [], writeScopes: me.writeScopes || [] };
            await boot();
            return;
        }
        catch {
            setToken('');
            setUser(null);
        }
    }
    renderLogin();
}
export const App = {
    go,
    user: () => currentUser,
    route: () => parseHash(),
    /** 是否有模块访问权限 */
    can: (module) => perms.modules.length === 0 || perms.modules.includes(module),
    /** 是否有某个写操作权限 */
    canWrite: (scope) => perms.writeScopes.includes(scope),
    perms: () => perms
};
window.NovaApp = App;
main().catch((e) => {
    console.error(e);
    const app = document.getElementById('app');
    if (app)
        app.innerHTML = `<div style="padding:60px;text-align:center;font-family:sans-serif">
    <h2 style="color:#0F172A">启动失败</h2><p style="color:#64748B">${esc(e.message)}</p></div>`;
});
