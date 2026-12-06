package com.novamall.mall.web;

import com.novamall.mall.model.*;
import com.novamall.mall.repo.Db;
import com.novamall.mall.security.AuthContext;
import com.novamall.mall.security.JwtUtil;
import com.novamall.mall.service.CouponService;
import com.novamall.mall.service.OrderService;
import com.novamall.mall.service.Sha;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * C 端商城接口：会员登录后浏览商品、用券下单、查订单、申请售后。
 * 与后台完全隔离——这里只认会员令牌（role=member）。
 */
@RestController
@RequestMapping("/api/shop")
public class ShopController {

    private final Db db;
    private final OrderService orderService;
    private final CouponService couponService;
    private final JwtUtil jwt;
    private final com.novamall.mall.service.MemberLevelService memberLevelService;

    public ShopController(Db db, OrderService orderService, CouponService couponService, JwtUtil jwt,
                          com.novamall.mall.service.MemberLevelService memberLevelService) {
        this.db = db;
        this.orderService = orderService;
        this.couponService = couponService;
        this.jwt = jwt;
        this.memberLevelService = memberLevelService;
    }

    public record LoginReq(String phone, String password) {
    }

    /* ---------------- 登录 ---------------- */
    @PostMapping("/login")
    public Map<String, Object> login(@RequestBody LoginReq req) {
        String phone = req.phone() == null ? "" : req.phone().trim();
        List<Member> list = db.query("select m from Member m where m.phone = :p", Member.class, Map.of("p", phone));
        if (list.isEmpty()) throw new GlobalExceptionHandler.BizException("手机号未注册，请先注册", 401);
        Member m = list.get(0);
        if (!Sha.matches(req.password() == null ? "" : req.password(), m.getPassword())) {
            throw new GlobalExceptionHandler.BizException("手机号或密码不正确", 401);
        }
        if (!"正常".equals(m.getStatus())) throw new GlobalExceptionHandler.BizException("账号已被冻结", 403);

        Map<String, Object> claims = new LinkedHashMap<>();
        claims.put("name", m.getNickname());
        claims.put("role", "member");
        claims.put("cats", "");
        String token = jwt.sign(m.getId(), claims);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("token", token);
        out.put("member", memberVo(m));
        return out;
    }

    /* ---------------- 商品 ---------------- */
    @GetMapping("/products")
    public List<Map<String, Object>> products(@RequestParam(required = false) String kw,
                                              @RequestParam(required = false) String category) {
        List<Product> ps = db.all(Product.class).stream()
                .filter(p -> "在售".equals(p.getSaleStatus())).toList();
        if (category != null && !category.isBlank()) ps = ps.stream().filter(p -> category.equals(p.getCategory())).toList();
        if (kw != null && !kw.isBlank()) {
            String k = kw.toLowerCase();
            ps = ps.stream().filter(p -> (p.getName() + p.getBrand()).toLowerCase().contains(k)).toList();
        }
        Map<String, List<Sku>> skuMap = db.all(Sku.class).stream()
                .filter(s -> "正常".equals(s.getStatus()))
                .collect(Collectors.groupingBy(Sku::getProductId));

        return ps.stream().map(p -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", p.getId());
            m.put("name", p.getName());
            m.put("brand", p.getBrand());
            m.put("category", p.getCategory());
            m.put("priceMin", p.getPriceMin());
            m.put("priceMax", p.getPriceMax());
            m.put("sales", p.getSales());
            m.put("rating", p.getRating());
            m.put("tags", p.getTags());
            List<Map<String, Object>> skus = new ArrayList<>();
            for (Sku s : skuMap.getOrDefault(p.getId(), List.of())) {
                Map<String, Object> x = new LinkedHashMap<>();
                x.put("id", s.getId());
                x.put("spec", s.getSpec());
                x.put("price", s.getPrice());
                x.put("stock", s.getStock());
                skus.add(x);
            }
            m.put("skus", skus);
            int totalStock = skus.stream().mapToInt(x -> ((Number) x.getOrDefault("stock", 0)).intValue()).sum();
            m.put("totalStock", totalStock);
            m.put("soldOut", totalStock <= 0);
            return m;
        }).filter(m -> !((List<?>) m.get("skus")).isEmpty()).toList();
    }

    @GetMapping("/categories")
    public List<String> categories() {
        return db.all(Product.class).stream()
                .filter(p -> "在售".equals(p.getSaleStatus()))
                .map(Product::getCategory).distinct().sorted().toList();
    }

    /* ---------------- 我的 ---------------- */
    @GetMapping("/me")
    public Map<String, Object> me() {
        Member m = currentMember();
        Map<String, Object> out = memberVo(m);
        long coupons = db.all(UserCoupon.class).stream()
                .filter(u -> m.getId().equals(u.getMemberId()) && "未使用".equals(u.getStatus())).count();
        out.put("couponCount", coupons);
        out.put("orderCount", db.all(MallOrder.class).stream().filter(o -> m.getId().equals(o.getMemberId())).count());
        /* 成长进度：当前等级、下一级、还差多少 */
        out.put("growth", memberLevelService.progress(m));
        /* 等级权益：折扣与免运费，供前端展示 */
        Map<String, Object> perks = new LinkedHashMap<>();
        int rate = memberLevelService.discountRate(m.getLevel());
        perks.put("discountRate", rate);
        perks.put("discountText", rate >= 100 ? "无折扣" : (rate / 10.0) + " 折");
        perks.put("freeShipping", memberLevelService.freeShipping(m.getLevel()));
        perks.put("pointsBalance", m.getPoints() == null ? 0 : m.getPoints());
        perks.put("pointsValueFen", m.getPoints() == null ? 0 : m.getPoints());
        out.put("perks", perks);
        return out;
    }

    @GetMapping("/coupons")
    public List<Map<String, Object>> coupons() {
        Member m = currentMember();
        List<Map<String, Object>> out = new ArrayList<>();
        LocalDateTime now = LocalDateTime.now();
        for (UserCoupon uc : db.all(UserCoupon.class)) {
            if (!m.getId().equals(uc.getMemberId())) continue;
            Coupon c = db.find(Coupon.class, uc.getCouponId());
            if (c == null) continue;
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("userCouponId", uc.getId());
            x.put("name", c.getName());
            x.put("type", c.getCouponType());
            x.put("threshold", c.getThreshold());
            x.put("amount", c.getAmount());
            x.put("discount", c.getDiscount());
            x.put("scope", c.getScope());
            x.put("category", c.getCategory());
            x.put("endAt", c.getEndAt());
            x.put("status", uc.getStatus());
            x.put("expired", c.getEndAt() != null && now.isAfter(c.getEndAt()));
            out.add(x);
        }
        return out.stream().sorted((a, b) -> {
            boolean ua = "未使用".equals(a.get("status"));
            boolean ub = "未使用".equals(b.get("status"));
            return Boolean.compare(ub, ua);
        }).toList();
    }

    /* ---------------- 收货地址 ---------------- */
    @GetMapping("/addresses")
    public List<MallAddress> addresses() {
        Member m = currentMember();
        return db.all(MallAddress.class).stream()
                .filter(a -> m.getId().equals(a.getMemberId()))
                .sorted((a, b) -> Boolean.compare(Boolean.TRUE.equals(b.getIsDefault()), Boolean.TRUE.equals(a.getIsDefault())))
                .toList();
    }

    @PostMapping("/addresses")
    @Transactional
    public MallAddress addAddress(@RequestBody MallAddress req) {
        Member m = currentMember();
        if (req.getReceiver() == null || req.getReceiver().isBlank()) {
            throw new GlobalExceptionHandler.BizException("请填写收货人");
        }
        if (req.getPhone() == null || !req.getPhone().matches("^1[3-9]\\d{9}$")) {
            throw new GlobalExceptionHandler.BizException("请填写正确的手机号");
        }
        if (req.getDetail() == null || req.getDetail().isBlank()) {
            throw new GlobalExceptionHandler.BizException("请填写详细地址");
        }
        long count = db.all(MallAddress.class).stream().filter(a -> m.getId().equals(a.getMemberId())).count();
        if (count >= 10) throw new GlobalExceptionHandler.BizException("最多保存 10 个收货地址，请先删除不用的");
        boolean makeDefault = Boolean.TRUE.equals(req.getIsDefault()) || count == 0;

        MallAddress a = new MallAddress();
        a.setId("AD" + (System.currentTimeMillis() % 100000000L));
        a.setMemberId(m.getId());
        a.setReceiver(req.getReceiver().trim());
        a.setPhone(req.getPhone().trim());
        a.setCity(req.getCity() == null ? "" : req.getCity().trim());
        a.setDetail(req.getDetail().trim());
        a.setIsDefault(makeDefault);
        a.setCreatedAt(LocalDateTime.now());
        if (makeDefault) clearDefault(m.getId());
        db.save(a);
        return a;
    }

    @PatchMapping("/addresses/{id}/default")
    @Transactional
    public Dto.Ok setDefault(@PathVariable String id) {
        Member m = currentMember();
        MallAddress a = db.find(MallAddress.class, id);
        if (a == null || !m.getId().equals(a.getMemberId())) {
            throw new GlobalExceptionHandler.BizException("地址不存在", 404);
        }
        clearDefault(m.getId());
        a.setIsDefault(true);
        db.save(a);
        return Dto.Ok.of("已设为默认地址");
    }

    @DeleteMapping("/addresses/{id}")
    @Transactional
    public Dto.Ok removeAddress(@PathVariable String id) {
        Member m = currentMember();
        MallAddress a = db.find(MallAddress.class, id);
        if (a == null || !m.getId().equals(a.getMemberId())) {
            throw new GlobalExceptionHandler.BizException("地址不存在", 404);
        }
        db.remove(a);
        return Dto.Ok.of("已删除");
    }

    private void clearDefault(String memberId) {
        db.all(MallAddress.class).stream()
                .filter(x -> memberId.equals(x.getMemberId()) && Boolean.TRUE.equals(x.getIsDefault()))
                .forEach(x -> {
                    x.setIsDefault(false);
                    db.save(x);
                });
    }

    /* ---------------- 我的订单 ---------------- */
    @GetMapping("/orders")
    public List<Map<String, Object>> orders() {
        Member m = currentMember();
        List<MallOrder> list = db.all(MallOrder.class).stream()
                .filter(o -> m.getId().equals(o.getMemberId()))
                .sorted(Comparator.comparing(MallOrder::getCreatedAt, Comparator.nullsLast(LocalDateTime::compareTo)).reversed())
                .toList();
        Map<String, List<OrderItem>> items = db.all(OrderItem.class).stream()
                .collect(Collectors.groupingBy(OrderItem::getOrderId));
        return list.stream().map(o -> {
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("id", o.getId());
            x.put("status", o.getStatus());
            x.put("payAmount", o.getPayAmount());
            x.put("totalAmount", o.getTotalAmount());
            x.put("discount", o.getDiscount());
            x.put("couponAmount", o.getCouponAmount());
            x.put("freight", o.getFreight());
            x.put("createdAt", o.getCreatedAt());
            /* 时间轴：支付 / 发货 / 完成，前端订单卡片要按这些节点展示进度 */
            x.put("payType", o.getPayType());
            x.put("paidAt", o.getPaidAt());
            x.put("shippedAt", o.getShippedAt());
            x.put("finishedAt", o.getFinishedAt());
            x.put("closedAt", o.getClosedAt());
            /* 收货信息：售后与再次购买都要回显 */
            x.put("receiver", o.getReceiver());
            x.put("phone", o.getPhone());
            x.put("address", o.getAddress());
            x.put("remark", o.getRemark());
            x.put("itemCount", o.getItemCount());
            x.put("pointsDiscount", o.getPointsDiscount());
            x.put("items", items.getOrDefault(o.getId(), List.of()).stream().map(it -> {
                Map<String, Object> i = new LinkedHashMap<>();
                i.put("title", it.getTitle());
                i.put("spec", it.getSpec());
                i.put("price", it.getPrice());
                i.put("qty", it.getQty());
                i.put("amount", it.getAmount());
                return i;
            }).toList());
            return x;
        }).toList();
    }

    /* ---------------- 下单 ---------------- */
    @PostMapping("/orders")
    @Transactional
    public MallOrder create(@RequestBody OrderService.CreateOrderReq req) {
        Member m = currentMember();
        /* 收货信息以地址簿为准，避免前端传假地址 */
        String receiver = req.receiver();
        String phone = req.phone();
        String address = req.address();
        if (req.addressId() != null && !req.addressId().isBlank()) {
            MallAddress a = db.find(MallAddress.class, req.addressId());
            if (a == null || !m.getId().equals(a.getMemberId())) {
                throw new GlobalExceptionHandler.BizException("收货地址不存在，请重新选择");
            }
            receiver = a.getReceiver();
            phone = a.getPhone();
            address = (a.getCity() == null ? "" : a.getCity()) + (a.getDetail() == null ? "" : a.getDetail());
        }
        if (address == null || address.isBlank()) {
            throw new GlobalExceptionHandler.BizException("请先选择或添加收货地址");
        }
        /* 强制使用当前登录会员，防止伪造他人下单 */
        OrderService.CreateOrderReq safe = new OrderService.CreateOrderReq(
                m.getId(), req.items(), req.clientToken(), receiver, phone,
                address, req.channel() == null ? "微信小程序" : req.channel(), req.remark(),
                req.couponIds(), req.addressId(), req.usePoints());
        return orderService.create(safe);
    }

    @PostMapping("/orders/{id}/pay")
    public MallOrder pay(@PathVariable String id) {
        assertMine(id);
        return orderService.pay(id, "微信支付");
    }

    @PostMapping("/orders/{id}/receive")
    public MallOrder receive(@PathVariable String id) {
        assertMine(id);
        return orderService.receive(id);
    }

    @PostMapping("/orders/{id}/refund")
    public Refund refund(@PathVariable String id, @RequestBody Map<String, String> body) {
        assertMine(id);
        return orderService.applyRefund(id, body.getOrDefault("type", "仅退款"),
                body.getOrDefault("reason", "用户申请售后"), null);
    }

    /* ---------------- 工具 ---------------- */
    private Member currentMember() {
        String id = AuthContext.get().account();
        Member m = db.find(Member.class, id);
        if (m == null) throw new GlobalExceptionHandler.BizException("会员不存在", 401);
        return m;
    }

    private void assertMine(String orderId) {
        Member m = currentMember();
        MallOrder o = db.find(MallOrder.class, orderId);
        if (o == null) throw new GlobalExceptionHandler.BizException("订单不存在", 404);
        if (!m.getId().equals(o.getMemberId())) throw new GlobalExceptionHandler.BizException("无权操作他人订单", 403);
    }

    private Map<String, Object> memberVo(Member m) {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("id", m.getId());
        v.put("nickname", m.getNickname());
        v.put("phone", m.getPhone());
        v.put("level", m.getLevel());
        v.put("points", m.getPoints());
        v.put("city", m.getCity());
        v.put("totalAmount", m.getTotalAmount());
        return v;
    }
}
