/* =========================================================
 * api.ts —— REST 客户端
 * ========================================================= */
import type {
  AppLog, ChatConversation, ChatMsg, DashboardData, Member, Order, OrderDetail, Page, Product, Refs,
  Refund, ReportsData, SessionUser, Shipment, Sku, StockLog, Supplier, PurchaseOrder, PurchaseLine, PurchaseReturn,
  SysUser, Warehouse
} from './types.js';

const TOKEN_KEY = 'nova.mall.token';
const USER_KEY = 'nova.mall.user';

let token: string = localStorage.getItem(TOKEN_KEY) || '';

export class ApiError extends Error {
  status: number;
  constructor(msg: string, status: number) {
    super(msg);
    this.status = status;
  }
}

export const setToken = (t: string): void => {
  token = t;
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
};

export const getToken = (): string => token;

export const setUser = (u: SessionUser | null): void => {
  if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
  else localStorage.removeItem(USER_KEY);
};

export const cachedUser = (): SessionUser | null => {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
};

type Query = Record<string, string | number | boolean | undefined | null>;

const buildUrl = (path: string, q?: Query): string => {
  if (!q) return path;
  const p = new URLSearchParams();
  Object.entries(q).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') p.append(k, String(v));
  });
  const s = p.toString();
  return s ? `${path}?${s}` : path;
};

async function request<T>(path: string, init: RequestInit = {}, q?: Query): Promise<T> {
  const headers: Record<string, string> = { ...((init.headers as Record<string, string>) || {}) };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  if (init.body) headers['Content-Type'] = 'application/json;charset=UTF-8';
  const res = await fetch(buildUrl(path, q), { ...init, headers });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  const serverMsg = data && typeof data === 'object' && 'error' in (data as object)
    ? String((data as { error: string }).error)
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
  return data as T;
}

const get = <T>(path: string, q?: Query) => request<T>(path, {}, q);
const post = <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
const put = <T>(path: string, body: unknown) => request<T>(path, { method: 'PUT', body: JSON.stringify(body) });
const patch = <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) });

let refsCache: Refs | null = null;

export const api = {
  login: (account: string, password: string) =>
    post<{ token: string; user: SessionUser }>('/api/auth/login', { account, password }),
  me: () => get<SessionUser>('/api/auth/me'),
  register: (body: { name: string; account: string; password: string; email?: string; applyRole: string; reason?: string }) =>
    post<{ ok: boolean; msg: string; account: string }>('/api/auth/register', body),
  memberRegister: (body: { nickname: string; phone: string; password: string; city?: string }) =>
    post<{ ok: boolean; msg: string; memberId: string; gift: string | null }>('/api/auth/member-register', body),
  demoAccounts: () => get<{ account: string; name: string; role: string; status: string }[]>('/api/auth/demo-accounts'),
  permissionMatrix: () => get<Record<string, { name: string; modules: string[]; writeScopes: string[] }>>('/api/auth/permission-matrix'),

  async refs(force = false): Promise<Refs> {
    if (refsCache && !force) return refsCache;
    refsCache = await get<Refs>('/api/refs');
    return refsCache;
  },

  dashboard: () => get<DashboardData>('/api/dashboard'),

  products: {
    list: (q: Query) => get<Page<Product>>('/api/products', q),
    detail: (id: string) => get<{ product: Product; skus: Sku[]; totalStock: number }>(`/api/products/${id}`),
    create: (body: Record<string, unknown>) => post<{ product: Product }>('/api/products', body),
    update: (id: string, body: Record<string, unknown>) => put<Product>(`/api/products/${id}`, body),
    setStatus: (id: string, status: string) => patch<Product>(`/api/products/${id}/status`, { status })
  },

  skus: {
    list: (q: Query) => get<{
      total: number; items: Sku[];
      summary: { totalStock: number; totalLocked: number; lowStock: number };
    }>('/api/skus', q),
    adjust: (id: string, action: 'in' | 'out', qty: number) => patch<Sku>(`/api/skus/${id}/stock`, { action, qty })
  },

  stockLogs: (skuId?: string, limit = 40) => get<StockLog[]>('/api/stock-logs', { skuId, limit }),
  warehouses: () => get<Warehouse[]>('/api/warehouses'),

  orders: {
    list: (q: Query) => get<{
      total: number; items: import('./types.js').OrderRow[];
      kpi: { total: number; unpaid: number; pendingShip: number; shipping: number; finished: number; refunding: number; gmv: number };
    }>('/api/orders', q),
    detail: (id: string) => get<OrderDetail>(`/api/orders/${id}`),
    create: (body: Record<string, unknown>) => post<Order>('/api/orders', body),
    pay: (id: string, payType: string) => post<Order>(`/api/orders/${id}/pay`, { payType }),
    ship: (id: string, express: string, waybill?: string) => post<Order>(`/api/orders/${id}/ship`, { express, waybill }),
    receive: (id: string) => post<Order>(`/api/orders/${id}/receive`),
    cancel: (id: string, reason: string) => post<Order>(`/api/orders/${id}/cancel`, { reason }),
    batchShip: (ids: string[], express: string) => post<{ ok: number; fail: string[] }>('/api/orders/batch-ship', { ids, express: [express] }),
    refund: (id: string, type: string, reason: string, amount?: number) =>
      post<Refund>(`/api/orders/${id}/refund`, { type, reason, amount })
  },

  refunds: {
    list: (q: Query) => get<{
      total: number; items: Refund[];
      kpi: { pending: number; refunded: number; amount: number; total: number };
      dataScope?: string | null;
    }>('/api/refunds', q),
    handle: (id: string, action: 'approve' | 'reject', remark?: string) =>
      post<Refund>(`/api/refunds/${id}/handle`, { action, remark }),
    claim: (id: string) => post<Refund>(`/api/refunds/${id}/claim`)
  },

  shipments: () => get<Shipment[]>('/api/shipments'),

  suppliers: () => get<Supplier[]>('/api/suppliers'),
  createSupplier: (body: Partial<Supplier>) => post<Supplier>('/api/suppliers', body),
  purchases: (q: Query) => get<{
    total: number; items: PurchaseOrder[];
    kpi: { total: number; pending: number; approved: number; received: number; amount: number };
  }>('/api/purchases', q),
  purchaseDetail: (id: string) => get<PurchaseOrder & { lines: PurchaseLine[] }>(`/api/purchases/${id}`),
  purchaseOptions: () => get<{ id: string; name: string; spec: string; stock: number; cost: number; price: number }[]>('/api/purchases/options'),
  createPurchase: (body: unknown) => post<PurchaseOrder>('/api/purchases', body),
  receivedLines: (id: string) => get<{ skuId: string; skuName: string; spec: string; qty: number; costPrice: number; stock: number }[]>(`/api/purchases/${id}/received-lines`),
  purchaseReturns: (q: Query) => get<{
    total: number; items: PurchaseReturn[];
    kpi: { total: number; pending: number; done: number; amount: number };
  }>('/api/purchase-returns', q),
  createPurchaseReturn: (body: unknown) => post<PurchaseReturn>('/api/purchase-returns', body),
  approvePurchaseReturn: (id: string) => post<PurchaseReturn>(`/api/purchase-returns/${id}/approve`, {}),
  cancelPurchaseReturn: (id: string) => post<PurchaseReturn>(`/api/purchase-returns/${id}/cancel`, {}),
  approvePurchase: (id: string) => post<PurchaseOrder>(`/api/purchases/${id}/approve`, {}),
  receivePurchase: (id: string) => post<PurchaseOrder>(`/api/purchases/${id}/receive`, {}),
  cancelPurchase: (id: string) => post<PurchaseOrder>(`/api/purchases/${id}/cancel`, {}),
  chat: {
    conversations: () => get<ChatConversation[]>('/api/chat/conversations'),
    messages: (conversationId: string, after?: number) =>
      get<ChatMsg[]>('/api/chat/messages', { conversationId, after }),
    send: (conversationId: string, content: string) =>
      post<{ ok: boolean; message: ChatMsg }>('/api/chat/send', { conversationId, content }),
    sendImage: (conversationId: string, imageData: string) =>
      post<{ ok: boolean; message: ChatMsg }>('/api/chat/send', { conversationId, msgType: 'image', imageData, content: '' }),
    claim: (conversationId: string) => post('/api/chat/claim', { conversationId }),
    close: (conversationId: string) => post('/api/chat/close', { conversationId }),
    summary: () => get<{ total: number; unread: number; open: number }>('/api/chat/summary'),
    product: (id: string) => get<{ id: string; name: string; brand: string; category: string; priceMin: number; stock: number; sales: number }>('/api/chat/product', { id })
  },
  members: (q: Query) => get<Page<Member>>('/api/members', q),

  reports: (days = 14) => get<ReportsData>('/api/reports/overview', { days }),

  coupons: {
    list: (status?: string) => get<{
      items: import('./types.js').Coupon[];
      kpi: { templates: number; running: number; issued: number; used: number; useRate: number };
    }>('/api/coupons', { status }),
    create: (body: Record<string, unknown>) => post<import('./types.js').Coupon>('/api/coupons', body),
    setStatus: (id: string, status: string) => patch<import('./types.js').Coupon>(`/api/coupons/${id}/status`, { status }),
    issue: (id: string, body: Record<string, unknown>) => post<{ issued: number }>(`/api/coupons/${id}/issue`, body),
    available: (memberId: string, amount = 0, category?: string) =>
      get<{ items: import('./types.js').AvailableCoupon[]; usable: number }>('/api/coupons/available', { memberId, amount, category }),
    userCoupons: (q: Query) => get<{
      total: number; items: import('./types.js').UserCouponRow[]; byStatus: Record<string, number>;
    }>('/api/user-coupons', q)
  },

  users: () => get<SysUser[]>('/api/users'),  createUser: (body: Record<string, unknown>) => post<SysUser>('/api/users', body),
  updateUser: (id: string, body: Record<string, string>) => patch<SysUser>(`/api/users/${id}`, body),

  logs: (limit = 40) => get<AppLog[]>('/api/logs', { limit })
};
