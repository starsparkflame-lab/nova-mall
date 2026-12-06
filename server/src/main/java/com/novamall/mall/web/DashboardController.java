package com.novamall.mall.web;

import com.novamall.mall.model.*;
import com.novamall.mall.repo.Db;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {

    private final Db db;

    /** 经营周期起点，与演示数据保持一致 */
    @org.springframework.beans.factory.annotation.Value("${app.demo.start-date:}")
    private String startDate;

    public DashboardController(Db db) {
        this.db = db;
    }

    private LocalDate periodStartDate() {
        if (startDate != null && !startDate.isBlank()) {
            return LocalDate.parse(startDate.trim());
        }
        LocalDate now = LocalDate.now();
        return now.getMonthValue() >= 10 ? LocalDate.of(now.getYear(), 10, 1) : LocalDate.of(now.getYear() - 1, 10, 1);
    }

    @GetMapping
    public Map<String, Object> dashboard() {
        List<MallOrder> orders = db.all(MallOrder.class);
        List<Member> members = db.all(Member.class);
        List<Sku> skus = db.all(Sku.class);
        List<Product> products = db.all(Product.class);
        List<Refund> refunds = db.all(Refund.class);

        List<MallOrder> paid = orders.stream()
                .filter(o -> !List.of("待支付", "已取消").contains(o.getStatus())).toList();

        LocalDate today = LocalDate.now();
        long todayGmv = paid.stream().filter(o -> o.getCreatedAt() != null && o.getCreatedAt().toLocalDate().equals(today))
                .mapToLong(o -> nz(o.getPayAmount())).sum();
        long totalGmv = paid.stream().mapToLong(o -> nz(o.getPayAmount())).sum();
        long todayOrders = orders.stream().filter(o -> o.getCreatedAt() != null && o.getCreatedAt().toLocalDate().equals(today)).count();
        long pendingShip = orders.stream().filter(o -> "待发货".equals(o.getStatus())).count();
        long unpaid = orders.stream().filter(o -> "待支付".equals(o.getStatus())).count();

        Map<String, Object> kpi = new LinkedHashMap<>();
        kpi.put("todayGmv", todayGmv);
        kpi.put("totalGmv", totalGmv);
        kpi.put("todayOrders", todayOrders);
        kpi.put("totalOrders", orders.size());
        kpi.put("avgOrder", paid.isEmpty() ? 0 : totalGmv / paid.size());
        kpi.put("payRate", orders.isEmpty() ? 0 : Math.round(paid.size() * 1000.0 / orders.size()) / 10.0);
        kpi.put("refundRate", paid.isEmpty() ? 0 : Math.round(refunds.size() * 1000.0 / paid.size()) / 10.0);
        kpi.put("pendingShip", pendingShip);
        kpi.put("unpaid", unpaid);
        kpi.put("memberCount", members.size());
        kpi.put("skuCount", skus.size());
        kpi.put("productCount", products.size());
        kpi.put("lowStock", skus.stream().filter(s -> nz(s.getStock()) <= 20).count());

        /* 经营周期趋势：由 app.demo.start-date 决定，缺省为 10 月 1 日 */
        LocalDate periodStart = periodStartDate();
        int periodDays = (int) Math.max(1, java.time.temporal.ChronoUnit.DAYS.between(periodStart, today) + 1);
        List<Map<String, Object>> trend = new ArrayList<>();
        for (int i = periodDays - 1; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            long gmv = paid.stream().filter(o -> o.getCreatedAt() != null && o.getCreatedAt().toLocalDate().equals(d))
                    .mapToLong(o -> nz(o.getPayAmount())).sum();
            long cnt = orders.stream().filter(o -> o.getCreatedAt() != null && o.getCreatedAt().toLocalDate().equals(d)).count();
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("label", (d.getMonthValue()) + "/" + d.getDayOfMonth());
            m.put("gmv", gmv);
            m.put("orders", cnt);
            trend.add(m);
        }

        /* 类目销售 */
        List<Map<String, Object>> category = new ArrayList<>();
        Map<String, Product> pmap = products.stream().collect(Collectors.toMap(Product::getId, p -> p, (a, b) -> a));
        Map<String, long[]> catAgg = new LinkedHashMap<>();
        db.all(OrderItem.class).forEach(it -> {
            MallOrder o = orders.stream().filter(x -> x.getId().equals(it.getOrderId())).findFirst().orElse(null);
            if (o == null || List.of("待支付", "已取消").contains(o.getStatus())) return;
            Product p = pmap.get(it.getProductId());
            String cat = p == null ? "其他" : p.getCategory();
            long[] agg = catAgg.computeIfAbsent(cat, k -> new long[2]);
            agg[0] += nz(it.getAmount());
            agg[1] += nz(it.getQty());
        });
        catAgg.forEach((k, v) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", k);
            m.put("amount", v[0]);
            m.put("qty", v[1]);
            category.add(m);
        });
        category.sort((a, b) -> Long.compare((Long) b.get("amount"), (Long) a.get("amount")));

        /* 渠道分布 */
        Map<String, Long> channel = orders.stream()
                .collect(Collectors.groupingBy(o -> o.getChannel() == null ? "其他" : o.getChannel(), LinkedHashMap::new, Collectors.counting()));

        /* 状态分布 */
        Map<String, Long> statusDist = orders.stream()
                .collect(Collectors.groupingBy(MallOrder::getStatus, LinkedHashMap::new, Collectors.counting()));

        /* 最近订单 */
        List<Map<String, Object>> recent = orders.stream()
                .sorted(Comparator.comparing(MallOrder::getCreatedAt, Comparator.nullsLast(LocalDateTime::compareTo)).reversed())
                .limit(8).map(o -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", o.getId());
                    m.put("memberName", o.getMemberName());
                    m.put("payAmount", o.getPayAmount());
                    m.put("status", o.getStatus());
                    m.put("channel", o.getChannel());
                    m.put("createdAt", o.getCreatedAt());
                    return m;
                }).toList();

        /* 库存预警 */
        List<Map<String, Object>> lowStock = skus.stream().filter(s -> nz(s.getStock()) <= 20)
                .sorted(Comparator.comparing(Sku::getStock, Comparator.nullsLast(Integer::compareTo)))
                .limit(8).map(s -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    Product p = pmap.get(s.getProductId());
                    m.put("skuId", s.getId());
                    m.put("name", p == null ? "-" : p.getName());
                    m.put("spec", s.getSpec());
                    m.put("stock", s.getStock());
                    m.put("locked", s.getLocked());
                    return m;
                }).toList();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("kpi", kpi);
        out.put("trend", trend);
        out.put("periodLabel", "经营周期 " + periodStart.getMonthValue() + "/" + periodStart.getDayOfMonth()
                + " - " + today.getMonthValue() + "/" + today.getDayOfMonth() + " · 共 " + periodDays + " 天");
        out.put("category", category);
        out.put("channel", channel);
        out.put("statusDist", statusDist);
        out.put("recentOrders", recent);
        out.put("lowStock", lowStock);
        out.put("logs", db.all(AppLog.class, "at desc").stream().limit(8).toList());
        return out;
    }

    private int nz(Integer v) {
        return v == null ? 0 : v;
    }
}
