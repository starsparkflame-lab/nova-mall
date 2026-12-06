package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * 订单主表
 * 状态机：待支付 → 待发货 → 待收货 → 已完成
 *         ↘ 已取消      ↘ 退款中 → 已退款
 */
@Entity
@Table(name = "trd_order")
@Getter
@Setter
public class MallOrder {
    @Id
    @Column(length = 32)
    private String id;

    @Column(length = 16)
    private String memberId;

    @Column(length = 48)
    private String memberName;

    @Column(length = 16)
    private String status;

    /** 应付金额（分） */
    private Integer payAmount;
    private Integer totalAmount;
    private Integer discount;
    private Integer freight;
    private Integer itemCount;

    @Column(length = 16)
    private String payType;

    @Column(length = 32)
    private String receiver;

    @Column(length = 20)
    private String phone;

    @Column(length = 256)
    private String address;

    @Column(length = 16)
    private String warehouseId;

    @Column(length = 64)
    private String channel;

    private LocalDateTime createdAt;
    private LocalDateTime paidAt;
    private LocalDateTime shippedAt;
    private LocalDateTime finishedAt;
    private LocalDateTime closedAt;

    @Column(length = 256)
    private String remark;

    /** 使用的优惠券（逗号分隔，最多 2 张） */
    @Column(length = 48)
    private String couponIds;

    /** 优惠券抵扣金额（分） */
    private Integer couponAmount;

    /** 使用的积分数（1 积分 = 1 分） */
    private Integer pointsUsed;

    /** 积分抵扣金额（分） */
    private Integer pointsDiscount;

    /** 幂等键：同一 token 重复提交返回同一订单 */
    @Column(length = 64)
    private String clientToken;

    public MallOrder() {
    }
}
