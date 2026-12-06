package com.novamall.mall.web;

import com.novamall.mall.model.*;
import com.novamall.mall.repo.Db;
import com.novamall.mall.service.OrderService;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
public class OrderController {

    private final Db db;
    private final OrderService orderService;
    private final com.novamall.mall.service.PermissionService permission;

    public OrderController(Db db, OrderService orderService, com.novamall.mall.service.PermissionService permission) {
        this.db = db;
        this.orderService = orderService;
        this.permission = permission;
    }

    /* ---------------- 订单列表 ---------------- */
    @GetMapping("/orders")
    public Map<String, Object> orders(@RequestParam(required = false) String kw,
                                      @RequestParam(required = false) String status,
                                      @RequestParam(required = false) String channel,
                                      @RequestParam(defaultValue = "1") int page,
                                      @RequestParam(defaultValue = "10") int size,
                                      @RequestParam(defaultValue = "createdAt") String sort,
                                      @RequestParam(defaultValue = "desc") String dir) {
        List<MallOrder> list = db.all(MallOrder.class);
        /* 客服只能看到自己名下客户的订单 */
        java.util.Set<String> mine = myMemberIds();
        if (mine != null) list = list.stream().filter(o -> mine.contains(o.getMemberId())).toList();
        if (kw != null && !kw.isBlank()) {
            String k = kw.toLowerCase();
            list = list.stream().filter(o -> (o.getId() + o.getMemberName() + o.getPhone() + o.getReceiver()).toLowerCase().contains(k)).toList();
        }
        if (status != null && !status.isBlank()) list = list.stream().filter(o -> status.equals(o.getStatus())).toList();
        if (channel != null && !channel.isBlank()) list = list.stream().filter(o -> channel.equals(o.getChannel())).toList();

        Comparator<MallOrder> cmp = switch (sort) {
            case "payAmount" -> Comparator.comparing(MallOrder::getPayAmount, Comparator.nullsLast(Integer::compareTo));
            case "memberName" -> Comparator.comparing(MallOrder::getMemberName);
            default -> Comparator.comparing(MallOrder::getCreatedAt, Comparator.nullsLast(LocalDateTime::compareTo));
        };
        if ("desc".equals(dir)) cmp = cmp.reversed();
        List<MallOrder> sorted = list.stream().sorted(cmp).toList();

        int total = sorted.size();
        int from = Math.min(total, Math.max(0, (page - 1) * size));
        List<MallOrder> pageItems = sorted.subList(from, Math.min(total, from + size));

        /* 附带明细数量 */
        Map<String, Long> itemCounts = db.all(OrderItem.class).stream()
                .collect(Collectors.groupingBy(OrderItem::getOrderId, Collectors.counting()));

        List<Map<String, Object>> rows = pageItems.stream().map(o -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", o.getId());
            m.put("memberName", o.getMemberName());
            m.put("status", o.getStatus());
            m.put("payAmount", o.getPayAmount());
            m.put("itemCount", o.getItemCount());
            m.put("skuLines", itemCounts.getOrDefault(o.getId(), 0L));
            m.put("channel", o.getChannel());
            m.put("payType", o.getPayType());
            m.put("receiver", o.getReceiver());
            m.put("city", o.getAddress());
            m.put("warehouseId", o.getWarehouseId());
            m.put("createdAt", o.getCreatedAt());
            m.put("paidAt", o.getPaidAt());
            m.put("shippedAt", o.getShippedAt());
            return m;
        }).toList();

        Map<String, Object> kpi = new LinkedHashMap<>();
        All all = new All(db.all(MallOrder.class));
        kpi.put("total", all.list.size());
        kpi.put("unpaid", all.count("待支付"));
        kpi.put("pendingShip", all.count("待发货"));
        kpi.put("shipping", all.count("待收货"));
        kpi.put("finished", all.count("已完成"));
        kpi.put("refunding", all.count("退款中"));
        kpi.put("gmv", all.list.stream().filter(o -> !List.of("待支付", "已取消").contains(o.getStatus()))
                .mapToLong(o -> o.getPayAmount() == null ? 0 : o.getPayAmount()).sum());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", total);
        out.put("items", rows);
        out.put("kpi", kpi);
        return out;
    }

    private record All(List<MallOrder> list) {
        long count(String s) {
            return list.stream().filter(o -> s.equals(o.getStatus())).count();
        }
    }

    /* ---------------- 订单详情 ---------------- */
    @GetMapping("/orders/{id}")
    public Map<String, Object> order(@PathVariable String id) {
        MallOrder o = db.find(MallOrder.class, id);
        if (o == null) throw new GlobalExceptionHandler.BizException("订单不存在", 404);
        List<OrderItem> items = orderService.items(id);
        List<Map<String, Object>> lines = items.stream().map(it -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", it.getId());
            m.put("skuId", it.getSkuId());
            m.put("title", it.getTitle());
            m.put("spec", it.getSpec());
            m.put("price", it.getPrice());
            m.put("qty", it.getQty());
            m.put("amount", it.getAmount());
            m.put("refundStatus", it.getRefundStatus());
            return m;
        }).toList();
        List<Shipment> ships = db.query("select s from Shipment s where s.orderId = :o", Shipment.class, Map.of("o", id));
        List<Refund> refunds = db.query("select r from Refund r where r.orderId = :o", Refund.class, Map.of("o", id));
        List<StockLog> logs = db.query("select l from StockLog l where l.orderNo = :o order by l.id", StockLog.class, Map.of("o", id));

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("order", o);
        m.put("items", lines);
        m.put("shipment", ships.isEmpty() ? null : ships.get(0));
        m.put("refunds", refunds);
        m.put("stockLogs", logs);
        return m;
    }

    /* ---------------- 下单 ---------------- */
    @PostMapping("/orders")
    public MallOrder create(@RequestBody OrderService.CreateOrderReq req) {
        return orderService.create(req);
    }

    /* ---------------- 状态流转 ---------------- */
    @PostMapping("/orders/{id}/pay")
    public MallOrder pay(@PathVariable String id, @RequestBody(required = false) Map<String, String> body) {
        return orderService.pay(id, body == null ? null : body.get("payType"));
    }

    @PostMapping("/orders/{id}/ship")
    public MallOrder ship(@PathVariable String id, @RequestBody(required = false) Map<String, String> body) {
        return orderService.ship(id, body == null ? null : body.get("express"), body == null ? null : body.get("waybill"));
    }

    @PostMapping("/orders/{id}/receive")
    public MallOrder receive(@PathVariable String id) {
        return orderService.receive(id);
    }

    @PostMapping("/orders/{id}/cancel")
    public MallOrder cancel(@PathVariable String id, @RequestBody(required = false) Map<String, String> body) {
        return orderService.cancel(id, body == null ? null : body.get("reason"));
    }

    @PostMapping("/orders/batch-ship")
    @Transactional
    public Map<String, Object> batchShip(@RequestBody Map<String, List<String>> body) {
        List<String> ids = body.getOrDefault("ids", List.of());
        List<String> ok = new ArrayList<>();
        List<String> fail = new ArrayList<>();
        for (String id : ids) {
            try {
                orderService.ship(id, body.getOrDefault("express", List.of("顺丰速运")).isEmpty()
                        ? "顺丰速运" : body.getOrDefault("express", List.of("顺丰速运")).get(0), null);
                ok.add(id);
            } catch (Exception e) {
                fail.add(id + "：" + e.getMessage());
            }
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("ok", ok.size());
        m.put("fail", fail);
        return m;
    }

    /* ---------------- 售后 ---------------- */
    @GetMapping("/refunds")
    public Map<String, Object> refunds(@RequestParam(required = false) String status,
                                       @RequestParam(defaultValue = "1") int page,
                                       @RequestParam(defaultValue = "10") int size) {
        List<Refund> list = db.all(Refund.class);
        /* 数据级隔离：客服只能看到分配给自己或尚未分配的售后单 */
        list = list.stream().filter(r -> permission.canSeeRefund(r.getAssignee())).toList();
        if (status != null && !status.isBlank()) list = list.stream().filter(r -> status.equals(r.getStatus())).toList();
        list = list.stream().sorted(Comparator.comparing(Refund::getCreatedAt, Comparator.nullsLast(LocalDateTime::compareTo)).reversed()).toList();
        int total = list.size();
        int from = Math.min(total, Math.max(0, (page - 1) * size));

        /* KPI 也按可见范围统计，避免"表格 35 条、合计 50"的穿帮 */
        List<Refund> visible = db.all(Refund.class).stream()
                .filter(r -> permission.canSeeRefund(r.getAssignee())).toList();
        Map<String, Object> kpi = new LinkedHashMap<>();
        kpi.put("pending", visible.stream().filter(r -> "待审核".equals(r.getStatus())).count());
        kpi.put("refunded", visible.stream().filter(r -> "已退款".equals(r.getStatus())).count());
        kpi.put("amount", visible.stream().mapToInt(r -> r.getAmount() == null ? 0 : r.getAmount()).sum());
        kpi.put("total", visible.size());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", total);
        out.put("items", list.subList(from, Math.min(total, from + size)));
        out.put("kpi", kpi);
        out.put("dataScope", permission.dataScopeHint());
        return out;
    }

    /** 客服领取售后单 */
    @PostMapping("/refunds/{id}/claim")
    @Transactional
    public Refund claim(@PathVariable String id) {
        Refund r = db.find(Refund.class, id);
        if (r == null) throw new GlobalExceptionHandler.BizException("售后单不存在", 404);
        if (r.getAssignee() != null && !r.getAssignee().isBlank()
                && !r.getAssignee().equals(com.novamall.mall.security.AuthContext.get().account())) {
            throw new GlobalExceptionHandler.BizException("该售后单已被 " + r.getAssigneeName() + " 领取");
        }
        r.setAssignee(com.novamall.mall.security.AuthContext.get().account());
        r.setAssigneeName(com.novamall.mall.security.AuthContext.name());
        db.save(r);
        db.save(new AppLog(java.time.LocalDateTime.now(), com.novamall.mall.security.AuthContext.name(),
                "领取售后单 " + r.getId()));
        return r;
    }

    @PostMapping("/orders/{id}/refund")
    public Refund applyRefund(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return orderService.applyRefund(id, (String) body.get("type"), (String) body.get("reason"),
                body.get("amount") == null ? null : Integer.parseInt(String.valueOf(body.get("amount"))));
    }

    @PostMapping("/refunds/{id}/handle")
    public Refund handle(@PathVariable String id, @RequestBody Map<String, String> body) {
        return orderService.handleRefund(id, body.getOrDefault("action", "approve"), body.get("remark"));
    }

    /* ---------------- 发货单 ---------------- */
    @GetMapping("/shipments")
    public List<Shipment> shipments() {
        return db.all(Shipment.class).stream()
                .sorted(Comparator.comparing(Shipment::getShippedAt, Comparator.nullsLast(LocalDateTime::compareTo)).reversed())
                .limit(50).toList();
    }

    /* ---------------- 会员 ---------------- */
    @GetMapping("/members")
    public Dto.Page<Member> members(@RequestParam(required = false) String kw,
                                    @RequestParam(required = false) String level,
                                    @RequestParam(defaultValue = "1") int page,
                                    @RequestParam(defaultValue = "10") int size) {
        List<Member> list = db.all(Member.class);
        /* 客服只能看到自己负责的会员 */
        java.util.Set<String> mineIds = myMemberIds();
        if (mineIds != null) list = list.stream().filter(m -> mineIds.contains(m.getId())).toList();
        if (kw != null && !kw.isBlank()) {
            String k = kw.toLowerCase();
            list = list.stream().filter(m -> (m.getNickname() + m.getPhone() + m.getId()).toLowerCase().contains(k)).toList();
        }
        if (level != null && !level.isBlank()) list = list.stream().filter(m -> level.equals(m.getLevel())).toList();
        list = list.stream().sorted(Comparator.comparing(Member::getTotalAmount, Comparator.nullsLast(Integer::compareTo)).reversed()).toList();
        int total = list.size();
        int from = Math.min(total, Math.max(0, (page - 1) * size));
        return new Dto.Page<>(total, list.subList(from, Math.min(total, from + size)));
    }

    /**
     * 当前登录人若是客服，返回其负责的会员 ID 集合；其他角色返回 null（不限制）。
     */
    private java.util.Set<String> myMemberIds() {
        if (!"cs".equals(com.novamall.mall.security.AuthContext.get().role())) return null;
        String acc = com.novamall.mall.security.AuthContext.get().account();
        return db.all(Member.class).stream()
                .filter(m -> acc.equals(m.getServiceAgent()))
                .map(Member::getId)
                .collect(java.util.stream.Collectors.toSet());
    }

    /** 会员成长规则与分布 */
    @GetMapping("/members/levels")
    public Map<String, Object> memberLevels() {
        List<Member> all = db.all(Member.class);
        Map<String, Long> dist = all.stream().collect(Collectors.groupingBy(
                m -> m.getLevel() == null ? "普通" : m.getLevel(), LinkedHashMap::new, Collectors.counting()));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("levels", com.novamall.mall.service.MemberLevelService.LEVELS);
        out.put("dist", dist);
        out.put("total", all.size());
        return out;
    }
}
