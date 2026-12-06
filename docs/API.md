# NovaMall 交易中台 · API 文档

- **Base URL**：`http://127.0.0.1:18081`
- **鉴权**：除登录与健康检查外，所有接口需 `Authorization: Bearer <token>`
- **授权**：按角色做模块级 + 操作级校验，越权返回 **403**（见文末「权限矩阵」）
- **金额单位**：全部为**分**（`payAmount: 1898` 表示 ¥18.98），前端负责换算
- **时间格式**：ISO-8601 本地时间，如 `2026-10-01T01:14:00`
- **错误响应**：`{ "error": "库存不足：iPhone 15 Pro 256G 容量:128G（剩余 0）", "ok": false }`，HTTP 400/401/403/404

---

## 0. 权限矩阵（服务端强制）

| 角色 | 可读模块 | 可写范围 |
|---|---|---|
| `admin` | 全部 | 全部 |
| `ops` | 看板/商品/库存/订单/发货/售后/营销/会员/报表 | 商品、库存、订单、发货、售后、营销 |
| `cs` | 看板/订单/售后/会员 | 仅售后审核 |
| `finance` | 看板/订单/售后/财务/报表 | 仅售后审核 |
| `viewer` | 看板/报表 | 无（GET 之外一律 403） |

越权响应示例：

```json
{ "error": "当前角色（cs）无权访问「商品中心」", "ok": false, "code": "FORBIDDEN" }
```

```bash
# 用客服账号访问商品接口
curl -i http://127.0.0.1:18081/api/products -H "Authorization: Bearer $CS_TOKEN"
# HTTP/1.1 403
```

---

## 1. 认证

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/auth/login` | 登录，body `{account, password}`，返回 `{token, user, expiresIn}` |
| GET | `/api/auth/me` | 当前登录人 |
| POST | `/api/auth/register` | **员工账号申请**（免鉴权），创建后状态为「待审批」，不能登录 |
| POST | `/api/auth/member-register` | **会员自助注册**（免鉴权），手机号唯一，注册即发新人券 |
| POST | `/api/auth/member-login` | 会员登录（手机号 + 密码） |
| GET | `/api/auth/demo-accounts` | 演示账号列表（免鉴权） |
| GET | `/api/ping` `/api/health` | 健康检查（免鉴权） |

```bash
curl -X POST http://127.0.0.1:18081/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"account":"admin","password":"123456"}'
```

---

## 2. 元数据

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/refs` | 类目 / 品牌 / 渠道 / 快递 / 订单状态 / 售后类型 / 角色 / 模块 + 商品与会员简表 |

---

## 3. 经营看板

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/dashboard` | `kpi` / `trend`(经营周期逐日) / `category` / `channel` / `statusDist` / `recentOrders` / `lowStock` / `logs` |

---

## 4. 商品与库存

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/products` | 分页：`kw` `category` `status` `page` `size` `sort` `dir` |
| GET | `/api/products/{id}` | 商品详情 + SKU 列表 + 总库存 |
| POST | `/api/products` | 新增商品（可同时提交 `skus[]`） |
| PUT | `/api/products/{id}` | 编辑商品 |
| PATCH | `/api/products/{id}/status` | 上下架，body `{status}` |
| GET | `/api/skus` | SKU 分页：`kw` `productId` `low=1` `page` `size`，返回 `summary` |
| PATCH | `/api/skus/{id}/stock` | 补货 / 盘点，body `{action:"in"\|"out", qty}` |
| GET | `/api/stock-logs` | 库存流水：`skuId` `limit` |
| GET | `/api/warehouses` | 仓库列表与容量 |

---

## 5. 订单（核心）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/orders` | 分页：`kw`（订单号/买家/手机）`status` `channel` `sort` `dir`，返回 `kpi` |
| GET | `/api/orders/{id}` | 详情：`order` / `items` / `shipment` / `refunds` / `stockLogs` |
| POST | `/api/orders` | **下单**（幂等） |
| POST | `/api/orders/{id}/pay` | 支付：`待支付 → 待发货`，释放锁定库存 |
| POST | `/api/orders/{id}/ship` | 发货：`待发货 → 待收货`，body `{express, waybill?}` |
| POST | `/api/orders/{id}/receive` | 签收：`待收货 → 已完成`，累加会员积分 |
| POST | `/api/orders/{id}/cancel` | 取消：`待支付 → 已取消`，释放库存 |
| POST | `/api/orders/batch-ship` | 批量发货，body `{ids:[], express:["顺丰速运"]}` |
| POST | `/api/orders/{id}/refund` | 申请售后，body `{type, reason, amount?}` |

**下单请求体**

```json
{
  "memberId": "M30001",
  "clientToken": "ui-1733012345678",
  "channel": "App",
  "receiver": "张三", "phone": "138****", "address": "北京市朝阳区",
  "items": [ { "skuId": "S20001", "qty": 2 } ]
}
```

**幂等说明**：同一 `clientToken` 重复提交，返回**同一张订单**，不会重复扣库存。

**状态机**

```
待支付 ──pay──> 待发货 ──ship──> 待收货 ──receive──> 已完成
   │                │                │
   └─cancel─> 已取消  └────refund────┴──> 退款中 ──approve──> 已退款
```

非法流转会返回 400，例如对 `待支付` 订单调用 `/ship`：
`订单当前状态为「待支付」，无法执行「发货」操作`

---

## 6. 售后

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/refunds` | 分页：`status`，返回 `kpi`（待审核/已退款/金额/总数） |
| POST | `/api/refunds/{id}/handle` | 审核，body `{action:"approve"\|"reject", remark}` |

- `approve`：订单置 `已退款`，**库存逆向回补**，写流水
- `reject`：订单回到发货前状态，库存不变

---

## 6.5 C 端商城（会员令牌 `role=member`）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/shop/login` | 会员登录（免鉴权），返回 member token |
| GET | `/api/shop/products` | 在售商品 + 可售 SKU |
| GET | `/api/shop/categories` | 类目 |
| GET | `/api/shop/me` | 我的信息 + 券/订单数 |
| GET | `/api/shop/coupons` | 我的券 |
| GET | `/api/shop/orders` | 我的订单（含明细） |
| GET | `/api/shop/addresses` | 我的收货地址 |
| POST | `/api/shop/addresses` | 新增地址（首个自动设为默认） |
| PATCH | `/api/shop/addresses/{id}/default` | 设为默认 |
| DELETE | `/api/shop/addresses/{id}` | 删除地址 |
| POST | `/api/shop/orders` | 下单（会员与地址均强制取自当前登录态） |
| POST | `/api/shop/orders/{id}/pay` | 支付 |
| POST | `/api/shop/orders/{id}/receive` | 确认收货 |
| POST | `/api/shop/orders/{id}/refund` | 申请售后 |

> 会员令牌只能访问 `/api/shop/**`，访问后台接口一律 403。

## 6.6 买卖家聊天

会员侧（会员令牌）：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/shop/chat` | 获取/创建我的会话（含欢迎语） |
| POST | `/api/shop/chat/send` | 发送消息 `{content}` |
| GET | `/api/shop/chat/messages` | 拉新消息 `?after=<lastId>`（轮询） |

客服侧（后台角色，需 `chat` 模块）：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/chat/conversations` | 会话列表（含未读数） |
| GET | `/api/chat/messages` | 会话消息 `?conversationId=&after=` |
| POST | `/api/chat/send` | 回复 `{conversationId, content}` |
| POST | `/api/chat/claim` | 接入会话 |
| POST | `/api/chat/close` | 结束会话 |
| GET | `/api/chat/summary` | 未读汇总 |
## 7. 履约 / 会员 / 财务 / 报表

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/shipments` | 最近 50 条发货单 |
| GET | `/api/members` | 会员分页：`kw` `level`，按累计消费倒序 |
| GET | `/api/reports/overview?days=62` | 趋势 / 品类 / Top 商品 / 渠道 / 支付方式 / 会员等级 / KPI |
| GET | `/api/logs?limit=40` | 操作日志 |
| GET | `/api/users` | 后台账号（含待审批） |
| POST | `/api/users` | 新增账号 |
| PATCH | `/api/users/{id}` | 改角色 / 启停 |

---

## 8. 快速验证脚本

```bash
BASE=http://127.0.0.1:18081
TOKEN=$(curl -s -X POST $BASE/api/auth/login -H "Content-Type: application/json" \
  -d '{"account":"admin","password":"123456"}' | jq -r .token)

# 看板
curl -s $BASE/api/dashboard -H "Authorization: Bearer $TOKEN" | jq '.kpi'

# 下单（幂等）
curl -s -X POST $BASE/api/orders -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"memberId":"M30001","clientToken":"demo-1","channel":"App",
       "items":[{"skuId":"S20001","qty":2}]}' | jq '.id, .payAmount'

# 支付 → 发货 → 签收
curl -s -X POST $BASE/api/orders/<ORDER_ID>/pay -H "Authorization: Bearer $TOKEN"
curl -s -X POST $BASE/api/orders/<ORDER_ID>/ship -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"express":"顺丰速运"}'
curl -s -X POST $BASE/api/orders/<ORDER_ID>/receive -H "Authorization: Bearer $TOKEN"
```

---

## 9. 关键约束（排错先看这里）

| 现象 | 原因 |
|---|---|
| 401 登录已过期 | token 12 小时有效，重新登录 |
| 400 库存不足 | 库存扣减是条件更新，`stock < qty` 直接拒绝 |
| 400 无法执行「发货」操作 | 状态机拦截，先确认订单当前状态 |
| 400 该售后单已处理 | 售后单只能审核一次 |
| 空数据 | 删掉 `server/data` 目录重启即可重新生成演示数据 |
