package com.novamall.mall.web;

import com.novamall.mall.model.Coupon;
import com.novamall.mall.model.Member;
import com.novamall.mall.model.UserCoupon;
import com.novamall.mall.repo.Db;
import com.novamall.mall.security.AuthContext;
import com.novamall.mall.service.CouponService;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
public class CouponController {

    private final Db db;
    private final CouponService couponService;

    public CouponController(Db db, CouponService couponService) {
        this.db = db;
        this.couponService = couponService;
    }

    /* ---------------- 券模板 ---------------- */
    @GetMapping("/coupons")
    public Map<String, Object> coupons(@RequestParam(required = false) String status) {
        List<Coupon> list = db.all(Coupon.class, "id asc");
        if (status != null && !status.isBlank()) list = list.stream().filter(c -> status.equals(c.getStatus())).toList();

        List<Map<String, Object>> rows = list.stream().map(c -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", c.getId());
            m.put("name", c.getName());
            m.put("type", c.getCouponType());
            m.put("threshold", c.getThreshold());
            m.put("amount", c.getAmount());
            m.put("discount", c.getDiscount());
            m.put("maxDiscount", c.getMaxDiscount());
            m.put("scope", c.getScope());
            m.put("category", c.getCategory());
            m.put("total", c.getTotal());
            m.put("issued", c.getIssued());
            m.put("used", c.getUsed());
            m.put("perLimit", c.getPerLimit());
            m.put("stackRule", c.getStackRule());
            m.put("startAt", c.getStartAt());
            m.put("endAt", c.getEndAt());
            m.put("status", c.getStatus());
            m.put("remark", c.getRemark());
            m.put("usedRate", c.getIssued() == null || c.getIssued() == 0 ? 0
                    : Math.round((c.getUsed() == null ? 0 : c.getUsed()) * 1000.0 / c.getIssued()) / 10.0);
            return m;
        }).toList();

        long totalIssued = list.stream().mapToLong(c -> c.getIssued() == null ? 0 : c.getIssued()).sum();
        long totalUsed = list.stream().mapToLong(c -> c.getUsed() == null ? 0 : c.getUsed()).sum();
        Map<String, Object> kpi = new LinkedHashMap<>();
        kpi.put("templates", list.size());
        kpi.put("running", list.stream().filter(c -> "进行中".equals(c.getStatus())).count());
        kpi.put("issued", totalIssued);
        kpi.put("used", totalUsed);
        kpi.put("useRate", totalIssued == 0 ? 0 : Math.round(totalUsed * 1000.0 / totalIssued) / 10.0);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("items", rows);
        out.put("kpi", kpi);
        return out;
    }

    @PostMapping("/coupons")
    @Transactional
    public Coupon createCoupon(@RequestBody Coupon body) {
        if (body.getName() == null || body.getName().isBlank()) throw new GlobalExceptionHandler.BizException("券名称不能为空");
        body.setId("CP" + (System.currentTimeMillis() % 100000000L));
        body.setIssued(0);
        body.setUsed(0);
        if (body.getTotal() == null) body.setTotal(1000);
        if (body.getPerLimit() == null) body.setPerLimit(1);
        if (body.getStatus() == null) body.setStatus("进行中");
        if (body.getStartAt() == null) body.setStartAt(LocalDateTime.now());
        if (body.getEndAt() == null) body.setEndAt(LocalDateTime.now().plusDays(30));
        if (body.getScope() == null) body.setScope("全场");
        db.save(body);
        db.save(new com.novamall.mall.model.AppLog(LocalDateTime.now(), AuthContext.name(),
                "创建优惠券「" + body.getName() + "」"));
        return body;
    }

    @PatchMapping("/coupons/{id}/status")
    @Transactional
    public Coupon updateStatus(@PathVariable String id, @RequestBody Map<String, String> body) {
        Coupon c = db.find(Coupon.class, id);
        if (c == null) throw new GlobalExceptionHandler.BizException("优惠券不存在", 404);
        c.setStatus(body.getOrDefault("status", "进行中"));
        db.save(c);
        return c;
    }

    /** 发券：指定会员或在库会员中随机发放 */
    @PostMapping("/coupons/{id}/issue")
    @Transactional
    public Map<String, Object> issue(@PathVariable String id, @RequestBody Map<String, Object> body) {
        List<String> memberIds = new ArrayList<>();
        Object ids = body.get("memberIds");
        if (ids instanceof List<?> l && !l.isEmpty()) {
            l.forEach(x -> memberIds.add(String.valueOf(x)));
        } else {
            int count = body.get("count") == null ? 20 : Integer.parseInt(String.valueOf(body.get("count")));
            List<Member> members = db.all(Member.class);
            Collections.shuffle(members, new Random());
            members.stream().limit(Math.max(1, count)).forEach(m -> memberIds.add(m.getId()));
        }
        int n = couponService.issue(id, memberIds);
        return Map.of("issued", n, "ok", true);
    }

    /** 会员可用券（下单页使用） */
    @GetMapping("/coupons/available")
    public Map<String, Object> available(@RequestParam String memberId,
                                         @RequestParam(defaultValue = "0") int amount,
                                         @RequestParam(required = false) String category) {
        Map<String, Integer> cat = new HashMap<>();
        if (category != null && !category.isBlank()) cat.put(category, amount);
        List<Map<String, Object>> list = couponService.available(memberId, amount, cat);
        return Map.of("items", list, "usable", list.stream().filter(m -> Boolean.TRUE.equals(m.get("usable"))).count());
    }

    /** 领券记录 */
    @GetMapping("/user-coupons")
    public Map<String, Object> userCoupons(@RequestParam(required = false) String memberId,
                                           @RequestParam(required = false) String status,
                                           @RequestParam(defaultValue = "1") int page,
                                           @RequestParam(defaultValue = "10") int size) {
        List<UserCoupon> list = db.all(UserCoupon.class);
        if (memberId != null && !memberId.isBlank()) list = list.stream().filter(u -> memberId.equals(u.getMemberId())).toList();
        if (status != null && !status.isBlank()) list = list.stream().filter(u -> status.equals(u.getStatus())).toList();
        list = list.stream().sorted(Comparator.comparing(UserCoupon::getGotAt,
                Comparator.nullsLast(LocalDateTime::compareTo)).reversed()).toList();
        int total = list.size();
        int from = Math.min(total, Math.max(0, (page - 1) * size));

        Map<String, Long> byStatus = db.all(UserCoupon.class).stream()
                .collect(Collectors.groupingBy(UserCoupon::getStatus, LinkedHashMap::new, Collectors.counting()));
        List<String> couponIds = list.subList(from, Math.min(total, from + size)).stream()
                .map(UserCoupon::getCouponId).toList();
        Map<String, String> names = db.all(Coupon.class).stream()
                .filter(c -> couponIds.contains(c.getId()))
                .collect(Collectors.toMap(Coupon::getId, Coupon::getName, (a, b) -> a));

        List<Map<String, Object>> rows = list.subList(from, Math.min(total, from + size)).stream().map(u -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", u.getId());
            m.put("couponId", u.getCouponId());
            m.put("couponName", names.getOrDefault(u.getCouponId(), "-"));
            m.put("memberId", u.getMemberId());
            m.put("memberName", u.getMemberName());
            m.put("status", u.getStatus());
            m.put("gotAt", u.getGotAt());
            m.put("usedAt", u.getUsedAt());
            m.put("orderId", u.getOrderId());
            m.put("discountAmount", u.getDiscountAmount());
            return m;
        }).toList();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", total);
        out.put("items", rows);
        out.put("byStatus", byStatus);
        return out;
    }
}
