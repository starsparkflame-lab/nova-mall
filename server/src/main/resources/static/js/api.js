const TOKEN_KEY = 'nova.mall.token';
const USER_KEY = 'nova.mall.user';
let token = localStorage.getItem(TOKEN_KEY) || '';
export class ApiError extends Error {
    constructor(msg, status) {
        super(msg);
        this.status = status;
    }
}
export const setToken = (t) => {
    token = t;
    if (t)
        localStorage.setItem(TOKEN_KEY, t);
    else
        localStorage.removeItem(TOKEN_KEY);
};
export const getToken = () => token;
export const setUser = (u) => {
    if (u)
        localStorage.setItem(USER_KEY, JSON.stringify(u));
    else
        localStorage.removeItem(USER_KEY);
};
export const cachedUser = () => {
    try {
        return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    }
    catch {
        return null;
    }
};
const buildUrl = (path, q) => {
    if (!q)
        return path;
    const p = new URLSearchParams();
    Object.entries(q).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '')
            p.append(k, String(v));
    });
    const s = p.toString();
    return s ? `${path}?${s}` : path;
};
async function request(path, init = {}, q) {
    const headers = { ...(init.headers || {}) };
    if (token)
        headers['Authorization'] = 'Bearer ' + token;
    if (init.body)
        headers['Content-Type'] = 'application/json;charset=UTF-8';
    const res = await fetch(buildUrl(path, q), { ...init, headers });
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
    const serverMsg = data && typeof data === 'object' && 'error' in data
        ? String(data.error)
        : '';
    if (res.status === 401) {
        /* 登录接口自身的 401 是「账号或密码错误」，不能笼统说成登录过期 */
        const isLoginCall = path.includes('/auth/login') || path.includes('/member-login')
            || path.includes('/auth/register') || path.includes('/member-register');
        if (!isLoginCall) {
            setToken('');
            setUser(null);
        }
        throw new ApiError(serverMsg || '登录已过期，请重新登录', 401);
    }
    if (!res.ok) {
        throw new ApiError(serverMsg || `请求失败（${res.status}）`, res.status);
    }
    return data;
}
const get = (path, q) => request(path, {}, q);
const post = (path, body) => request(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
const put = (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) });
const patch = (path, body) => request(path, { method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) });
let refsCache = null;
export const api = {
    login: (account, password) => post('/api/auth/login', { account, password }),
    me: () => get('/api/auth/me'),
    register: (body) => post('/api/auth/register', body),
    memberRegister: (body) => post('/api/auth/member-register', body),
    demoAccounts: () => get('/api/auth/demo-accounts'),
    permissionMatrix: () => get('/api/auth/permission-matrix'),
    async refs(force = false) {
        if (refsCache && !force)
            return refsCache;
        refsCache = await get('/api/refs');
        return refsCache;
    },
    dashboard: () => get('/api/dashboard'),
    products: {
        list: (q) => get('/api/products', q),
        detail: (id) => get(`/api/products/${id}`),
        create: (body) => post('/api/products', body),
        update: (id, body) => put(`/api/products/${id}`, body),
        setStatus: (id, status) => patch(`/api/products/${id}/status`, { status })
    },
    skus: {
        list: (q) => get('/api/skus', q),
        adjust: (id, action, qty) => patch(`/api/skus/${id}/stock`, { action, qty })
    },
    stockLogs: (skuId, limit = 40) => get('/api/stock-logs', { skuId, limit }),
    warehouses: () => get('/api/warehouses'),
    orders: {
        list: (q) => get('/api/orders', q),
        detail: (id) => get(`/api/orders/${id}`),
        create: (body) => post('/api/orders', body),
        pay: (id, payType) => post(`/api/orders/${id}/pay`, { payType }),
        ship: (id, express, waybill) => post(`/api/orders/${id}/ship`, { express, waybill }),
        receive: (id) => post(`/api/orders/${id}/receive`),
        cancel: (id, reason) => post(`/api/orders/${id}/cancel`, { reason }),
        batchShip: (ids, express) => post('/api/orders/batch-ship', { ids, express: [express] }),
        refund: (id, type, reason, amount) => post(`/api/orders/${id}/refund`, { type, reason, amount })
    },
    refunds: {
        list: (q) => get('/api/refunds', q),
        handle: (id, action, remark) => post(`/api/refunds/${id}/handle`, { action, remark }),
        claim: (id) => post(`/api/refunds/${id}/claim`)
    },
    shipments: () => get('/api/shipments'),
    suppliers: () => get('/api/suppliers'),
    createSupplier: (body) => post('/api/suppliers', body),
    purchases: (q) => get('/api/purchases', q),
    purchaseDetail: (id) => get(`/api/purchases/${id}`),
    purchaseOptions: () => get('/api/purchases/options'),
    createPurchase: (body) => post('/api/purchases', body),
    receivedLines: (id) => get(`/api/purchases/${id}/received-lines`),
    purchaseReturns: (q) => get('/api/purchase-returns', q),
    createPurchaseReturn: (body) => post('/api/purchase-returns', body),
    approvePurchaseReturn: (id) => post(`/api/purchase-returns/${id}/approve`, {}),
    cancelPurchaseReturn: (id) => post(`/api/purchase-returns/${id}/cancel`, {}),
    approvePurchase: (id) => post(`/api/purchases/${id}/approve`, {}),
    receivePurchase: (id) => post(`/api/purchases/${id}/receive`, {}),
    cancelPurchase: (id) => post(`/api/purchases/${id}/cancel`, {}),
    chat: {
        conversations: () => get('/api/chat/conversations'),
        messages: (conversationId, after) => get('/api/chat/messages', { conversationId, after }),
        send: (conversationId, content) => post('/api/chat/send', { conversationId, content }),
        sendImage: (conversationId, imageData) => post('/api/chat/send', { conversationId, msgType: 'image', imageData, content: '' }),
        claim: (conversationId) => post('/api/chat/claim', { conversationId }),
        close: (conversationId) => post('/api/chat/close', { conversationId }),
        summary: () => get('/api/chat/summary'),
        product: (id) => get('/api/chat/product', { id })
    },
    members: (q) => get('/api/members', q),
    reports: (days = 14) => get('/api/reports/overview', { days }),
    coupons: {
        list: (status) => get('/api/coupons', { status }),
        create: (body) => post('/api/coupons', body),
        setStatus: (id, status) => patch(`/api/coupons/${id}/status`, { status }),
        issue: (id, body) => post(`/api/coupons/${id}/issue`, body),
        available: (memberId, amount = 0, category) => get('/api/coupons/available', { memberId, amount, category }),
        userCoupons: (q) => get('/api/user-coupons', q)
    },
    users: () => get('/api/users'), createUser: (body) => post('/api/users', body),
    updateUser: (id, body) => patch(`/api/users/${id}`, body),
    logs: (limit = 40) => get('/api/logs', { limit })
};
