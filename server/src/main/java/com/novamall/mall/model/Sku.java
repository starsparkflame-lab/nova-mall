package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

/** SKU（最小库存单元） */
@Entity
@Table(name = "prd_sku")
@Getter
@Setter
public class Sku {
    @Id
    @Column(length = 20)
    private String id;

    @Column(length = 16)
    private String productId;

    @Column(length = 32)
    private String code;

    /** 规格，如：颜色:曜石黑;容量:256G */
    @Column(length = 96)
    private String spec;

    private Integer price;
    private Integer cost;

    /** 可用库存 */
    private Integer stock;

    /** 锁定库存（已下单未支付/未出库） */
    private Integer locked;

    @Column(length = 16)
    private String status;

    public Sku() {
    }
}
