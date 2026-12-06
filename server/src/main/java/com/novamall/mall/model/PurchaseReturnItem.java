package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

/** 采购退货明细 */
@Entity
@Table(name = "pur_return_item")
@Getter
@Setter
public class PurchaseReturnItem {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 32)
    private String returnId;

    @Column(length = 24)
    private String skuId;

    @Column(length = 96)
    private String skuName;

    @Column(length = 64)
    private String spec;

    private Integer qty;

    private Integer costPrice;

    private Integer amount;

    public PurchaseReturnItem() {
    }
}
