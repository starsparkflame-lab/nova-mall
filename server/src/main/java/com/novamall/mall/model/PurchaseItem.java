package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

/** 采购单明细 */
@Entity
@Table(name = "pur_order_item")
@Getter
@Setter
public class PurchaseItem {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 32)
    private String orderId;

    @Column(length = 24)
    private String skuId;

    @Column(length = 96)
    private String skuName;

    @Column(length = 64)
    private String spec;

    private Integer qty;

    /** 进价（分） */
    private Integer costPrice;

    /** 小计（分） */
    private Integer amount;

    /** 已入库数量 */
    private Integer receivedQty;

    public PurchaseItem() {
    }
}
