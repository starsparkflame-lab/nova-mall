/* =========================================================
 * types.ts —— 交易中台领域模型
 * ========================================================= */

export interface Page<T> {
  total: number;
  items: T[];
}

export interface Product {
  id: string;
  name: string;
  category: string;
  brand: string;
  status: string;
  priceMin: number;
  priceMax: number;
  sales: number;
  rating: number;
  description: string;
  tags: string;
  created: string;
  updated: string;
}

export interface Sku {
  id: string;
  productId: string;
  code: string;
  spec: string;
  price: number;
  cost: number;
  stock: number;
  locked: number;
  status: string;
}

export interface StockLog {
  id: number;
  skuId: string;
  skuName: string;
  type: string;
  qty: number;
  before: number;
  after: number;
  orderNo: string;
  operator: string;
  remark: string;
  at: string;
}

export interface OrderItem {
  id: number;
  skuId: string;
  title: string;
  spec: string;
  price: number;
  qty: number;
  amount: number;
  refundStatus: string;
}

export interface OrderRow {
  id: string;
  memberName: string;
  status: string;
  payAmount: number;
  itemCount: number;
  skuLines: number;
  channel: string;
  payType: string;
  receiver: string;
  city: string;
  warehouseId: string;
  createdAt: string;
  paidAt: string;
  shippedAt: string;
}

export interface Order {
  id: string;
  memberId: string;
  memberName: string;
  status: string;
  payAmount: number;
  totalAmount: number;
  discount: number;
  freight: number;
  itemCount: number;
  payType: string;
  receiver: string;
  phone: string;
  address: string;
  warehouseId: string;
  channel: string;
  createdAt: string;
  paidAt: string;
  shippedAt: string;
  finishedAt: string;
  closedAt: string;
  remark: string;
  couponIds?: string | null;
  couponAmount?: number | null;
}

export interface Shipment {
  id: string;
  orderId: string;
  express: string;
  waybill: string;
  warehouseId: string;
  status: string;
  operator: string;
  shippedAt: string;
  receivedAt: string;
}

export interface Supplier {
  id: string; name: string; category: string; contact: string;
  phone: string; settleType: string; rating: string; status: string;
}

export interface PurchaseOrder {
  id: string; supplierId: string; supplierName: string; status: string;
  totalQty: number; totalAmount: number; buyer: string; remark: string;
  warehouseId: string; createdAt: string; approvedAt: string | null; receivedAt: string | null;
}

export interface PurchaseReturn {
  id: string; purchaseId: string; supplierName: string; status: string;
  totalQty: number; totalAmount: number; reason: string; operator: string;
  createdAt: string; doneAt: string | null;
}

export interface PurchaseLine {
  id: number; orderId: string; skuId: string; skuName: string; spec: string;
  qty: number; costPrice: number; amount: number; receivedQty: number;
}

export interface ChatConversation {
  id: string; memberId: string; memberName: string; subject: string;
  orderId: string | null; lastMessage: string; lastAt: string;
  csUnread: number; status: string; assigneeName: string | null;
}

export interface ChatMsg {
  id: number; conversationId: string; senderType: string;
  senderId: string; senderName: string; content: string; at: string;
  msgType?: string | null; payload?: string | null;
  imageData?: string | null; readFlag?: boolean;
}

export interface Refund {
  id: string;
  orderId: string;
  itemId: number;
  memberName: string;
  type: string;
  amount: number;
  reason: string;
  status: string;
  operator: string;
  remark: string;
  createdAt: string;
  handledAt: string;
  assignee?: string | null;
  assigneeName?: string | null;
}

export interface Member {
  serviceAgent?: string | null; serviceAgentName?: string | null;
  id: string;
  nickname: string;
  phone: string;
  level: string;
  points: number;
  totalAmount: number;
  orderCount: number;
  city: string;
  status: string;
  regAt: string;
  lastOrderAt: string;
}

export interface Warehouse {
  id: string;
  name: string;
  city: string;
  manager: string;
  capacity: number;
  used: number;
  status: string;
}

export interface SysUser {
  id: string;
  name: string;
  account: string;
  role: string;
  email: string;
  status: string;
  last: string;
  categories?: string;
  applyReason?: string;
}

export interface AppLog {
  id: number;
  at: string;
  who: string;
  text: string;
}

export interface Coupon {
  id: string;
  name: string;
  type: string;
  threshold: number;
  amount: number | null;
  discount: number | null;
  maxDiscount: number | null;
  scope: string;
  category: string | null;
  total: number;
  issued: number;
  used: number;
  perLimit: number;
  stackRule: string;
  startAt: string;
  endAt: string;
  status: string;
  remark: string;
  usedRate: number;
}

export interface UserCouponRow {
  id: string;
  couponId: string;
  couponName: string;
  memberId: string;
  memberName: string;
  status: string;
  gotAt: string;
  usedAt: string | null;
  orderId: string | null;
  discountAmount: number | null;
}

export interface AvailableCoupon {
  userCouponId: string;
  couponId: string;
  name: string;
  type: string;
  threshold: number;
  amount: number | null;
  discount: number | null;
  scope: string;
  category: string | null;
  endAt: string;
  usable: boolean;
  reason?: string;
}

export interface SessionUser {
  id?: string;
  account: string;
  name: string;
  role: string;
  email?: string;
  modules?: string[];
  writeScopes?: string[];
}

export interface Meta {
  categories: string[];
  brands: string[];
  channels: string[];
  expresses: string[];
  payTypes: string[];
  memberLevels: string[];
  orderStatuses: string[];
  refundTypes: string[];
  refundStatuses: string[];
  roles: { id: string; name: string; desc: string }[];
  modules: { key: string; name: string }[];
  company: Record<string, string>;
}

export interface Refs {
  meta: Meta;
  warehouses: Warehouse[];
  products: { id: string; name: string; category: string; brand: string; priceMin: number; priceMax: number; status: string }[];
  members: { id: string; nickname: string; phone: string; level: string; city: string }[];
}

export interface DashboardData {
  kpi: {
    todayGmv: number; totalGmv: number; todayOrders: number; totalOrders: number;
    avgOrder: number; payRate: number; refundRate: number; pendingShip: number;
    unpaid: number; memberCount: number; skuCount: number; productCount: number; lowStock: number;
  };
  trend: { label: string; gmv: number; orders: number }[];
  periodLabel?: string;
  category: { name: string; amount: number; qty: number }[];
  channel: Record<string, number>;
  statusDist: Record<string, number>;
  recentOrders: { id: string; memberName: string; payAmount: number; status: string; channel: string; createdAt: string }[];
  lowStock: { skuId: string; name: string; spec: string; stock: number; locked: number }[];
  logs: AppLog[];
}

export interface OrderDetail {
  order: Order;
  items: OrderItem[];
  shipment: Shipment | null;
  refunds: Refund[];
  stockLogs: StockLog[];
}

export interface ReportsData {
  trend: { label: string; gmv: number; orders: number }[];
  category: { name: string; amount: number; qty: number }[];
  topProducts: { title: string; amount: number; qty: number }[];
  channel: Record<string, number>;
  payType: Record<string, number>;
  memberLevel: Record<string, number>;
  statusDist: Record<string, number>;
  kpi: {
    gmv: number; orders: number; paidOrders: number; avgOrder: number;
    refundAmount: number; refundRate: number; payRate: number; aov: number;
  };
}
