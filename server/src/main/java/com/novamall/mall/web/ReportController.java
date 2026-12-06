package com.novamall.mall.web;

import com.novamall.mall.model.*;
import com.novamall.mall.repo.Db;
import com.novamall.mall.service.Sha;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
public class ReportController {

    private final Db db;
    private final com.novamall.mall.service.PermissionService permission;

    public ReportController(Db db, com.novamall.mall.service.PermissionService permission) {
        this.db = db;
        this.permission = permission;
    }

    /* ---------------- 元数据 ---------------- */
    @GetMapping("/refs")
    public Map<String, Object> refs() {
        Map<String, Object> meta = new LinkedHashMap<>();
        List<Product> products = db.all(Product.class);
        /* 数据级隔离：下拉与筛选也只暴露授权范围内的类目 */
        java.util.Set<String> myCats = permission.myCategories();
        if (myCats != null) products = products.stream().filter(p -> myCats.contains(p.getCategory())).toList();
        /* 过滤空值：脏数据不应让整个下拉接口 500 */
        meta.put("categories", products.stream().map(Product::getCategory)
                .filter(java.util.Objects::nonNull).distinct().sorted().toList());
        meta.put("brands", products.stream().map(Product::getBrand)
                .filter(java.util.Objects::nonNull).distinct().sorted().toList());
        meta.put("channels", List.of("App", "微信小程序", "H5", "抖音直播间", "线下门店", "天猫旗舰店"));
        meta.put("expresses", List.of("顺丰速运", "京东物流", "中通快递", "圆通速递", "韵达快递"));
        meta.put("payTypes", List.of("微信支付", "支付宝", "银行卡", "花呗分期", "余额"));
        meta.put("memberLevels", List.of("普通", "白银", "黄金", "钻石"));
        meta.put("orderStatuses", List.of("待支付", "待发货", "待收货", "已完成", "已取消", "退款中", "已退款"));
        meta.put("refundTypes", List.of("仅退款", "退货退款", "换货"));
        meta.put("refundStatuses", List.of("待审核", "已同意", "已拒绝", "已退款", "已完成"));
        meta.put("roles", List.of(
                Map.of("id", "admin", "name", "超级管理员", "desc", "全部模块与系统配置"),
                Map.of("id", "ops", "name", "运营", "desc", "商品、库存、订单、发货"),
                Map.of("id", "cs", "name", "客服", "desc", "订单查询与售后处理"),
                Map.of("id", "finance", "name", "财务", "desc", "对账、退款审核、报表"),
                Map.of("id", "viewer", "name", "只读", "desc", "仅查看数据与报表")));
        meta.put("modules", List.of(
                Map.of("key", "dashboard", "name", "经营看板"), Map.of("key", "products", "name", "商品中心"),
                Map.of("key", "inventory", "name", "库存中心"), Map.of("key", "orders", "name", "订单中心"),
                Map.of("key", "fulfillment", "name", "履约发货"), Map.of("key", "afterSale", "name", "售后管理"),
                Map.of("key", "members", "name", "会员运营"), Map.of("key", "finance", "name", "财务对账"),
                Map.of("key", "reports", "name", "数据报表"), Map.of("key", "settings", "name", "系统设置")));
        meta.put("company", Map.of("name", "NovaMall 商城", "biz", "自营电商 · 全渠道零售", "scale", "日均 3,000 单"));

        List<Warehouse> whs = db.all(Warehouse.class, "id asc");
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("meta", meta);
        out.put("warehouses", whs);
        out.put("products", products.stream().map(p -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", p.getId());
            m.put("name", p.getName());
            m.put("category", p.getCategory());
            m.put("brand", p.getBrand());
            m.put("priceMin", p.getPriceMin());
            m.put("priceMax", p.getPriceMax());
            m.put("status", p.getSaleStatus());
            return m;
        }).toList());
        out.put("members", db.all(Member.class).stream().limit(200).map(m -> {
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("id", m.getId());
            x.put("nickname", m.getNickname());
            x.put("phone", m.getPhone());
            x.put("level", m.getLevel());
            x.put("city", m.getCity());
            return x;
        }).toList());
        return out;
    }

    /* ---------------- 报表 ---------------- */
    @GetMapping("/reports/overview")
    public Map<String, Object> overview(@RequestParam(defaultValue = "14") int days) {
        List<MallOrder> orders = db.all(MallOrder.class);
        List<MallOrder> paid = orders.stream().filter(o -> !List.of("待支付", "已取消").contains(o.getStatus())).toList();
        List<Refund> refunds = db.all(Refund.class);
        List<Product> products = db.all(Product.class);
        Map<String, Product> pmap = products.stream().collect(Collectors.toMap(Product::getId, p -> p, (a, b) -> a));

        LocalDate today = LocalDate.now();
        List<Map<String, Object>> trend = new ArrayList<>();
        for (int i = days - 1; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            long gmv = paid.stream().filter(o -> o.getCreatedAt() != null && o.getCreatedAt().toLocalDate().equals(d))
                    .mapToLong(o -> o.getPayAmount() == null ? 0 : o.getPayAmount()).sum();
            long cnt = orders.stream().filter(o -> o.getCreatedAt() != null && o.getCreatedAt().toLocalDate().equals(d)).count();
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("label", d.getMonthValue() + "/" + d.getDayOfMonth());
            m.put("gmv", gmv);
            m.put("orders", cnt);
            trend.add(m);
        }

        /* 类目 / 商品 */
        Map<String, long[]> catAgg = new LinkedHashMap<>();
        Map<String, long[]> prodAgg = new LinkedHashMap<>();
        Map<String, Long> itemSku = db.all(OrderItem.class).stream()
                .filter(it -> orders.stream().anyMatch(o -> o.getId().equals(it.getOrderId())
                        && !List.of("待支付", "已取消").contains(o.getStatus())))
                .collect(Collectors.groupingBy(OrderItem::getOrderId, Collectors.counting()));
        db.all(OrderItem.class).forEach(it -> {
            MallOrder o = orders.stream().filter(x -> x.getId().equals(it.getOrderId())).findFirst().orElse(null);
            if (o == null || List.of("待支付", "已取消").contains(o.getStatus())) return;
            Product p = pmap.get(it.getProductId());
            String cat = p == null ? "其他" : p.getCategory();
            long[] a = catAgg.computeIfAbsent(cat, k -> new long[2]);
            a[0] += it.getAmount() == null ? 0 : it.getAmount();
            a[1] += it.getQty() == null ? 0 : it.getQty();
            long[] b = prodAgg.computeIfAbsent(it.getTitle(), k -> new long[2]);
            b[0] += it.getAmount() == null ? 0 : it.getAmount();
            b[1] += it.getQty() == null ? 0 : it.getQty();
        });

        List<Map<String, Object>> category = new ArrayList<>();
        catAgg.forEach((k, v) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", k);
            m.put("amount", v[0]);
            m.put("qty", v[1]);
            category.add(m);
        });
        category.sort((a, b) -> Long.compare((Long) b.get("amount"), (Long) a.get("amount")));

        List<Map<String, Object>> topProducts = new ArrayList<>();
        prodAgg.entrySet().stream()
                .sorted((a, b) -> Long.compare(b.getValue()[0], a.getValue()[0]))
                .limit(10).forEach(e -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("title", e.getKey());
                    m.put("amount", e.getValue()[0]);
                    m.put("qty", e.getValue()[1]);
                    topProducts.add(m);
                });

        /* 渠道 / 支付方式 */
        Map<String, Long> channel = orders.stream().collect(Collectors.groupingBy(
                o -> o.getChannel() == null ? "其他" : o.getChannel(), LinkedHashMap::new, Collectors.counting()));
        Map<String, Long> payType = paid.stream().filter(o -> o.getPayType() != null)
                .collect(Collectors.groupingBy(MallOrder::getPayType, LinkedHashMap::new, Collectors.counting()));
        Map<String, Long> memberLevel = db.all(Member.class).stream()
                .collect(Collectors.groupingBy(Member::getLevel, LinkedHashMap::new, Collectors.counting()));

        long gmv = paid.stream().mapToLong(o -> o.getPayAmount() == null ? 0 : o.getPayAmount()).sum();
        long refundAmount = refunds.stream().filter(r -> List.of("已退款", "已完成").contains(r.getStatus()))
                .mapToLong(r -> r.getAmount() == null ? 0 : r.getAmount()).sum();

        Map<String, Object> kpi = new LinkedHashMap<>();
        kpi.put("gmv", gmv);
        kpi.put("orders", orders.size());
        kpi.put("paidOrders", paid.size());
        kpi.put("avgOrder", paid.isEmpty() ? 0 : gmv / paid.size());
        kpi.put("refundAmount", refundAmount);
        kpi.put("refundRate", gmv == 0 ? 0 : Math.round(refundAmount * 1000.0 / gmv) / 10.0);
        kpi.put("payRate", orders.isEmpty() ? 0 : Math.round(paid.size() * 1000.0 / orders.size()) / 10.0);
        kpi.put("aov", paid.isEmpty() ? 0 : gmv / paid.size());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("trend", trend);
        out.put("category", category);
        out.put("topProducts", topProducts);
        out.put("channel", channel);
        out.put("payType", payType);
        out.put("memberLevel", memberLevel);
        out.put("kpi", kpi);
        out.put("statusDist", orders.stream().collect(Collectors.groupingBy(MallOrder::getStatus, LinkedHashMap::new, Collectors.counting())));
        return out;
    }

    /* ---------------- 账号 / 日志 ---------------- */
    @GetMapping("/users")
    public List<SysUser> users() {
        return db.all(SysUser.class, "id asc");
    }

    @PostMapping("/users")
    @Transactional
    public SysUser createUser(@RequestBody SysUser body) {
        if (body.getAccount() == null || body.getAccount().isBlank()) {
            throw new GlobalExceptionHandler.BizException("账号不能为空");
        }
        body.setId("U" + (100 + db.count(SysUser.class) + 1));
        body.setPassword(Sha.hash(body.getPassword() == null ? "123456" : body.getPassword()));
        body.setStatus("正常");
        body.setLast(LocalDateTime.now());
        db.save(body);
        return body;
    }

    @PatchMapping("/users/{id}")
    @Transactional
    public SysUser updateUser(@PathVariable String id, @RequestBody Map<String, String> body) {
        SysUser u = db.find(SysUser.class, id);
        if (u == null) throw new GlobalExceptionHandler.BizException("账号不存在", 404);
        if (body.containsKey("role")) u.setRole(body.get("role"));
        if (body.containsKey("status")) u.setStatus(body.get("status"));
        if (body.containsKey("name")) u.setName(body.get("name"));
        db.save(u);
        return u;
    }

    @GetMapping("/logs")
    public List<AppLog> logs(@RequestParam(defaultValue = "40") int limit) {
        return db.all(AppLog.class, "at desc").stream().limit(limit).toList();
    }
}
