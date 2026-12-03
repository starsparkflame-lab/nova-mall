/* =========================================================
 * 客服会话（后台）：左侧会话列表 + 右侧聊天窗口
 * 3 秒轮询，无需 WebSocket
 * ========================================================= */
import { api } from '../api.js';
import { esc, ago, fileToCompressedDataUrl } from '../util.js';
import { icon, toast, modal } from '../ui.js';
function cardHtml(m) {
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
        <div class="chat-card-info"><b>${esc(p.title || '商品')}</b>
          <span>${esc(p.spec || '')} × ${p.qty || 1}</span></div>
        <div class="chat-card-price">¥${((p.payAmount || 0) / 100).toFixed(2)}</div>
      </div></div>`;
    }
    if (m.msgType === 'product') {
        return `<div class="chat-card chat-card-link" data-product-id="${esc(p.productId || '')}" title="点击查看商品">
      <div class="chat-card-head">${icon('grid', 13)}<span>商品 · 点击查看</span></div>
      <div class="chat-card-row">
        <div class="chat-card-thumb">${esc(String(p.name || '商').slice(0, 1))}</div>
        <div class="chat-card-info"><b>${esc(p.name || '')}</b><span>${esc(p.spec || '')}</span></div>
        <div class="chat-card-price">¥${((p.price || 0) / 100).toFixed(2)}</div>
      </div></div>`;
    }
    return '';
}
function msgHtml(m) {
    const mine = m.senderType === 'cs';
    const time = m.at ? new Date(m.at).toTimeString().slice(0, 5) : '';
    const isCard = m.msgType === 'order' || m.msgType === 'product';
    const isImage = m.msgType === 'image' && !!m.imageData;
    const inner = isImage
        ? `<img class="chat-img" src="${m.imageData}" alt="图片" />`
        : isCard ? cardHtml(m) : `<div class="chat-bubble">${esc(m.content)}</div>`;
    const readTag = mine
        ? `<em class="chat-read ${m.readFlag ? 'on' : ''}">${m.readFlag ? '已读' : '未读'}</em>`
        : '';
    return `<div class="chat-row ${mine ? 'me' : ''}">
    <div class="chat-avatar">${esc(mine ? '客服' : '会员')}</div>
    <div class="chat-body">${inner}
      <div class="chat-time">${esc(m.senderName)} · ${esc(time)} ${readTag}</div></div></div>`;
}
let pollTimer = 0;
function openImageViewer(src) {
    const mask = document.createElement('div');
    mask.className = 'img-viewer';
    mask.innerHTML = `<img src="${src}" alt="图片" /><span class="img-viewer-tip">点击任意处关闭</span>`;
    mask.addEventListener('click', () => mask.remove());
    document.body.appendChild(mask);
}
function stopPoll() {
    if (pollTimer) {
        window.clearInterval(pollTimer);
        pollTimer = 0;
    }
}
export async function chatPage(root) {
    stopPoll();
    let activeId = '';
    let lastId = 0;
    let convs = [];
    root.innerHTML = `
  <div class="page-head">
    <div><h1>客服会话</h1><p>会员在商城发起的咨询会出现在这里，选中会话即可回复</p></div>
    <div class="actions"><span class="tag line" id="chat-open">进行中 0</span></div>
  </div>
  <div class="chat-layout">
    <div class="card chat-side">
      <div class="card-head"><h3>会话列表</h3><span class="sub" id="chat-unread">未读 0</span></div>
      <div class="chat-convs" id="conv-list"></div>
    </div>
    <div class="card chat-main" id="chat-main">
      <div class="chat-placeholder">${icon('mail', 34)}<p>从左侧选择一个会话开始回复</p></div>
    </div>
  </div>`;
    const convList = root.querySelector('#conv-list');
    const main = root.querySelector('#chat-main');
    const drawConvs = () => {
        const unread = convs.reduce((s, c) => s + (c.csUnread || 0), 0);
        document.getElementById('chat-unread').textContent = '未读 ' + unread;
        document.getElementById('chat-open').textContent =
            '进行中 ' + convs.filter((c) => c.status !== '已结束').length;
        if (!convs.length) {
            convList.innerHTML = `<div class="empty" style="padding:40px 12px">还没有会员发来消息</div>`;
            return;
        }
        convList.innerHTML = convs.map((c) => `
      <div class="conv ${c.id === activeId ? 'on' : ''}" data-cid="${c.id}">
        <div class="conv-avatar">${esc((c.memberName || '会').slice(-2))}</div>
        <div class="conv-body">
          <div class="conv-line"><b>${esc(c.memberName)}</b>
            <span class="xs muted">${esc(ago(c.lastAt))}</span></div>
          <div class="conv-last">${esc(c.lastMessage || '（无消息）')}</div>
        </div>
        ${c.csUnread ? `<i class="conv-dot">${c.csUnread}</i>` : ''}
        ${c.status === '已结束' ? '<em class="conv-closed">已结束</em>' : ''}
      </div>`).join('');
    };
    const drawMsgs = (msgs) => {
        const list = document.getElementById('chat-msgs');
        if (list) {
            list.innerHTML = msgs.map(msgHtml).join('');
            list.scrollTop = list.scrollHeight;
        }
    };
    const openConv = async (id) => {
        activeId = id;
        const conv = convs.find((c) => c.id === id);
        drawConvs();
        main.innerHTML = `
      <div class="chat-head">
        <div><b>${esc(conv?.memberName || '会员')}</b>
          <span>${esc(conv?.subject || '咨询')}${conv?.orderId ? ' · ' + esc(conv.orderId) : ''}</span></div>
        <div class="row" style="gap:8px">
          ${conv?.status === '已结束' ? '' : `<button class="btn btn-xs btn-ghost" id="chat-close">结束会话</button>`}
        </div>
      </div>
      <div class="chat-list" id="chat-msgs"></div>
      <div class="chat-quick" id="cs-quick">
        <button data-say="您好，正在为您查询，请稍等～">查询中</button>
        <button data-say="这件商品是国行正品，全国联保一年。">正品说明</button>
        <button data-say="今天下午 5 点前下单的都在今天发出。">发货时间</button>
        <button data-say="已在售后流程中，审核通过后款项会原路退回。">退款进度</button>
      </div>
      <div class="chat-input">
        <button class="chat-plus" id="cs-img">${icon('image', 17)}</button>
        <input type="file" id="cs-file" accept="image/*" style="display:none" />
        <input id="cs-text" placeholder="输入回复内容，回车发送" maxlength="500">
        <button class="btn btn-primary btn-sm" id="cs-send">发送</button>
      </div>`;
        const msgs = await api.chat.messages(id);
        lastId = msgs.length ? msgs[msgs.length - 1].id : 0;
        drawMsgs(msgs);
        convs = convs.map((c) => (c.id === id ? { ...c, csUnread: 0 } : c));
        drawConvs();
        const input = document.getElementById('cs-text');
        const send = async () => {
            const text = input.value.trim();
            if (!text)
                return;
            input.value = '';
            try {
                const r = await api.chat.send(id, text);
                lastId = r.message.id;
                const list = document.getElementById('chat-msgs');
                if (list) {
                    const mine = true;
                    list.insertAdjacentHTML('beforeend', `<div class="chat-row me">
            <div class="chat-avatar">客服</div>
            <div class="chat-body"><div class="chat-bubble">${esc(r.message.content)}</div>
            <div class="chat-time">${esc(r.message.senderName)} · ${new Date(r.message.at).toTimeString().slice(0, 5)}</div></div></div>`);
                    list.scrollTop = list.scrollHeight;
                }
            }
            catch (e) {
                toast(e.message, 'err');
            }
        };
        document.getElementById('cs-send').addEventListener('click', send);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter')
                send();
        });
        /* 快捷回复：填入输入框，可再编辑后发送 */
        document.getElementById('cs-quick')?.addEventListener('click', (e) => {
            const b = e.target.closest('[data-say]');
            if (b) {
                input.value = b.dataset.say || '';
                input.focus();
            }
        });
        /* 客服发图 */
        const csFile = document.getElementById('cs-file');
        document.getElementById('cs-img')?.addEventListener('click', () => csFile.click());
        csFile?.addEventListener('change', async () => {
            const file = csFile.files && csFile.files[0];
            if (!file)
                return;
            try {
                const dataUrl = await fileToCompressedDataUrl(file);
                const r = await api.chat.sendImage(id, dataUrl);
                lastId = r.message.id;
                document.getElementById('chat-msgs')?.insertAdjacentHTML('beforeend', msgHtml(r.message));
                const box = document.getElementById('chat-msgs');
                if (box)
                    box.scrollTop = box.scrollHeight;
            }
            catch (err) {
                toast(err.message, 'err');
            }
            finally {
                csFile.value = '';
            }
        });
        document.getElementById('chat-close')?.addEventListener('click', async () => {
            try {
                await api.chat.close(id);
                toast('会话已结束', 'ok');
                await refresh();
                openConv(id);
            }
            catch (e) {
                toast(e.message, 'err');
            }
        });
    };
    const refresh = async () => {
        try {
            convs = await api.chat.conversations();
            drawConvs();
        }
        catch {
            /* 忽略轮询失败 */
        }
    };
    main.addEventListener('click', async (e) => {
        const t = e.target;
        if (t.classList.contains('chat-img')) {
            openImageViewer(t.src);
            return;
        }
        const card = t.closest('[data-product-id]');
        if (card && card.dataset.productId) {
            try {
                const p = await api.chat.product(card.dataset.productId);
                modal({
                    title: '商品信息', narrow: true,
                    body: `<div class="pd-inline"><b>${esc(p.name)}</b>
            <div class="xs muted">${esc(p.brand || '')} · ${esc(p.category || '')}</div>
            <div class="pd-inline-price">¥${((p.priceMin || 0) / 100).toFixed(2)} 起</div>
            <div class="xs muted mt8">在售库存 ${p.stock || 0} 件 · 已售 ${p.sales || 0}</div></div>`,
                    okText: '知道了'
                });
            }
            catch (err) {
                toast(err.message, 'err');
            }
        }
    });
    convList.addEventListener('click', (e) => {
        const item = e.target.closest('[data-cid]');
        if (item)
            openConv(item.dataset.cid);
    });
    await refresh();
    /* 轮询：有新会话或新消息就更新 */
    pollTimer = window.setInterval(async () => {
        if (!document.body.contains(root)) {
            stopPoll();
            return;
        }
        await refresh();
        if (!activeId)
            return;
        try {
            const list = await api.chat.messages(activeId, lastId);
            if (list.length) {
                lastId = list[list.length - 1].id;
                const box = document.getElementById('chat-msgs');
                if (box) {
                    box.insertAdjacentHTML('beforeend', list.map(msgHtml).join(''));
                    box.scrollTop = box.scrollHeight;
                }
            }
        }
        catch {
            /* 忽略 */
        }
    }, 3000);
}
