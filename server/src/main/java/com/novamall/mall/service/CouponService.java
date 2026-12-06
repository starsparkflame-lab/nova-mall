package com.novamall.mall.service;

import com.novamall.mall.model.Coupon;
import com.novamall.mall.model.UserCoupon;
import com.novamall.mall.repo.Db;
import com.novamall.mall.web.GlobalExceptionHandler.BizException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

/**
 * 优惠券规则引擎。
 *
 * 规则（真实电商的简化版，但每条都能说清楚）：
 * 1. 一次最多用两张券：一张「满减/无门槛」+ 一张「折扣」，同类型互斥；
 * 2. 门槛按券的适用范围计算：全场券看商品总额，类目券只看该类目金额；
 * 3. 折扣券可封顶（maxDiscount），抵扣不超过可用金额；
 * 4. 券必须属于当前会员、处于「未使用」、在有效期内；
 * 5. 抵扣金额不会把订单打到负数，最少留 1 分。
 */
@Service
public class CouponService {

    private final Db db;

    public CouponService(Db db) {
        this.db = db;
    }

    /** 规则计算结果 */
    public record ApplyResult(int discount, List<String> userCouponIds, List<String> names, List<String> rejected) {
    }

    /** 计算可用券与抵扣金额 */
    public ApplyResult plan(String memberId, List<String> userCouponIds, int totalAmount, Map<String, Integer> categoryAmount) {
        List<String> rejected = new ArrayList<>();
        List<String> ids = new ArrayList<>();
        List<String> names = new ArrayList<>();
        int discount = 0;
        String cashUsed = null;
        String rateUsed = null;
        LocalDateTime now = LocalDateTime.now();

        if (userCouponIds == null) return new ApplyResult(0, ids, names, rejected);

        for (String ucId : userCouponIds) {
            if (ucId == null || ucId.isBlank()) continue;
            if (ids.size() >= 2) {
                rejected.add("一单最多使用 2 张优惠券");
                break;
            }
            UserCoupon uc = db.find(UserCoupon.class, ucId);
            if (uc == null) {
                rejected.add("优惠券不存在：" + ucId);
                continue;
            }
            if (memberId != null && !memberId.equals(uc.getMemberId())) {
                rejected.add("该券不属于当前会员");
                continue;
            }
            if (!"未使用".equals(uc.getStatus())) {
                rejected.add("该券已使用或已失效");
                continue;
            }
            Coupon c = db.find(Coupon.class, uc.getCouponId());
            if (c == null) {
                rejected.add("券模板已删除");
                continue;
            }
            if (!"进行中".equals(c.getStatus())) {
                rejected.add("「" + c.getName() + "」当前不可用（" + c.getStatus() + "）");
                continue;
            }
            if (c.getStartAt() != null && now.isBefore(c.getStartAt())) {
                rejected.add("「" + c.getName() + "」尚未开始");
                continue;
            }
            if (c.getEndAt() != null && now.isAfter(c.getEndAt())) {
                rejected.add("「" + c.getName() + "」已过期");
                continue;
            }

            /* 门槛按适用范围计算 */
            int base = "类目".equals(c.getScope())
                    ? categoryAmount.getOrDefault(c.getCategory() == null ? "" : c.getCategory(), 0)
                    : totalAmount;
            if (base <= 0) {
                rejected.add("「" + c.getName() + "」不适用于本单商品");
                continue;
            }
            if (c.getThreshold() != null && c.getThreshold() > 0 && base < c.getThreshold()) {
                rejected.add("「" + c.getName() + "」需满 " + yuan(c.getThreshold()) + " 可用");
                continue;
            }

            boolean isRate = "折扣".equals(c.getCouponType());
            int off;
            if (isRate) {
                if (rateUsed != null) {
                    rejected.add("折扣券不可叠加（已使用「" + rateUsed + "」）");
                    continue;
                }
                int rate = c.getDiscount() == null ? 100 : c.getDiscount();
                off = base - (int) ((long) base * rate / 100);
                if (c.getMaxDiscount() != null && c.getMaxDiscount() > 0) {
                    off = Math.min(off, c.getMaxDiscount());
                }
                rateUsed = c.getName();
            } else {
                if (cashUsed != null) {
                    rejected.add("满减 / 无门槛券不可叠加（已使用「" + cashUsed + "」）");
                    continue;
                }
                off = Math.min(c.getAmount() == null ? 0 : c.getAmount(), base);
                cashUsed = c.getName();
            }

            off = Math.max(0, Math.min(off, base - discount));
            if (off <= 0) {
                rejected.add("「" + c.getName() + "」抵扣金额为 0，已忽略");
                continue;
            }
            discount += off;
            ids.add(uc.getId());
            names.add(c.getName());
        }

        /* 抵扣后至少留 1 分 */
        discount = Math.min(discount, Math.max(0, totalAmount - 1));
        return new ApplyResult(discount, ids, names, rejected);
    }

    /** 会员当前可用的券（含可用性判断，供前端下拉） */
    public List<Map<String, Object>> available(String memberId, int totalAmount, Map<String, Integer> categoryAmount) {
        List<Map<String, Object>> out = new ArrayList<>();
        LocalDateTime now = LocalDateTime.now();
        for (UserCoupon uc : db.all(UserCoupon.class)) {
            if (memberId != null && !memberId.equals(uc.getMemberId())) continue;
            if (!"未使用".equals(uc.getStatus())) continue;
            Coupon c = db.find(Coupon.class, uc.getCouponId());
            if (c == null || !"进行中".equals(c.getStatus())) continue;
            if (c.getEndAt() != null && now.isAfter(c.getEndAt())) continue;

            int base = "类目".equals(c.getScope())
                    ? categoryAmount.getOrDefault(c.getCategory() == null ? "" : c.getCategory(), 0)
                    : totalAmount;
            boolean usable = base > 0 && (c.getThreshold() == null || c.getThreshold() <= base);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("userCouponId", uc.getId());
            m.put("couponId", c.getId());
            m.put("name", c.getName());
            m.put("type", c.getCouponType());
            m.put("threshold", c.getThreshold());
            m.put("amount", c.getAmount());
            m.put("discount", c.getDiscount());
            m.put("scope", c.getScope());
            m.put("category", c.getCategory());
            m.put("endAt", c.getEndAt());
            m.put("usable", usable);
            if (!usable) {
                m.put("reason", base <= 0 ? "不适用于本单商品"
                        : "需满 " + yuan(c.getThreshold()) + "，当前 " + yuan(base));
            }
            out.add(m);
        }
        return out;
    }

    /** 发券：校验发行量与每人限领 */
    @Transactional
    public int issue(String couponId, List<String> memberIds) {
        Coupon c = db.find(Coupon.class, couponId);
        if (c == null) throw new BizException("优惠券不存在");
        int issued = 0;
        for (String mid : memberIds) {
            int total = c.getTotal() == null ? 0 : c.getTotal();
            int already = c.getIssued() == null ? 0 : c.getIssued();
            if (already >= total) throw new BizException("「" + c.getName() + "」已发行完（" + total + " 张）");
            long mine = db.all(UserCoupon.class).stream()
                    .filter(x -> couponId.equals(x.getCouponId()) && mid.equals(x.getMemberId())).count();
            if (c.getPerLimit() != null && c.getPerLimit() > 0 && mine >= c.getPerLimit()) continue;

            UserCoupon uc = new UserCoupon();
            uc.setId("UC" + System.currentTimeMillis() % 100000000L + issued);
            uc.setCouponId(couponId);
            uc.setMemberId(mid);
            uc.setMemberName(memberName(mid));
            uc.setStatus("未使用");
            uc.setGotAt(LocalDateTime.now());
            db.save(uc);
            c.setIssued(already + 1);
            db.save(c);
            issued++;
        }
        return issued;
    }

    /** 核销：下单成功后把券置为已使用 */
    @Transactional
    public void consume(List<String> userCouponIds, String orderId, int totalDiscount) {
        if (userCouponIds == null || userCouponIds.isEmpty()) return;
        int per = totalDiscount / userCouponIds.size();
        for (int i = 0; i < userCouponIds.size(); i++) {
            UserCoupon uc = db.find(UserCoupon.class, userCouponIds.get(i));
            if (uc == null) continue;
            uc.setStatus("已使用");
            uc.setUsedAt(LocalDateTime.now());
            uc.setOrderId(orderId);
            uc.setDiscountAmount(i == userCouponIds.size() - 1 ? totalDiscount - per * (userCouponIds.size() - 1) : per);
            db.save(uc);
            Coupon c = db.find(Coupon.class, uc.getCouponId());
            if (c != null) {
                c.setUsed((c.getUsed() == null ? 0 : c.getUsed()) + 1);
                db.save(c);
            }
        }
    }

    /** 退回券（订单取消时） */
    @Transactional
    public void rollback(String orderId) {
        for (UserCoupon uc : db.all(UserCoupon.class)) {
            if (orderId != null && orderId.equals(uc.getOrderId())) {
                uc.setStatus("未使用");
                uc.setOrderId(null);
                uc.setUsedAt(null);
                uc.setDiscountAmount(0);
                db.save(uc);
                Coupon c = db.find(Coupon.class, uc.getCouponId());
                if (c != null) {
                    c.setUsed(Math.max(0, (c.getUsed() == null ? 0 : c.getUsed()) - 1));
                    db.save(c);
                }
            }
        }
    }

    private String memberName(String mid) {
        var m = db.find(com.novamall.mall.model.Member.class, mid);
        return m == null ? mid : m.getNickname();
    }

    private String yuan(Integer fen) {
        return String.format("%.2f", (fen == null ? 0 : fen) / 100.0);
    }
}
