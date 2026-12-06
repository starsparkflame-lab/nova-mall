package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 会员持有的优惠券（领券记录） */
@Entity
@Table(name = "mkt_user_coupon")
@Getter
@Setter
public class UserCoupon {
    @Id
    @Column(length = 24)
    private String id;

    @Column(length = 16)
    private String couponId;

    @Column(length = 16)
    private String memberId;

    @Column(length = 48)
    private String memberName;

    /** 未使用 / 已使用 / 已过期 */
    @Column(length = 16)
    private String status;

    private LocalDateTime gotAt;
    private LocalDateTime usedAt;

    @Column(length = 32)
    private String orderId;

    /** 实际抵扣金额（分） */
    private Integer discountAmount;

    public UserCoupon() {
    }
}
