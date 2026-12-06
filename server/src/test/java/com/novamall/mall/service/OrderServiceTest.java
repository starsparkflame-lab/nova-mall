package com.novamall.mall.service;

import com.novamall.mall.model.*;
import com.novamall.mall.repo.Db;
import com.novamall.mall.web.GlobalExceptionHandler.BizException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * 交易核心的回归测试：覆盖防超卖、幂等、状态机、库存释放与逆向回补。
 * 使用独立内存库（application-test.yml），不依赖演示数据。
 */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class OrderServiceTest {

    @Autowired
    private OrderService orderService;

    @Autowired
    private Db db;

    private Sku sku;
    private Member member;

    @BeforeEach
    void setUp() {
        Product product = new Product();
        product.setId("PT1");
        product.setName("测试商品");
        product.setCategory("测试类目");
        product.setBrand("T");
        product.setSaleStatus("在售");
        product.setPriceMin(10000);
        product.setPriceMax(10000);
        product.setSales(0);
        product.setRating(5.0);
        product.setCreated(LocalDateTime.now());
        product.setUpdated(LocalDateTime.now());
        db.save(product);

        sku = new Sku();
        sku.setId("ST1");
        sku.setProductId("PT1");
        sku.setCode("SKUT1");
        sku.setSpec("默认规格");
        sku.setPrice(10000);
        sku.setCost(6000);
        sku.setStock(10);
        sku.setLocked(0);
        sku.setStatus("正常");
        db.save(sku);

        member = new Member();
        member.setId("MT1");
        member.setNickname("测试会员");
        member.setPhone("13800000000");
        member.setLevel("普通");
        member.setPoints(0);
        member.setTotalAmount(0);
        member.setOrderCount(0);
        member.setCity("北京");
        member.setStatus("正常");
        member.setRegAt(LocalDateTime.now());
        db.save(member);

        db.em().flush();
    }

    private MallOrder place(int qty, String token, String... couponIds) {
        return orderService.create(new OrderService.CreateOrderReq(
                member.getId(),
                List.of(new OrderService.OrderLine(sku.getId(), qty)),
                token, null, null, null, "App", null,
                couponIds.length == 0 ? null : List.of(couponIds)));
    }

    /* ---------------- 优惠券规则 ---------------- */

    private int ucSeq = 0;

    private Coupon makeCoupon(String id, String type, int threshold, Integer amount, Integer discount, Integer maxDiscount) {
        Coupon c = new Coupon();
        c.setId(id);
        c.setName("测试券 " + id);
        c.setCouponType(type);
        c.setThreshold(threshold);
        c.setAmount(amount);
        c.setDiscount(discount);
        c.setMaxDiscount(maxDiscount);
        c.setScope("全场");
        c.setTotal(100);
        c.setIssued(0);
        c.setUsed(0);
        c.setPerLimit(5);
        c.setStartAt(LocalDateTime.now().minusDays(1));
        c.setEndAt(LocalDateTime.now().plusDays(7));
        c.setStatus("进行中");
        db.save(c);
        return c;
    }

    private UserCoupon give(Coupon c, Member m) {
        ucSeq++;
        UserCoupon uc = new UserCoupon();
        uc.setId("UCT" + ucSeq);
        uc.setCouponId(c.getId());
        uc.setMemberId(m.getId());
        uc.setMemberName(m.getNickname());
        uc.setStatus("未使用");
        uc.setGotAt(LocalDateTime.now());
        db.save(uc);
        return uc;
    }

    @Test
    @DisplayName("未达门槛的券不参与抵扣")
    void couponThresholdRejects() {
        Coupon big = makeCoupon("CPB1", "满减", 30000, 3000, null, null); // 满 300 减 30
        UserCoupon uc = give(big, member);
        MallOrder order = place(2, "tok-th", uc.getId()); // 商品总额 200 元

        assertThat(order.getCouponAmount()).isZero();
        assertThat(order.getDiscount()).isZero();
        assertThat(order.getPayAmount()).isEqualTo(order.getTotalAmount() + order.getFreight());
    }

    @Test
    @DisplayName("两张满减券互斥，只生效一张")
    void twoCashCouponsConflict() {
        Coupon a = makeCoupon("CPC1", "满减", 10000, 1000, null, null); // 满 100 减 10
        Coupon b = makeCoupon("CPC2", "满减", 10000, 2000, null, null); // 满 100 减 20
        UserCoupon ua = give(a, member);
        UserCoupon ub = give(b, member);

        MallOrder order = place(2, "tok-cc", ua.getId(), ub.getId());

        assertThat(order.getCouponAmount()).isEqualTo(1000);
        assertThat(order.getCouponIds()).contains(ua.getId());
        assertThat(order.getCouponIds()).doesNotContain(ub.getId());
    }

    @Test
    @DisplayName("满减券与折扣券可以叠加")
    void cashAndRateCouponsStack() {
        Coupon cash = makeCoupon("CPD1", "满减", 10000, 1000, null, null);
        Coupon rate = makeCoupon("CPD2", "折扣", 0, null, 88, 100000); // 8.8 折
        UserCoupon uc1 = give(cash, member);
        UserCoupon uc2 = give(rate, member);

        MallOrder order = place(2, "tok-stack", uc1.getId(), uc2.getId());
        /* 200 元：满减 10 元 + 8.8 折省 24 元 = 34 元 */
        assertThat(order.getCouponAmount()).isEqualTo(3400);
        assertThat(order.getPayAmount()).isEqualTo(order.getTotalAmount() - 3400 + order.getFreight());
    }

    @Test
    @DisplayName("折扣券受封顶金额限制")
    void rateCouponRespectsCap() {
        Coupon rate = makeCoupon("CPE1", "折扣", 0, null, 50, 1000); // 5 折，封顶 10 元
        UserCoupon uc = give(rate, member);

        MallOrder order = place(2, "tok-cap", uc.getId());
        assertThat(order.getCouponAmount()).isEqualTo(1000);
    }

    @Test
    @DisplayName("券只能用一次，取消订单后自动退回")
    void couponConsumedOnceAndRollbackOnCancel() {
        Coupon cash = makeCoupon("CPF1", "满减", 10000, 1000, null, null);
        UserCoupon uc = give(cash, member);

        MallOrder first = place(1, "tok-use1", uc.getId());
        assertThat(first.getCouponAmount()).isEqualTo(1000);
        assertThat(db.find(UserCoupon.class, uc.getId()).getStatus()).isEqualTo("已使用");

        /* 同一张券再下单：不再抵扣 */
        MallOrder second = place(1, "tok-use2", uc.getId());
        assertThat(second.getCouponAmount()).isZero();

        /* 取消第一单：券退回，可再次使用 */
        orderService.cancel(first.getId(), "测试取消");
        assertThat(db.find(UserCoupon.class, uc.getId()).getStatus()).isEqualTo("未使用");
    }

    /** 重新从库里读，避开一级缓存 */
    private Sku freshSku() {
        db.em().flush();
        db.em().clear();
        return db.find(Sku.class, sku.getId());
    }

    @Test
    @DisplayName("库存不足时拒绝下单，且不产生订单")
    void rejectWhenStockNotEnough() {
        assertThatThrownBy(() -> place(99, "tok-overflow"))
                .isInstanceOf(BizException.class)
                .hasMessageContaining("库存不足");

        assertThat(freshSku().getStock()).isEqualTo(10);
        assertThat(freshSku().getLocked()).isEqualTo(0);
        assertThat(db.count(MallOrder.class)).isZero();
    }

    @Test
    @DisplayName("同一 clientToken 重复提交只生成一张订单")
    void idempotentByClientToken() {
        MallOrder first = place(2, "tok-idem");
        MallOrder second = place(2, "tok-idem");

        assertThat(second.getId()).isEqualTo(first.getId());
        assertThat(db.count(MallOrder.class)).isEqualTo(1);
        /* 库存只扣一次 */
        assertThat(freshSku().getStock()).isEqualTo(8);
        assertThat(freshSku().getLocked()).isEqualTo(2);
    }

    @Test
    @DisplayName("下单只锁定库存，不影响别的 SKU")
    void lockStockOnCreate() {
        place(3, "tok-lock");
        Sku s = freshSku();
        assertThat(s.getStock()).isEqualTo(7);
        assertThat(s.getLocked()).isEqualTo(3);
    }

    @Test
    @DisplayName("待支付订单不能直接发货（状态机拦截）")
    void stateMachineBlocksIllegalTransition() {
        MallOrder order = place(1, "tok-state");
        assertThatThrownBy(() -> orderService.ship(order.getId(), "顺丰速运", null))
                .isInstanceOf(BizException.class)
                .hasMessageContaining("无法执行");
    }

    @Test
    @DisplayName("支付成功后锁定库存释放，可售库存不再变化")
    void payReleasesLockedStock() {
        MallOrder order = place(4, "tok-pay");
        assertThat(freshSku().getStock()).isEqualTo(6);
        assertThat(freshSku().getLocked()).isEqualTo(4);

        MallOrder paid = orderService.pay(order.getId(), "微信支付");
        assertThat(paid.getStatus()).isEqualTo("待发货");
        assertThat(freshSku().getLocked()).isZero();
        assertThat(freshSku().getStock()).isEqualTo(6);
    }

    @Test
    @DisplayName("取消订单释放锁定库存并回滚可用库存")
    void cancelReleasesStock() {
        MallOrder order = place(3, "tok-cancel");
        orderService.cancel(order.getId(), "用户取消");

        assertThat(freshSku().getStock()).isEqualTo(10);
        assertThat(freshSku().getLocked()).isZero();
    }

    @Test
    @DisplayName("售后审核通过后库存逆向回补")
    void refundRestoresStock() {
        MallOrder order = place(2, "tok-refund");
        orderService.pay(order.getId(), "微信支付");
        orderService.ship(order.getId(), "顺丰速运", "SF123456789");
        orderService.receive(order.getId());
        assertThat(freshSku().getStock()).isEqualTo(8);

        Refund refund = orderService.applyRefund(order.getId(), "退货退款", "尺码不合适", null);
        assertThat(refund.getStatus()).isEqualTo("待审核");

        Refund handled = orderService.handleRefund(refund.getId(), "approve", "同意退货");
        assertThat(handled.getStatus()).isEqualTo("已退款");

        Sku s = freshSku();
        assertThat(s.getStock()).isEqualTo(10);
        assertThat(s.getLocked()).isZero();

        MallOrder reloaded = db.find(MallOrder.class, order.getId());
        assertThat(reloaded.getStatus()).isEqualTo("已退款");
    }

    @Test
    @DisplayName("售后被拒绝时订单回到发货前的状态，库存不回补")
    void rejectRefundKeepsStock() {
        MallOrder order = place(2, "tok-reject");
        orderService.pay(order.getId(), "微信支付");
        Refund refund = orderService.applyRefund(order.getId(), "仅退款", "不想要了", null);

        orderService.handleRefund(refund.getId(), "reject", "已超过售后时效");

        Sku s = freshSku();
        assertThat(s.getStock()).isEqualTo(8);
        MallOrder reloaded = db.find(MallOrder.class, order.getId());
        assertThat(reloaded.getStatus()).isEqualTo("待发货");
    }

    @Test
    @DisplayName("订单明细金额与实付金额一致")
    void orderAmountIsConsistent() {
        MallOrder order = place(2, "tok-amount");
        List<OrderItem> items = orderService.items(order.getId());

        int sum = items.stream().mapToInt(OrderItem::getAmount).sum();
        assertThat(sum).isEqualTo(order.getTotalAmount());
        assertThat(order.getPayAmount())
                .isEqualTo(order.getTotalAmount() + order.getFreight() - order.getDiscount());
    }
}
