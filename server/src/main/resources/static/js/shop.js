/* =========================================================
 * shop.ts —— C 端商城（会员自助：看券 · 下单 · 查单 · 售后）
 * 独立入口，不复用后台框架
 * ========================================================= */
import { esc, kfmt, fmtDate, fmtDT, fileToCompressedDataUrl } from './util.js';
import { icon, toast, modal, form, readForm, confirmDialog } from './ui.js';
const TOKEN_KEY = 'nova.shop.token';
const MEMBER_KEY = 'nova.shop.member';
let token = localStorage.getItem(TOKEN_KEY) || '';
let member = JSON.parse(localStorage.getItem(MEMBER_KEY) || 'null');
let tab = 'home';
let chatUnread = 0;
let products = [];
let categories = [];
let activeCat = '';
let keyword = '';
const yuan = (fen) => '¥' + ((fen || 0) / 100).toFixed(2);
const app = () => document.getElementById('shop');
async function call(path, init = {}) {
    const headers = { ...(init.headers || {}) };
    if (token)
        headers['Authorization'] = 'Bearer ' + token;
    if (init.body)
        headers['Content-Type'] = 'application/json;charset=UTF-8';
    const res = await fetch(path, { ...init, headers });
    const text = await res.text();
    let data = null;
    if (text) {
        try {
            data = JSON.parse(text);
        }
        catch {
            data = text;
        }
    }
    if (!res.ok) {
        if (res.status === 401 && !path.includes('/login')) {
            logout();
        }
        throw new Error((data && data.error) || `请求失败（${res.status}）`);
    }
    return data;
}
/* ---------------- 登录 / 注册 ---------------- */
function renderAuth() {
    app().innerHTML = `
  <div class="shop-auth">
    <div class="shop-logo">
      <span class="mark">N</span>
      <div><b>NovaMall 商城</b><span>注册即送新人券</span></div>
    </div>
    <div class="shop-auth-tabs">
      <button data-auth="login" class="on">登录</button>
      <button data-auth="register">注册</button>
    </div>
    <div id="auth-form"></div>
  </div>`;
    drawAuthForm('login');
    app().addEventListener('click', (e) => {
        const b = e.target.closest('[data-auth]');
        if (b) {
            document.querySelectorAll('[data-auth]').forEach((x) => x.classList.toggle('on', x === b));
            drawAuthForm(b.dataset.auth);
        }
    });
}
function drawAuthForm(kind) {
    const box = document.getElementById('auth-form');
    if (kind === 'login') {
        box.innerHTML = `
      <div class="field"><label>手机号</label><input class="input" id="s-phone" placeholder="11 位手机号" autocomplete="username"></div>
      <div class="field"><label>密码</label><input class="input" id="s-pwd" type="password" placeholder="至少 6 位" autocomplete="current-password"></div>
      <button class="btn btn-primary btn-block" id="s-login">登 录</button>`;
        document.getElementById('s-login').addEventListener('click', doLogin);
        document.getElementById('s-pwd').addEventListener('keydown', (e) => {
            if (e.key === 'Enter')
                doLogin();
        });
    }
    else {
        box.innerHTML = `
      <div class="field"><label>昵称</label><input class="input" id="s-name" placeholder="怎么称呼你"></div>
      <div class="field"><label>手机号</label><input class="input" id="s-phone" placeholder="11 位手机号"></div>
      <div class="field"><label>密码</label><input class="input" id="s-pwd" type="password" placeholder="至少 6 位"></div>
      <button class="btn btn-primary btn-block" id="s-register">注册并领券</button>`;
        document.getElementById('s-register').addEventListener('click', doRegister);
    }
}
async function doLogin() {
    const phone = document.getElementById('s-phone').value.trim();
    const password = document.getElementById('s-pwd').value;
    try {
        const r = await call('/api/shop/login', {
            method: 'POST', body: JSON.stringify({ phone, password })
        });
        token = r.token;
        member = r.member;
        localStorage.setItem(TOKEN_KEY, token);
        localStorage.setItem(MEMBER_KEY, JSON.stringify(member));
        toast('欢迎回来，' + member.nickname, 'ok');
        await boot();
    }
    catch (e) {
        toast(e.message, 'err');
    }
}
async function doRegister() {
    const name = document.getElementById('s-name').value.trim();
    const phone = document.getElementById('s-phone').value.trim();
    const password = document.getElementById('s-pwd').value;
    try {
        const r = await call('/api/auth/member-register', {
            method: 'POST', body: JSON.stringify({ nickname: name, phone, password, city: '北京' })
        });
        toast(r.msg, 'ok', 4000);
        const lg = await call('/api/shop/login', {
            method: 'POST', body: JSON.stringify({ phone, password })
        });
        token = lg.token;
        member = lg.member;
        localStorage.setItem(TOKEN_KEY, token);
        localStorage.setItem(MEMBER_KEY, JSON.stringify(member));
        await boot();
    }
    catch (e) {
        toast(e.message, 'err');
    }
}
function logout() {
    token = '';
    member = null;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(MEMBER_KEY);
    renderAuth();
}
/* ---------------- 主框架 ---------------- */
function renderShell() {
    app().innerHTML = `
  <header class="shop-head">
    <div class="shop-brand"><span class="mark">N</span>NovaMall</div>
    <div class="shop-user">${esc(member?.nickname || '')}<span>${esc(member?.level || '')}</span></div>
  </header>
  <main id="shop-view" class="shop-view"></main>
  <nav class="shop-tabs">
    <button data-tab="home" class="${tab === 'home' ? 'on' : ''}">${icon('grid', 18)}<span>商城</span></button>
    <button data-tab="chat" class="${tab === 'chat' ? 'on' : ''}">${icon('mail', 18)}<span>消息</span>${chatUnread > 0 ? `<i class="tab-dot">${chatUnread}</i>` : ''}</button>
    <button data-tab="orders" class="${tab === 'orders' ? 'on' : ''}">${icon('clipboard', 18)}<span>订单</span></button>
    <button data-tab="mine" class="${tab === 'mine' ? 'on' : ''}">${icon('users', 18)}<span>我的</span></button>
  </nav>`;
    app().querySelector('.shop-tabs').addEventListener('click', (e) => {
        const b = e.target.closest('[data-tab]');
        if (!b)
            return;
        stopChatPolling();
        tab = b.dataset.tab;
        renderShell();
        renderTab();
    });
}
function renderTab() {
    if (tab === 'home')
        renderHome();
    if (tab === 'chat')
        renderChat();
    if (tab === 'orders')
        renderOrders();
    if (tab === 'mine')
        renderMine();
}
/* ---------------- 消息（拼多多式聊天） ---------------- */
let chatConvId = '';
let chatLastId = 0;
let chatTimer = 0;
function stopChatPolling() {
    if (chatTimer) {
        window.clearInterval(chatTimer);
        chatTimer = 0;
    }
}
function cardBody(m) {
    if (!m.payload)
        return '';
    let p = null;
    try {
        p = JSON.parse(m.payload);
    }
    catch {
        return '';
    }
    if (m.msgType === 'order') {
        return `<div class="chat-card">
      <div class="chat-card-head">${icon('clipboard', 13)}<span>订单 ${esc(p.orderId || '')}</span>
        <em class="tag ${p.status === '已完成' ? 'ok' : 'info'}" style="font-size:10px">${esc(p.status || '')}</em></div>
      <div class="chat-card-row">
        <div class="chat-card-thumb">${esc(String(p.title || '单').slice(0, 1))}</div>
        <div class="chat-card-info">
          <b>${esc(p.title || '商品')}</b>
          <span>${esc(p.spec || '')} × ${p.qty || 1}</span>
        </div>
        <div class="chat-card-price">${yuan(p.payAmount || 0)}</div>
      </div>
    </div>`;
    }
    if (m.msgType === 'product') {
        return `<div class="chat-card chat-card-link" data-product-id="${esc(p.productId || '')}" title="点击查看商品详情">
      <div class="chat-card-head">${icon('grid', 13)}<span>商品推荐 · 点击查看</span></div>
      <div class="chat-card-row">
        <div class="chat-card-thumb">${esc(String(p.name || '商').slice(0, 1))}</div>
        <div class="chat-card-info">
          <b>${esc(p.name || '')}</b>
          <span>${esc(p.spec || '')}</span>
        </div>
        <div class="chat-card-price">${yuan(p.price || 0)}</div>
      </div>
    </div>`;
    }
    return '';
}
function bubble(m) {
    const mine = m.senderType === 'member';
    const time = m.at ? new Date(m.at).toTimeString().slice(0, 5) : '';
    const isCard = m.msgType === 'order' || m.msgType === 'product';
    const isImage = m.msgType === 'image' && !!m.imageData;
    const inner = isImage
        ? `<img class="chat-img" src="${m.imageData}" alt="图片" />`
        : isCard ? cardBody(m) : `<div class="chat-bubble">${esc(m.content)}</div>`;
    const readTag = mine
        ? `<em class="chat-read ${m.readFlag ? 'on' : ''}">${m.readFlag ? '已读' : '未读'}</em>`
        : '';
    return `<div class="chat-row ${mine ? 'me' : ''}">
    <div class="chat-avatar">${esc(mine ? (member?.nickname || '我').slice(-2) : '客服')}</div>
    <div class="chat-body">${inner}
      <div class="chat-time">${esc(m.senderName)} · ${esc(time)} ${readTag}</div>
    </div>
  </div>`;
}
function scrollChat() {
    const list = document.getElementById('chat-list');
    if (list)
        list.scrollTop = list.scrollHeight;
}
/* 图片灯箱：点击放大，点任意处关闭 */
function openImageViewer(src) {
    const mask = document.createElement('div');
    mask.className = 'img-viewer';
    mask.innerHTML = `<img src="${src}" alt="图片" /><span class="img-viewer-tip">点击任意处关闭</span>`;
    mask.addEventListener('click', () => mask.remove());
    document.body.appendChild(mask);
}
/* 商品详情弹窗（从聊天卡片点进来） */
async function openProductDetail(productId) {
    let list = [];
    try {
        list = await call('/api/shop/products');
    }
    catch (e) {
        toast(e.message, 'err');
        return;
    }
    const p = list.find((x) => x.id === productId);
    if (!p) {
        toast('该商品已下架或不存在', 'warn');
        return;
    }
    modal({
        title: '商品详情', wide: true,
        body: `<div class="pd-head">
        <div class="pd-thumb">${esc(p.name.slice(0, 2))}</div>
        <div class="pd-info">
          <b>${esc(p.name)}</b>
          <div class="pd-meta">${esc(p.brand)} · ${esc(p.category)}</div>
          <div class="pd-price">${yuan(p.priceMin)}<span>起</span></div>
          <div class="pd-sub">已售 ${kfmt(p.sales)} · 评分 ${p.rating}</div>
        </div>
      </div>
      <div class="pd-specs">
        ${p.skus.map((s) => `<div class="pd-spec"><span>${esc(s.spec)}</span>
          <b>${yuan(s.price)}</b><em>库存 ${s.stock}</em></div>`).join('')}
      </div>`,
        okText: '立即购买',
        onOk: (_box, close) => { close(); openBuy(p); return true; }
    });
}
function renderChat() {
    void doRenderChat();
}
async function doRenderChat() {
    const view = document.getElementById('shop-view');
    view.innerHTML = `<div class="shop-loading">加载会话…</div>`;
    try {
        const data = await call('/api/shop/chat');
        chatConvId = data.conversation.id;
        chatLastId = data.messages.length ? data.messages[data.messages.length - 1].id : 0;
        chatUnread = 0;
        view.innerHTML = `
      <div class="chat-wrap">
        <div class="chat-head">NovaMall 客服<span>在线 · 通常几分钟内回复</span></div>
        <div class="chat-list" id="chat-list">${data.messages.map(bubble).join('')}</div>
        <div class="chat-quick">
          <button data-quick="订单查不到">订单查不到</button>
          <button data-quick="什么时候发货">什么时候发货</button>
          <button data-quick="怎么申请退款">怎么申请退款</button>
          <button data-quick="能便宜点吗">能便宜点吗</button>
        </div>
        <div class="chat-input">
          <button class="chat-plus" id="chat-plus">+</button>
          <button class="chat-plus" id="chat-img">${icon('image', 17)}</button>
          <input type="file" id="chat-file" accept="image/*" style="display:none" />
          <input id="chat-text" placeholder="想咨询什么？" maxlength="500">
          <button class="btn btn-primary btn-sm" id="chat-send">发送</button>
        </div>
      </div>`;
        scrollChat();
        /* 点图片放大、点商品卡片看详情 */
        document.getElementById('chat-list').addEventListener('click', (e) => {
            const t = e.target;
            if (t.classList.contains('chat-img')) {
                openImageViewer(t.src);
                return;
            }
            const card = t.closest('[data-product-id]');
            if (card)
                openProductDetail(card.dataset.productId);
        });
        const input = document.getElementById('chat-text');
        const send = async () => {
            const text = input.value.trim();
            if (!text)
                return;
            input.value = '';
            try {
                const r = await call('/api/shop/chat/send', {
                    method: 'POST', body: JSON.stringify({ content: text })
                });
                chatLastId = r.message.id;
                const list = document.getElementById('chat-list');
                list.insertAdjacentHTML('beforeend', bubble(r.message));
                scrollChat();
            }
            catch (e) {
                toast(e.message, 'err');
            }
        };
        document.getElementById('chat-send').addEventListener('click', send);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter')
                send();
        });
        /* 快捷问题：点一下直接发出去 */
        view.querySelector('.chat-quick').addEventListener('click', async (e) => {
            const b = e.target.closest('[data-quick]');
            if (!b)
                return;
            try {
                const r = await call('/api/shop/chat/send', {
                    method: 'POST', body: JSON.stringify({ content: b.dataset.quick })
                });
                chatLastId = r.message.id;
                document.getElementById('chat-list').insertAdjacentHTML('beforeend', bubble(r.message));
                scrollChat();
            }
            catch (err) {
                toast(err.message, 'err');
            }
        });
        /* 图片：选择后压缩再发送 */
        const fileInput = document.getElementById('chat-file');
        document.getElementById('chat-img').addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', async () => {
            const file = fileInput.files && fileInput.files[0];
            if (!file)
                return;
            try {
                const dataUrl = await fileToCompressedDataUrl(file);
                const r = await call('/api/shop/chat/send', {
                    method: 'POST',
                    body: JSON.stringify({ msgType: 'image', imageData: dataUrl, content: '' })
                });
                chatLastId = r.message.id;
                document.getElementById('chat-list').insertAdjacentHTML('beforeend', bubble(r.message));
                scrollChat();
            }
            catch (err) {
                toast(err.message, 'err');
            }
            finally {
                fileInput.value = '';
            }
        });
        /* + 号：发送订单卡片 / 商品卡片 */
        document.getElementById('chat-plus').addEventListener('click', async () => {
            const [orders, prods] = await Promise.all([
                call('/api/shop/orders'),
                call('/api/shop/products')
            ]);
            const recent = orders.slice(0, 5);
            modal({
                title: '发送卡片', wide: true,
                sub: '把订单或商品发给客服，沟通更快',
                body: `
          <div class="chat-pick-title">我的订单</div>
          <div class="chat-pick-list">
            ${recent.length ? recent.map((o) => `
              <div class="chat-pick-item" data-order="${o.id}">
                <div class="chat-card-thumb">${esc(String(o.items[0]?.title || '单').slice(0, 1))}</div>
                <div class="chat-card-info"><b>${esc(o.items[0]?.title || '订单')}</b>
                  <span>${esc(o.id)} · ${esc(o.status)}</span></div>
                <div class="chat-card-price">${yuan(o.payAmount)}</div>
              </div>`).join('') : '<div class="xs muted" style="padding:12px">还没有订单</div>'}
          </div>
          <div class="chat-pick-title" style="margin-top:16px">商品</div>
          <div class="chat-pick-list">
            ${prods.slice(0, 5).map((p) => `
              <div class="chat-pick-item" data-prod="${p.id}">
                <div class="chat-card-thumb">${esc(p.name.slice(0, 1))}</div>
                <div class="chat-card-info"><b>${esc(p.name)}</b><span>${esc(p.brand)} · ${yuan(p.priceMin)} 起</span></div>
              </div>`).join('')}
          </div>`,
                okText: '关闭',
                onOk: (_box, close) => { close(); return true; },
                onMount(box, close) {
                    box.addEventListener('click', async (e) => {
                        const o = e.target.closest('[data-order]');
                        const p = e.target.closest('[data-prod]');
                        try {
                            if (o) {
                                const target = orders.find((x) => x.id === o.dataset.order);
                                const payload = JSON.stringify({
                                    orderId: target.id, status: target.status, payAmount: target.payAmount,
                                    title: target.items[0]?.title || '订单', spec: target.items[0]?.spec || '', qty: target.items[0]?.qty || 1
                                });
                                const r = await call('/api/shop/chat/send', {
                                    method: 'POST',
                                    body: JSON.stringify({ content: '[订单] ' + target.id, msgType: 'order', orderId: target.id, payload })
                                });
                                chatLastId = r.message.id;
                                document.getElementById('chat-list').insertAdjacentHTML('beforeend', bubble(r.message));
                                scrollChat();
                                close();
                            }
                            else if (p) {
                                const prod = prods.find((x) => x.id === p.dataset.prod);
                                const payload = JSON.stringify({
                                    productId: prod.id, name: prod.name, spec: prod.skus[0]?.spec || '',
                                    price: prod.skus[0]?.price || prod.priceMin
                                });
                                const r = await call('/api/shop/chat/send', {
                                    method: 'POST',
                                    body: JSON.stringify({ content: '[商品] ' + prod.name, msgType: 'product', payload })
                                });
                                chatLastId = r.message.id;
                                document.getElementById('chat-list').insertAdjacentHTML('beforeend', bubble(r.message));
                                scrollChat();
                                close();
                            }
                        }
                        catch (err) {
                            toast(err.message, 'err');
                        }
                    });
                }
            });
        });
        stopChatPolling();
        chatTimer = window.setInterval(async () => {
            if (tab !== 'chat') {
                stopChatPolling();
                return;
            }
            try {
                const list = await call('/api/shop/chat/messages?after=' + chatLastId);
                if (!list.length)
                    return;
                chatLastId = list[list.length - 1].id;
                const box = document.getElementById('chat-list');
                if (!box)
                    return;
                box.insertAdjacentHTML('beforeend', list.map(bubble).join(''));
                scrollChat();
            }
            catch {
                stopChatPolling();
            }
        }, 3000);
    }
    catch (e) {
        view.innerHTML = `<div class="shop-empty">${esc(e.message)}</div>`;
    }
}
/* ---------------- 商城 ---------------- */
async function renderHome() {
    const view = document.getElementById('shop-view');
    view.innerHTML = `<div class="shop-loading">加载商品…</div>`;
    try {
        if (!categories.length)
            categories = await call('/api/shop/categories');
        products = await call('/api/shop/products');
    }
    catch (e) {
        view.innerHTML = `<div class="shop-empty">${esc(e.message)}</div>`;
        return;
    }
    let list = products;
    if (activeCat)
        list = list.filter((p) => p.category === activeCat);
    if (keyword)
        list = list.filter((p) => (p.name + p.brand).toLowerCase().includes(keyword.toLowerCase()));
    view.innerHTML = `
    <div class="shop-search">
      ${icon('search', 15)}<input id="shop-kw" placeholder="搜索商品或品牌" value="${esc(keyword)}">
    </div>
    <div class="shop-cats">
      <button class="shop-cat ${activeCat === '' ? 'on' : ''}" data-cat="">全部</button>
      ${categories.map((c) => `<button class="shop-cat ${activeCat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
    </div>
    <div class="shop-grid">
      ${list.map((p) => `
        <div class="shop-card ${p.soldOut ? 'sold-out' : ''}" data-pid="${p.id}">
          <div class="shop-thumb" style="background:${thumbColor(p.name)}">${esc(p.name.slice(0, 2))}
            ${p.soldOut ? '<em class="sold-tag">已售罄</em>' : ''}</div>
          <div class="shop-card-body">
            <div class="shop-name">${esc(p.name)}</div>
            <div class="shop-meta">${esc(p.brand)} · 已售 ${kfmt(p.sales)}</div>
            <div class="shop-price">${yuan(p.priceMin)}<span>起</span></div>
          </div>
        </div>`).join('') || `<div class="shop-empty">没有匹配的商品</div>`}
    </div>`;
    view.querySelector('.shop-cats').addEventListener('click', (e) => {
        const b = e.target.closest('[data-cat]');
        if (!b)
            return;
        activeCat = b.dataset.cat;
        renderHome();
    });
    const kw = document.getElementById('shop-kw');
    kw.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            keyword = kw.value.trim();
            renderHome();
        }
    });
    view.querySelector('.shop-grid').addEventListener('click', (e) => {
        const c = e.target.closest('[data-pid]');
        if (!c)
            return;
        const p = products.find((x) => x.id === c.dataset.pid);
        if (!p)
            return;
        if (p.soldOut) {
            toast('该商品已售罄，补货后可购买', 'warn');
            return;
        }
        openBuy(p);
    });
}
function thumbColor(name) {
    let h = 0;
    for (let i = 0; i < name.length; i++)
        h = (h * 31 + name.charCodeAt(i)) >>> 0;
    const c = ['#FFE9DF', '#E7F0FF', '#EFE9FF', '#E6F7EF', '#FFF4E0', '#FFE8F1'][h % 6];
    return c;
}
/* ---------------- 下单 ---------------- */
async function openBuy(p) {
    const coupons = await call('/api/shop/coupons');
    const usable = coupons.filter((c) => c.status === '未使用' && !c.expired);
    const addrList = await call('/api/shop/addresses');
    const me = await call('/api/shop/me');
    if (!addrList.length) {
        toast('请先添加收货地址', 'warn');
        openAddressForm(() => openBuy(p));
        return;
    }
    let selectedAddr = (addrList.find((a) => a.isDefault) || addrList[0]).id;
    const skuOptions = p.skus
        .map((s) => `<option value="${s.id}">${esc(s.spec)} · ${yuan(s.price)} · 库存 ${s.stock}</option>`)
        .join('');
    const addrCards = () => addrList.map((a) => `
    <div class="addr-item ${a.id === selectedAddr ? 'on' : ''}" data-addr="${a.id}">
      <div class="addr-radio"></div>
      <div class="addr-body">
        <div class="addr-line"><b>${esc(a.receiver)}</b><span>${esc(a.phone)}</span>${a.isDefault ? '<em>默认</em>' : ''}</div>
        <div class="addr-detail">${esc(a.city)} ${esc(a.detail)}</div>
      </div>
    </div>`).join('');
    const perkLine = me.perks
        ? `<div class="shop-perk-line">${esc(me.growth?.level || '')}会员 · ${esc(me.perks.discountText)}${me.perks.freeShipping ? ' · 免运费' : ''} · 积分 ${me.perks.pointsBalance}</div>`
        : '';
    modal({
        title: p.name, wide: true,
        body: `${perkLine}
      <div class="form-grid">
        <div class="field"><label class="req">规格</label><select class="select" id="buy-sku">${skuOptions}</select></div>
        <div class="field"><label class="req">数量</label><input class="input" id="buy-qty" type="number" min="1" value="1"></div>
        <div class="field"><label>优惠券</label><select class="select" id="buy-coupon">
          <option value="">${usable.length ? '不使用优惠券' : '暂无可用券'}</option>
          ${usable.map((c) => `<option value="${c.userCouponId}">${esc(c.name)}</option>`).join('')}
        </select></div>
        <div class="field"><label>积分抵扣</label><input class="input" id="buy-points" type="number" min="0"
          value="${Math.min(me.perks?.pointsBalance || 0, 1000)}" placeholder="1 积分抵 1 分钱">
          <div class="hint">可用 ${me.perks?.pointsBalance || 0} 积分，最多抵订单金额一半</div></div>
      </div>
      <div class="section-title" style="margin-top:16px">收货地址（共 ${addrList.length} 个）</div>
      <div class="addr-list" id="addr-list">${addrCards()}</div>
      <button class="btn btn-ghost btn-sm mt8" id="addr-add" type="button">+ 新增收货地址</button>
      <div class="hint mt8">提交后会立即锁定库存；未支付订单 30 分钟后自动关闭。</div>`,
        okText: '提交订单',
        onMount(box, close) {
            const list = box.querySelector('#addr-list');
            list.addEventListener('click', (e) => {
                const item = e.target.closest('[data-addr]');
                if (!item)
                    return;
                selectedAddr = item.dataset.addr;
                list.innerHTML = addrCards();
            });
            box.querySelector('#addr-add').addEventListener('click', () => {
                close();
                openAddressForm(() => openBuy(p));
            });
        },
        onOk: async (box, close) => {
            const skuId = box.querySelector('#buy-sku').value;
            const qty = Number(box.querySelector('#buy-qty').value || 1);
            const coupon = box.querySelector('#buy-coupon').value;
            const points = Number(box.querySelector('#buy-points').value || 0);
            if (!skuId) {
                toast('请选择规格', 'err');
                return false;
            }
            if (qty < 1) {
                toast('数量至少为 1', 'err');
                return false;
            }
            if (!selectedAddr) {
                toast('请选择收货地址', 'err');
                return false;
            }
            try {
                const order = await call('/api/shop/orders', {
                    method: 'POST',
                    body: JSON.stringify({
                        items: [{ skuId, qty }],
                        clientToken: 'shop-' + Date.now(),
                        couponIds: coupon ? [coupon] : null,
                        addressId: selectedAddr,
                        usePoints: points,
                        channel: '微信小程序'
                    })
                });
                const parts = [`实付 ${yuan(order.payAmount)}`];
                if (order.couponAmount)
                    parts.push(`券抵 ${yuan(order.couponAmount)}`);
                if (order.pointsDiscount)
                    parts.push(`积分抵 ${yuan(order.pointsDiscount)}`);
                toast('下单成功：' + parts.join('，'), 'ok', 3800);
                close();
                tab = 'orders';
                renderShell();
                renderTab();
            }
            catch (e) {
                toast(e.message, 'err');
                return false;
            }
        }
    });
}
/* ---------------- 收货地址（省 / 市 / 区 三级联动） ---------------- */
const REGION = {
    '北京市': { '北京市': ['朝阳区', '海淀区', '东城区', '西城区', '丰台区', '通州区', '昌平区'] },
    '上海市': { '上海市': ['浦东新区', '徐汇区', '静安区', '黄浦区', '长宁区', '闵行区', '杨浦区'] },
    '广东省': {
        '广州市': ['天河区', '越秀区', '海珠区', '番禺区', '白云区'],
        '深圳市': ['南山区', '福田区', '罗湖区', '宝安区', '龙岗区'],
        '东莞市': ['南城街道', '东城街道', '莞城街道']
    },
    '浙江省': {
        '杭州市': ['西湖区', '滨江区', '余杭区', '拱墅区', '萧山区'],
        '宁波市': ['海曙区', '鄞州区', '江北区']
    },
    '江苏省': {
        '南京市': ['建邺区', '鼓楼区', '玄武区', '江宁区'],
        '苏州市': ['工业园区', '姑苏区', '吴中区', '相城区']
    },
    '四川省': { '成都市': ['武侯区', '高新区', '锦江区', '青羊区', '成华区'] },
    '湖北省': { '武汉市': ['洪山区', '武昌区', '江汉区', '汉阳区'] },
    '陕西省': { '西安市': ['雁塔区', '碑林区', '高新区', '未央区'] }
};
function openAddressForm(after) {
    const provinces = Object.keys(REGION);
    modal({
        title: '新增收货地址', wide: true,
        body: `<div class="form-grid">
      <div class="field"><label class="req">收货人</label><input class="input" id="ad-receiver" placeholder="真实姓名"></div>
      <div class="field"><label class="req">手机号</label><input class="input" id="ad-phone" placeholder="11 位手机号"></div>
      <div class="field"><label class="req">省份</label><select class="select" id="ad-prov"></select></div>
      <div class="field"><label class="req">城市</label><select class="select" id="ad-city"></select></div>
      <div class="field"><label class="req">区 / 县</label><select class="select" id="ad-dist"></select></div>
      <div class="field"><label>详细地址</label><input class="input" id="ad-detail" placeholder="街道、门牌号、楼层房间号"></div>
    </div>`,
        okText: '保存',
        onMount(box) {
            const prov = box.querySelector('#ad-prov');
            const city = box.querySelector('#ad-city');
            const dist = box.querySelector('#ad-dist');
            const fill = () => {
                prov.innerHTML = provinces.map((p) => `<option>${p}</option>`).join('');
                const syncCity = () => {
                    const cities = Object.keys(REGION[prov.value] || {});
                    city.innerHTML = cities.map((c) => `<option>${c}</option>`).join('');
                    syncDist();
                };
                const syncDist = () => {
                    const list = (REGION[prov.value] || {})[city.value] || [];
                    dist.innerHTML = list.map((d) => `<option>${d}</option>`).join('');
                };
                prov.onchange = syncCity;
                city.onchange = syncDist;
                syncCity();
            };
            fill();
        },
        onOk: async (box, close) => {
            const receiver = (box.querySelector('#ad-receiver').value || '').trim();
            const phone = (box.querySelector('#ad-phone').value || '').trim();
            const detail = (box.querySelector('#ad-detail').value || '').trim();
            const p = box.querySelector('#ad-prov').value;
            const c = box.querySelector('#ad-city').value;
            const d = box.querySelector('#ad-dist').value;
            if (receiver.length < 2) {
                toast('请填写收货人', 'err');
                return false;
            }
            if (!/^1[3-9]\d{9}$/.test(phone)) {
                toast('请填写正确的手机号', 'err');
                return false;
            }
            if (detail.length < 4) {
                toast('请填写详细地址（至少 4 个字）', 'err');
                return false;
            }
            const cityText = p === c ? p + d : p + c + d;
            try {
                await call('/api/shop/addresses', {
                    method: 'POST',
                    body: JSON.stringify({ receiver, phone, city: cityText, detail, isDefault: true })
                });
                toast('地址已保存', 'ok');
                close();
                if (after)
                    after();
                else
                    renderTab();
            }
            catch (e) {
                toast(e.message, 'err');
                return false;
            }
        }
    });
}
/* ---------------- 订单 ---------------- */
const statusTone = (s) => ({ '待支付': 'warn', '待发货': 'info', '待收货': 'violet', '已完成': 'ok', '已取消': 'line', '退款中': 'danger', '已退款': 'danger' }[s] || '');
async function renderOrders() {
    const view = document.getElementById('shop-view');
    view.innerHTML = `<div class="shop-loading">加载订单…</div>`;
    let list = [];
    try {
        list = await call('/api/shop/orders');
    }
    catch (e) {
        view.innerHTML = `<div class="shop-empty">${esc(e.message)}</div>`;
        return;
    }
    if (!list.length) {
        view.innerHTML = `<div class="shop-empty">还没有订单，去商城逛逛</div>`;
        return;
    }
    view.innerHTML = list.map((o) => `
    <div class="shop-order">
      <div class="shop-order-head">
        <span class="mono">${esc(o.id)}</span>
        <span class="tag ${statusTone(o.status)}">${esc(o.status)}</span>
      </div>
      <div class="shop-order-items">
        ${o.items.map((i) => `<div class="shop-order-item">
          <span>${esc(i.title)}<em>${esc(i.spec)} × ${i.qty}</em></span>
          <b>${yuan(i.amount)}</b>
        </div>`).join('')}
      </div>
      <div class="shop-order-foot">
        <span class="muted xs">${esc(fmtDT(o.createdAt))}</span>
        <span>实付 <b>${yuan(o.payAmount)}</b>${o.couponAmount ? `<em>券抵 ${yuan(o.couponAmount)}</em>` : ''}</span>
      </div>
      <div class="shop-order-ops">
        ${o.status === '待支付' ? `<button class="btn btn-sm btn-primary" data-pay="${o.id}">去支付</button>` : ''}
        ${o.status === '待收货' ? `<button class="btn btn-sm btn-ghost" data-receive="${o.id}">确认收货</button>` : ''}
        ${['待发货', '待收货', '已完成'].includes(o.status) ? `<button class="btn btn-sm btn-ghost" data-refund="${o.id}">申请售后</button>` : ''}
      </div>
    </div>`).join('');
    view.addEventListener('click', async (e) => {
        const t = e.target;
        const pay = t.closest('[data-pay]');
        if (pay) {
            try {
                await call('/api/shop/orders/' + pay.dataset.pay + '/pay', { method: 'POST', body: '{}' });
                toast('支付成功', 'ok');
                renderOrders();
            }
            catch (err) {
                toast(err.message, 'err');
            }
            return;
        }
        const rec = t.closest('[data-receive]');
        if (rec) {
            try {
                await call('/api/shop/orders/' + rec.dataset.receive + '/receive', { method: 'POST', body: '{}' });
                toast('已确认收货', 'ok');
                renderOrders();
            }
            catch (err) {
                toast(err.message, 'err');
            }
            return;
        }
        const rf = t.closest('[data-refund]');
        if (rf) {
            modal({
                title: '申请售后', narrow: true,
                body: form([
                    { key: 'type', label: '类型', type: 'select', options: ['仅退款', '退货退款', '换货'] },
                    { key: 'reason', label: '原因', type: 'textarea', rows: 3, full: true, required: true }
                ], { type: '仅退款' }),
                okText: '提交申请',
                onOk: async (box, close) => {
                    const v = readForm(box);
                    if (!v.reason) {
                        toast('请填写原因', 'err');
                        return false;
                    }
                    try {
                        await call('/api/shop/orders/' + rf.dataset.refund + '/refund', {
                            method: 'POST', body: JSON.stringify({ type: v.type, reason: v.reason })
                        });
                        toast('售后申请已提交，客服会尽快处理', 'ok');
                        close();
                        renderOrders();
                    }
                    catch (err) {
                        toast(err.message, 'err');
                        return false;
                    }
                }
            });
        }
    });
}
/* ---------------- 我的 ---------------- */
async function renderMine() {
    const view = document.getElementById('shop-view');
    let me;
    let coupons = [];
    try {
        me = await call('/api/shop/me');
        coupons = await call('/api/shop/coupons');
    }
    catch (e) {
        view.innerHTML = `<div class="shop-empty">${esc(e.message)}</div>`;
        return;
    }
    const unused = coupons.filter((c) => c.status === '未使用' && !c.expired);
    let addrs = [];
    try {
        addrs = await call('/api/shop/addresses');
    }
    catch {
        addrs = [];
    }
    view.innerHTML = `
    <div class="shop-profile">
      <div class="shop-avatar">${esc(me.nickname.slice(-2))}</div>
      <div>
        <b>${esc(me.nickname)}</b>
        <span>${esc(me.level)}会员 · ${esc(me.phone)}</span>
      </div>
    </div>
    <div class="shop-stats">
      <div><b>${me.orderCount || 0}</b><span>订单</span></div>
      <div><b>${yuan(me.totalAmount)}</b><span>累计消费</span></div>
      <div><b>${me.points}</b><span>积分</span></div>
    </div>
    ${me.growth ? `
    <div class="shop-growth">
      <div class="shop-growth-head">
        <b>${esc(me.growth.level)}会员</b>
        <span>${me.growth.maxLevel ? '已达最高等级' : '再消费 ' + yuan(me.growth.need) + ' 升级为 ' + esc(me.growth.nextLevel || '')}</span>
      </div>
      <div class="level-bar"><i style="width:${me.growth.percent}%"></i></div>
      <div class="level-steps">
        ${me.growth.levels.map((l) => `<div class="level-step ${l.reached ? 'on' : ''}">
          <span class="dot"></span><b>${esc(l.name)}</b><em>${l.threshold === 0 ? '0 元' : '¥' + (l.threshold / 100)}</em>
        </div>`).join('')}
      </div>
      <div class="level-perk">
        ${esc((me.growth.levels.find((l) => l.name === me.growth.level) || {}).perk || '')}
        ${me.perks ? ` ｜ 当前权益：${esc(me.perks.discountText)}${me.perks.freeShipping ? ' · 免运费' : ''} · 积分 ${me.perks.pointsBalance}` : ''}
      </div>
    </div>` : ''}
    <div class="shop-section-title">收货地址</div>
    <div class="shop-addresses">
      ${addrs.length ? addrs.map((a) => `
        <div class="shop-addr ${a.isDefault ? 'on' : ''}">
          <div class="shop-addr-main">
            <b>${esc(a.receiver)}</b><span>${esc(a.phone)}</span>
            ${a.isDefault ? '<em>默认</em>' : ''}
            <div class="shop-addr-detail">${esc(a.city)} ${esc(a.detail)}</div>
          </div>
          <div class="shop-addr-ops">
            ${a.isDefault ? '' : `<button class="btn btn-xs btn-ghost" data-setdefault="${a.id}">设默认</button>`}
            <button class="btn btn-xs btn-ghost" data-deladdr="${a.id}">删除</button>
          </div>
        </div>`).join('') : '<div class="shop-empty" style="padding:18px">还没有收货地址，下单前先添加</div>'}
      <button class="btn btn-ghost btn-block" id="add-address">+ 新增收货地址</button>
    </div>
    <div class="shop-section-title">我的优惠券（${unused.length} 张可用）</div>
    <div class="shop-coupons">
      ${coupons.length ? coupons.map((c) => `
        <div class="shop-coupon ${c.status === '未使用' && !c.expired ? '' : 'off'}">
          <div class="shop-coupon-left">
            <b>${c.type === '折扣' ? ((c.discount || 100) / 10) + '折' : yuan(c.amount || 0)}</b>
            <span>${c.threshold ? '满 ' + yuan(c.threshold) + ' 可用' : '无门槛'}</span>
          </div>
          <div class="shop-coupon-right">
            <b>${esc(c.name)}</b>
            <span>${esc(c.scope === '类目' ? (c.category || '类目券') : '全场通用')} · ${esc(fmtDate(c.endAt))} 到期</span>
          </div>
        </div>`).join('') : `<div class="shop-empty" style="padding:24px">暂无优惠券</div>`}
    </div>
    <button class="btn btn-ghost btn-block mt16" id="shop-logout">退出登录</button>`;
    document.getElementById('add-address').addEventListener('click', () => openAddressForm(() => renderMine()));
    view.querySelector('.shop-addresses').addEventListener('click', async (e) => {
        const t = e.target;
        const setDef = t.closest('[data-setdefault]');
        if (setDef) {
            try {
                await call('/api/shop/addresses/' + setDef.dataset.setdefault + '/default', { method: 'PATCH', body: '{}' });
                toast('已设为默认地址', 'ok');
                renderMine();
            }
            catch (err) {
                toast(err.message, 'err');
            }
            return;
        }
        const del = t.closest('[data-deladdr]');
        if (del) {
            if (!(await confirmDialog({ title: '删除地址？', text: '删除后不可恢复，需要可重新添加。', danger: true, okText: '删除' })))
                return;
            try {
                await call('/api/shop/addresses/' + del.dataset.deladdr, { method: 'DELETE' });
                toast('已删除', 'ok');
                renderMine();
            }
            catch (err) {
                toast(err.message, 'err');
            }
        }
    });
    document.getElementById('shop-logout').addEventListener('click', async () => {
        if (await confirmDialog({ title: '退出登录？', text: '退出后需要重新输入手机号和密码。' }))
            logout();
    });
}
/* ---------------- 启动 ---------------- */
async function boot() {
    renderShell();
    renderTab();
}
async function main() {
    if (!token || !member) {
        renderAuth();
        return;
    }
    try {
        member = await call('/api/shop/me');
        localStorage.setItem(MEMBER_KEY, JSON.stringify(member));
        await boot();
    }
    catch {
        logout();
    }
}
main().catch((e) => {
    app().innerHTML = `<div class="shop-empty">启动失败：${esc(e.message)}</div>`;
});
