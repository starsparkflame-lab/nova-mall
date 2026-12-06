package com.novamall.mall.service;

import com.novamall.mall.model.*;
import com.novamall.mall.repo.Db;
import com.novamall.mall.security.AuthContext;
import com.novamall.mall.web.GlobalExceptionHandler.BizException;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * 交易核心服务：下单 / 支付 / 发货 / 签收 / 取消 / 退款。
 *
 * 三个关键设计：
 * 1. 防超卖：库存扣减走「条件更新」（stock >= qty 才更新），由数据库保证原子性，避免并发超卖。
 * 2. 幂等下单：客户端携带 clientToken，重复提交直接返回已创建的订单。
 * 3. 状态机流转：非法流转一律拒绝，所有库存变动都写流水，可完整追溯。
 */
@Service
public class OrderService {

    private static final DateTimeFormatter DF = DateTimeFormatter.ofPattern("yyyyMMdd");
    private static final int PAY_TIMEOUT_MINUTES = 30;

    private final Db db;
    private final CouponService couponService;
    private final MemberLevelService memberLevelService;

    public OrderService(Db db, CouponService couponService, MemberLevelService memberLevelService) {
        this.db = db;
        this.couponService = couponService;
        this.memberLevelService = memberLevelService;
    }

    public record OrderLine(String skuId, Integer qty) {
    }

    public record CreateOrderReq(String memberId, List<OrderLine> items, String clientToken,
                                 String receiver, String phone, String address, String channel, String remark,
                                 List<String> couponIds, String addressId, Integer usePoints) {
    }

    /* ============================ 下单 ============================ */
    @Transactional
    public MallOrder create(CreateOrderReq req) {
        if (req.items() == null || req.items().isEmpty()) throw new BizException("请至少选择一件商品");

        /* 1. 幂等：同一 token 重复提交返回原订单 */
        if (req.clientToken() != null && !req.clientToken().isBlank()) {
            List<MallOrder> dup = db.query("select o from MallOrder o where o.clientToken = :t",
                    MallOrder.class, Map.of("t", req.clientToken()));
            if (!dup.isEmpty()) return dup.get(0);
        }

        Member member = db.find(Member.class, req.memberId());
        if (member == null) throw new BizException("会员不存在");
        if ("冻结".equals(member.getStatus())) throw new BizException("该会员账号已被冻结，无法下单");

        EntityManager em = db.em();
        int total = 0;
        int count = 0;
        Map<String, Sku> skuMap = new LinkedHashMap<>();
        Map<String, Integer> qtyMap = new LinkedHashMap<>();
        Map<String, Integer> categoryAmount = new LinkedHashMap<>();

        /* 第一步：校验 SKU 并汇总金额（此时不动库存，避免规则失败造成脏扣减） */
        for (OrderLine line : req.items()) {
            int qty = line.qty() == null || line.qty() <= 0 ? 1 : line.qty();
            Sku sku = db.find(Sku.class, line.skuId());
            if (sku == null) throw new BizException("SKU 不存在：" + line.skuId());
            if (!"正常".equals(sku.getStatus())) throw new BizException("该规格已下架：" + sku.getCode());

            total += sku.getPrice() * qty;
            count += qty;
            skuMap.put(sku.getId(), sku);
            qtyMap.merge(sku.getId(), qty, Integer::sum);
            Product prod = db.find(Product.class, sku.getProductId());
            if (prod != null && prod.getCategory() != null) {
                categoryAmount.merge(prod.getCategory(), sku.getPrice() * qty, Integer::sum);
            }
        }

        int freight = memberLevelService.freeShipping(member.getLevel())
                ? 0 : (total >= 9900 ? 0 : 800);  // 钻石免运费；其他满 99 包邮

        /* 会员等级折扣：黄金 95 折、钻石 9 折（真正计入金额） */
        int rate = memberLevelService.discountRate(member.getLevel());
        int memberDiscount = total - (int) ((long) total * rate / 100);

        /* 优惠券规则引擎 */
        CouponService.ApplyResult couponPlan = couponService.plan(member.getId(), req.couponIds(), total, categoryAmount);
        int couponDiscount = couponPlan.discount();

        /* 积分抵扣：1 积分 = 1 分，最多抵订单金额的一半 */
        int pointsBalance = member.getPoints() == null ? 0 : member.getPoints();
        int wantPoints = req.usePoints() == null ? 0 : Math.max(0, req.usePoints());
        int pointsCap = (int) ((long) total * 50 / 100);
        int pointsUsed = Math.min(Math.min(wantPoints, pointsBalance), pointsCap);

        int discount = memberDiscount + couponDiscount + pointsUsed;
        discount = Math.min(discount, Math.max(0, total - 1));
        int payAmount = Math.max(1, total + freight - discount);
        for (Map.Entry<String, Integer> e : qtyMap.entrySet()) {
            int qty = e.getValue();
            int affected = em.createQuery(
                            "update Sku s set s.stock = s.stock - :qty, s.locked = s.locked + :qty " +
                                    "where s.id = :id and s.stock >= :qty")
                    .setParameter("qty", qty)
                    .setParameter("id", e.getKey())
                    .executeUpdate();
            if (affected == 0) {
                Sku sku = skuMap.get(e.getKey());
                Product p = sku == null ? null : db.find(Product.class, sku.getProductId());
                throw new BizException("库存不足：" + (p == null ? e.getKey() : p.getName())
                        + "（剩余 " + (sku == null ? 0 : sku.getStock()) + "）");
            }
            Sku sku = skuMap.get(e.getKey());
            int before = sku == null || sku.getStock() == null ? 0 : sku.getStock();
            em.flush();
            em.clear();
            db.save(new StockLog(e.getKey(), sku == null ? e.getKey() : label(sku), "锁定", qty, before, before - qty,
                    null, AuthContext.name(), "下单锁定库存"));
        }

        MallOrder o = new MallOrder();
        o.setId(nextOrderNo(em));
        o.setMemberId(member.getId());
        o.setMemberName(member.getNickname());
        o.setStatus("待支付");
        o.setTotalAmount(total);
        o.setFreight(freight);
        o.setDiscount(discount);
        o.setCouponAmount(couponDiscount);
        o.setPointsUsed(pointsUsed);
        o.setPointsDiscount(pointsUsed);
        o.setCouponIds(couponPlan.userCouponIds().isEmpty() ? null : String.join(",", couponPlan.userCouponIds()));
        o.setPayAmount(payAmount);
        o.setItemCount(count);
        o.setReceiver(req.receiver() == null || req.receiver().isBlank() ? member.getNickname() : req.receiver());
        o.setPhone(req.phone() == null || req.phone().isBlank() ? member.getPhone() : req.phone());
        o.setAddress(req.address() == null || req.address().isBlank() ? member.getCity() + " 默认收货地址" : req.address());
        o.setWarehouseId(pickWarehouse());
        o.setChannel(req.channel() == null ? "App" : req.channel());
        o.setCreatedAt(LocalDateTime.now());
        o.setClientToken(req.clientToken());
        o.setRemark(req.remark());
        db.save(o);

        /* 明细快照 */
        for (Map.Entry<String, Sku> e : skuMap.entrySet()) {
            Sku sku = e.getValue();
            Product p = db.find(Product.class, sku.getProductId());
            int qty = qtyMap.get(sku.getId());
            OrderItem it = new OrderItem();
            it.setOrderId(o.getId());
            it.setSkuId(sku.getId());
            it.setProductId(sku.getProductId());
            it.setTitle(p == null ? "商品" : p.getName());
            it.setSpec(sku.getSpec());
            it.setPrice(sku.getPrice());
            it.setQty(qty);
            it.setAmount(sku.getPrice() * qty);
            it.setRefundStatus("无");
            db.save(it);
        }

        /* 回填流水上的订单号 */
        List<StockLog> logs = db.query("select l from StockLog l where l.orderNo is null and l.bizType = '锁定' and l.operator = :op",
                StockLog.class, Map.of("op", AuthContext.name()));
        logs.forEach(l -> {
            l.setOrderNo(o.getId());
            db.save(l);
        });

        log("创建订单 " + o.getId() + "（" + member.getNickname() + " · ¥" + yuan(o.getPayAmount()) + "）"
                + (couponDiscount > 0 ? "，用券 " + String.join("/", couponPlan.names()) + " 抵扣 ¥" + yuan(couponDiscount) : ""));

        /* 核销优惠券 */
        if (!couponPlan.userCouponIds().isEmpty()) {
            couponService.consume(couponPlan.userCouponIds(), o.getId(), couponDiscount);
        }

        /* 扣减积分抵扣部分 */
        if (pointsUsed > 0) {
            Member payer = db.find(Member.class, member.getId());
            if (payer != null) {
                payer.setPoints(Math.max(0, (payer.getPoints() == null ? 0 : payer.getPoints()) - pointsUsed));
                db.save(payer);
            }
        }
        return o;
    }

    /* ============================ 支付 ============================ */
    @Transactional
    public MallOrder pay(String orderId, String payType) {
        MallOrder o = mustGet(orderId);
        assertStatus(o, "待支付", "支付");
        o.setStatus("待发货");
        o.setPayType(payType == null ? "微信支付" : payType);
        o.setPaidAt(LocalDateTime.now());
        db.save(o);

        /* 支付成功：锁定库存转为实际出库 */
        for (OrderItem it : items(orderId)) {
            Sku sku = db.find(Sku.class, it.getSkuId());
            if (sku == null) continue;
            int before = sku.getLocked();
            sku.setLocked(Math.max(0, before - it.getQty()));
            db.save(sku);
            db.save(new StockLog(sku.getId(), label(sku), "出库扣减", it.getQty(), before, before - it.getQty(),
                    orderId, AuthContext.name(), "支付成功，锁定转出库"));
        }
        /* 支付成功 = 计入会员累计消费，跨档自动升级 */
        Member payer = db.find(Member.class, o.getMemberId());
        String upgraded = memberLevelService.addConsumption(payer, o.getPayAmount() == null ? 0 : o.getPayAmount());

        log("订单 " + orderId + " 支付成功（" + o.getPayType() + "）"
                + (upgraded != null ? "，会员升级为 " + upgraded : ""));
        return o;
    }

    /* ============================ 发货 ============================ */
    @Transactional
    public MallOrder ship(String orderId, String express, String waybill) {
        MallOrder o = mustGet(orderId);
        assertStatus(o, "待发货", "发货");
        o.setStatus("待收货");
        o.setShippedAt(LocalDateTime.now());
        db.save(o);

        Shipment sh = new Shipment();
        sh.setId("SH" + System.currentTimeMillis() % 100000000L);
        sh.setOrderId(orderId);
        sh.setExpress(express == null ? "顺丰速运" : express);
        sh.setWaybill(waybill == null || waybill.isBlank()
                ? String.valueOf(700000000000L + new Random().nextInt(99999999)) : waybill);
        sh.setWarehouseId(o.getWarehouseId());
        sh.setStatus("运输中");
        sh.setOperator(AuthContext.name());
        sh.setShippedAt(LocalDateTime.now());
        db.save(sh);
        log("订单 " + orderId + " 已发货（" + sh.getExpress() + " " + sh.getWaybill() + "）");
        return o;
    }

    /* ============================ 签收 ============================ */
    @Transactional
    public MallOrder receive(String orderId) {
        MallOrder o = mustGet(orderId);
        assertStatus(o, "待收货", "签收");
        o.setStatus("已完成");
        o.setFinishedAt(LocalDateTime.now());
        db.save(o);
        db.query("select s from Shipment s where s.orderId = :o", Shipment.class, Map.of("o", orderId))
                .forEach(s -> {
                    s.setStatus("已签收");
                    s.setReceivedAt(LocalDateTime.now());
                    db.save(s);
                });
        Member m = db.find(Member.class, o.getMemberId());
        if (m != null) {
            m.setPoints(m.getPoints() + o.getPayAmount() / 100);
            db.save(m);
        }
        log("订单 " + orderId + " 已签收完成");
        return o;
    }

    /* ============================ 取消 ============================ */
    @Transactional
    public MallOrder cancel(String orderId, String reason) {
        MallOrder o = mustGet(orderId);
        assertStatus(o, "待支付", "取消");
        o.setStatus("已取消");
        o.setClosedAt(LocalDateTime.now());
        o.setRemark((o.getRemark() == null ? "" : o.getRemark() + " / ") + "取消原因：" + (reason == null ? "用户主动取消" : reason));
        db.save(o);

        /* 释放锁定库存 */
        for (OrderItem it : items(orderId)) {
            Sku sku = db.find(Sku.class, it.getSkuId());
            if (sku == null) continue;
            int before = sku.getStock();
            sku.setStock(before + it.getQty());
            sku.setLocked(Math.max(0, sku.getLocked() - it.getQty()));
            db.save(sku);
            db.save(new StockLog(sku.getId(), label(sku), "释放", it.getQty(), before, before + it.getQty(),
                    orderId, AuthContext.name(), "取消订单释放库存"));
        }
        log("订单 " + orderId + " 已取消，库存已释放");

        /* 退回优惠券，可再次使用 */
        couponService.rollback(orderId);

        /* 退回积分 */
        if (o.getPointsUsed() != null && o.getPointsUsed() > 0) {
            Member payer = db.find(Member.class, o.getMemberId());
            if (payer != null) {
                payer.setPoints((payer.getPoints() == null ? 0 : payer.getPoints()) + o.getPointsUsed());
                db.save(payer);
            }
        }
        return o;
    }

    /* ============================ 售后 ============================ */
    @Transactional
    public Refund applyRefund(String orderId, String type, String reason, Integer amount) {
        MallOrder o = mustGet(orderId);
        if (List.of("待支付", "已取消", "已退款").contains(o.getStatus())) {
            throw new BizException("当前订单状态不支持申请售后");
        }
        List<OrderItem> its = items(orderId);
        if (its.isEmpty()) throw new BizException("订单没有可售后商品");
        OrderItem it = its.get(0);

        Refund r = new Refund();
        r.setId("RF" + System.currentTimeMillis() % 100000000L);
        r.setOrderId(orderId);
        r.setItemId(it.getId());
        r.setMemberName(o.getMemberName());
        r.setRefundType(type == null ? "仅退款" : type);
        r.setAmount(amount == null ? it.getAmount() : amount);
        r.setReason(reason == null ? "用户申请售后" : reason);
        r.setStatus("待审核");
        r.setCreatedAt(LocalDateTime.now());
        db.save(r);

        o.setStatus("退款中");
        db.save(o);
        it.setRefundStatus("退款中");
        db.save(it);
        log("订单 " + orderId + " 提交售后申请（" + r.getRefundType() + " ¥" + yuan(r.getAmount()) + "）");
        return r;
    }

    @Transactional
    public Refund handleRefund(String refundId, String action, String remark) {
        Refund r = db.find(Refund.class, refundId);
        if (r == null) throw new BizException("售后单不存在");
        if (!"待审核".equals(r.getStatus())) throw new BizException("该售后单已处理");
        MallOrder o = mustGet(r.getOrderId());

        if ("reject".equals(action)) {
            r.setStatus("已拒绝");
            r.setRemark(remark);
            r.setHandledAt(LocalDateTime.now());
            r.setOperator(AuthContext.name());
            db.save(r);
            o.setStatus(o.getPaidAt() == null ? "已取消" : (o.getShippedAt() == null ? "待发货" : "待收货"));
            db.save(o);
            OrderItem it = r.getItemId() == null ? null : db.em().find(OrderItem.class, r.getItemId());
            if (it != null) {
                it.setRefundStatus("已拒绝");
                db.save(it);
            }
            log("售后单 " + refundId + " 已拒绝：" + (remark == null ? "" : remark));
            return r;
        }

        r.setStatus("已退款");
        r.setRemark(remark);
        r.setHandledAt(LocalDateTime.now());
        r.setOperator(AuthContext.name());
        db.save(r);
        o.setStatus("已退款");
        o.setFinishedAt(LocalDateTime.now());
        db.save(o);

        /* 逆向库存：退款回补 */
        for (OrderItem it : items(r.getOrderId())) {
            Sku sku = db.find(Sku.class, it.getSkuId());
            if (sku == null) continue;
            int before = sku.getStock();
            sku.setStock(before + it.getQty());
            db.save(sku);
            db.save(new StockLog(sku.getId(), label(sku), "退款回补", it.getQty(), before, before + it.getQty(),
                    r.getOrderId(), AuthContext.name(), "售后退款回补库存"));
            it.setRefundStatus("已退款");
            db.save(it);
        }
        Member payer = db.find(Member.class, o.getMemberId());
        memberLevelService.reduceConsumption(payer, r.getAmount() == null ? 0 : r.getAmount());

        log("售后单 " + refundId + " 退款完成，库存已回补");
        return r;
    }

    /* ============================ 定时关单 ============================ */
    @Scheduled(initialDelay = 600_000, fixedDelay = 600_000)
    @Transactional
    public void closeTimeoutOrders() {
        LocalDateTime deadline = LocalDateTime.now().minusMinutes(PAY_TIMEOUT_MINUTES);
        List<MallOrder> list = db.query("select o from MallOrder o where o.status = '待支付' and o.createdAt < :d",
                MallOrder.class, Map.of("d", deadline));
        for (MallOrder o : list) {
            try {
                cancel(o.getId(), "超时未支付，系统自动关闭");
            } catch (Exception ignored) {
            }
        }
        if (!list.isEmpty()) System.out.println("[job] 自动关闭超时订单 " + list.size() + " 笔");
    }

    /* ============================ 工具 ============================ */
    public List<OrderItem> items(String orderId) {
        return db.query("select i from OrderItem i where i.orderId = :o", OrderItem.class, Map.of("o", orderId));
    }

    private MallOrder mustGet(String id) {
        MallOrder o = db.find(MallOrder.class, id);
        if (o == null) throw new BizException("订单不存在：" + id);
        return o;
    }

    private void assertStatus(MallOrder o, String expect, String action) {
        if (!expect.equals(o.getStatus())) {
            throw new BizException("订单当前状态为「" + o.getStatus() + "」，无法执行「" + action + "」操作");
        }
    }

    private String nextOrderNo(EntityManager em) {
        String day = LocalDateTime.now().format(DF);
        Long n = em.createQuery("select count(o) from MallOrder o where o.id like :p", Long.class)
                .setParameter("p", "NM" + day + "%")
                .getSingleResult();
        return "NM" + day + String.format("%06d", (n == null ? 0 : n) + 1);
    }

    private String pickWarehouse() {
        List<Warehouse> list = db.all(Warehouse.class);
        return list.isEmpty() ? "W01" : list.get(new Random().nextInt(list.size())).getId();
    }

    private String label(Sku s) {
        Product p = db.find(Product.class, s.getProductId());
        return (p == null ? "商品" : p.getName()) + " " + s.getSpec();
    }

    private String yuan(Integer fen) {
        return String.format("%.2f", (fen == null ? 0 : fen) / 100.0);
    }

    private void log(String text) {
        db.save(new AppLog(LocalDateTime.now(), AuthContext.name(), text));
    }
}
