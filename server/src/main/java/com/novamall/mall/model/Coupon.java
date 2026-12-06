package com.novamall.mall.model;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * 优惠券模板。
 * 规则维度：类型（满减 / 折扣 / 无门槛）、门槛、适用范围（全场 / 指定类目）、
 * 发行量、每人限领、有效期、叠加策略。
 */
@Entity
@Table(name = "mkt_coupon")
@Getter
@Setter
public class Coupon {
    @Id
    @Column(length = 16)
    private String id;

    @Column(nullable = false, length = 64)
    private String name;

    /** 满减 / 折扣 / 无门槛 */
    @JsonProperty("type")
    @Column(length = 16)
    private String couponType;

    /** 使用门槛（分），0 表示无门槛 */
    private Integer threshold;

    /** 满减金额（分） */
    private Integer amount;

    /** 折扣力度，85 表示 8.5 折 */
    private Integer discount;

    /** 折扣券最高抵扣（分），0 表示不封顶 */
    private Integer maxDiscount;

    /** 适用范围：全场 / 类目 */
    @Column(length = 16)
    private String scope;

    /** 类目名（scope=类目时生效） */
    @Column(length = 24)
    private String category;

    /** 发行总量 */
    private Integer total;

    /** 已领取数量 */
    private Integer issued;

    /** 已使用数量 */
    private Integer used;

    /** 每人限领 */
    private Integer perLimit;

    /** 叠加策略：独立 / 可与折扣券叠加 */
    @Column(length = 24)
    private String stackRule;

    private LocalDateTime startAt;
    private LocalDateTime endAt;

    /** 进行中 / 未开始 / 已结束 / 已停用 */
    @Column(length = 16)
    private String status;

    @Column(length = 128)
    private String remark;

    public Coupon() {
    }
}
