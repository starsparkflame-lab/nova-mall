/* 会员运营 */
import { api } from '../api.js';
import { esc, fmtDate, kfmt, avatar } from '../util.js';
import { icon, kpi, table, pager, tag, modal } from '../ui.js';
import * as Chart from '../charts.js';
const yuan = (fen) => '¥' + kfmt(Math.round((fen || 0) / 100));
const levelTone = (l) => ({ '钻石': 'violet', '黄金': 'warn', '白银': 'info', '普通': 'line' }[l] || 'line');
export async function membersPage(root) {
    const refs = await api.refs();
    const S = { kw: '', level: '', page: 1, size: 10 };
    const draw = async () => {
        const res = await api.members({ kw: S.kw, level: S.level, page: S.page, size: S.size });
        const box = root.querySelector('#mbr-list');
        if (!box)
            return;
        box.innerHTML = table({
            rows: res.items,
            columns: [
                {
                    key: 'nickname', title: '会员', render: (m) => `<div class="user-cell">${avatar(m.nickname, 32)}
            <div style="min-width:0"><div class="u-name">${esc(m.nickname)}</div><div class="u-sub">${esc(m.id)} · ${esc(m.phone)}</div></div></div>`
                },
                { key: 'level', title: '等级', render: (m) => tag(m.level, levelTone(m.level)) },
                {
                    key: 'serviceAgentName', title: '专属客服', render: (m) => m.serviceAgentName
                        ? `<span class="xs">${esc(m.serviceAgentName)}</span>`
                        : `<span class="tag line" style="font-size:10.5px">未分配</span>`
                },
                { key: 'totalAmount', title: '累计消费', render: (m) => `<b class="num" style="color:var(--ink)">${yuan(m.totalAmount)}</b>` },
                { key: 'orderCount', title: '订单数', render: (m) => `<span class="num">${m.orderCount}</span>` },
                { key: 'aov', title: '客单价', render: (m) => `<span class="num xs muted">${m.orderCount ? yuan(Math.round(m.totalAmount / m.orderCount)) : '—'}</span>` },
                { key: 'points', title: '积分', render: (m) => `<span class="num xs">${kfmt(m.points)}</span>` },
                { key: 'city', title: '城市' },
                { key: 'status', title: '状态', render: (m) => tag(m.status, m.status === '正常' ? 'ok' : 'danger') },
                { key: 'regAt', title: '注册', render: (m) => `<span class="xs muted">${esc(fmtDate(m.regAt))}</span>` }
            ],
            rowId: (m) => m.id
        }) + pager(res.total, S.page, S.size);
    };
    const all = (await api.members({ size: 999 })).items;
    const levels = {};
    all.forEach((m) => { levels[m.level] = (levels[m.level] || 0) + 1; });
    const totalAmount = all.reduce((s, m) => s + m.totalAmount, 0);
    const top = all.slice(0, 8);
    root.innerHTML = `
  <div class="page-head">
    <div><h1>会员运营</h1><p>${all.length} 名会员 · 累计消费 ${yuan(totalAmount)} · 复购会员 ${all.filter((m) => m.orderCount > 1).length} 人</p></div>
    <div class="actions">
      <select class="select-sm" id="f-level"><option value="">全部等级</option>${refs.meta.memberLevels.map((l) => `<option>${esc(l)}</option>`).join('')}</select>
    </div>
  </div>
  <div class="grid g4 mb16">
    ${kpi({ label: '会员总数', value: all.length, unit: '人', sub: '钻石 ' + (levels['钻石'] || 0) + ' 人', icon: 'users' })}
    ${kpi({ label: '累计消费', value: kfmt(Math.round(totalAmount / 100)), unit: '元', sub: '人均 ' + yuan(Math.round(totalAmount / (all.length || 1))), icon: 'wallet', trend: 5.3 })}
    ${kpi({ label: '复购率', value: Math.round((all.filter((m) => m.orderCount > 1).length / (all.length || 1)) * 100), unit: '%', sub: '行业均值 32%', icon: 'refresh', trend: 2.1 })}
    ${kpi({ label: '高价值会员', value: (levels['钻石'] || 0) + (levels['黄金'] || 0), unit: '人', sub: '贡献 ' + Math.round(((all.filter((m) => ['钻石', '黄金'].includes(m.level)).reduce((s, m) => s + m.totalAmount, 0)) / (totalAmount || 1)) * 100) + '% GMV', icon: 'star' })}
  </div>
  <div class="grid mb16" style="grid-template-columns:1fr 1fr;gap:16px">
    <div class="card"><div class="card-head"><h3>会员等级结构</h3></div>
      <div class="card-body center">${Chart.donut({
        size: 160, thick: 20, centerVal: all.length, centerLabel: '会员',
        data: Object.entries(levels).map(([k, v], i) => ({ label: k, value: v, color: ['#94A3B8', '#2E90FA', '#F79009', '#7A5AF8'][i % 4] }))
    })}${Chart.legend(Object.keys(levels).map((k, i) => ({ label: k, color: ['#94A3B8', '#2E90FA', '#F79009', '#7A5AF8'][i % 4] })))}</div></div>
    <div class="card"><div class="card-head"><h3>消费 Top 8</h3><span class="sub">按累计消费</span></div>
      <div class="card-body" style="padding:14px 18px">
        ${top.map((m, i) => `<div class="between" style="padding:8px 0;border-bottom:1px solid var(--line-2)">
          <div class="row" style="gap:9px"><span style="width:18px;color:var(--muted-2);font-weight:700;font-size:12px">${i + 1}</span>
            ${avatar(m.nickname, 26)}
            <div><div style="font-size:12.5px;font-weight:600;color:var(--ink)">${esc(m.nickname)}</div>
              <div class="xs muted">${esc(m.level)} · ${m.orderCount} 单</div></div></div>
          <b class="num">${yuan(m.totalAmount)}</b>
        </div>`).join('')}
      </div></div>
  </div>
  <div class="card">
    <div class="toolbar">
      <div class="search-box">${icon('search', 15)}<input class="input" id="kw" placeholder="搜索昵称 / 手机号 / 会员号" value="${esc(S.kw)}"></div>
      <span class="grow"></span>
      <span class="xs muted">共 ${all.length} 人</span>
    </div>
    <div id="mbr-list"></div>
  </div>`;
    await draw();
    root.addEventListener('click', (e) => {
        const t = e.target;
        const pg = t.closest('[data-page]');
        if (pg) {
            S.page = Number(pg.dataset.page);
            draw();
            return;
        }
        const tr = t.closest('tr[data-row]');
        if (tr) {
            const m = all.find((x) => x.id === tr.dataset.row);
            if (!m)
                return;
            modal({
                title: '会员详情', narrow: true, footer: `<button class="btn btn-ghost" data-close>关闭</button>`,
                body: `<div class="row" style="gap:12px;align-items:center">${avatar(m.nickname, 48)}
            <div><b style="font-size:16px;color:var(--ink)">${esc(m.nickname)}</b>
            <div class="xs muted">${esc(m.id)} · ${tag(m.level, levelTone(m.level))}</div></div></div>
          <div class="divider"></div>
          <div class="dl">
            <dt>手机号</dt><dd class="mono">${esc(m.phone)}</dd>
            <dt>城市</dt><dd>${esc(m.city)}</dd>
            <dt>累计消费</dt><dd class="num">${yuan(m.totalAmount)}</dd>
            <dt>订单数</dt><dd class="num">${m.orderCount}</dd>
            <dt>客单价</dt><dd class="num">${m.orderCount ? yuan(Math.round(m.totalAmount / m.orderCount)) : '—'}</dd>
            <dt>积分</dt><dd class="num">${kfmt(m.points)}</dd>
            <dt>注册时间</dt><dd>${esc(fmtDate(m.regAt))}</dd>
            <dt>最近下单</dt><dd>${esc(m.lastOrderAt ? fmtDate(m.lastOrderAt) : '-')}</dd>
            <dt>状态</dt><dd>${tag(m.status, m.status === '正常' ? 'ok' : 'danger')}</dd>
          </div>`
            });
        }
    });
    root.addEventListener('change', async (e) => {
        const el = e.target;
        if (el.id === 'f-level') {
            S.level = el.value;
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
        timer = window.setTimeout(async () => { S.kw = el.value.trim(); S.page = 1; await draw(); }, 220);
    });
}
