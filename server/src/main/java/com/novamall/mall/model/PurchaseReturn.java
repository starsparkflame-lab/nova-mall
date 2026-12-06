package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 采购退货单（退给供应商） */
@Entity
@Table(name = "pur_return")
@Getter
@Setter
public class PurchaseReturn {
    @Id
    @Column(length = 32)
    private String id;

    /** 原采购单 */
    @Column(length = 32)
    private String purchaseId;

    @Column(length = 24)
    private String supplierId;

    @Column(length = 64)
    private String supplierName;

    /** 待审核 / 已退货 / 已取消 */
    @Column(length = 16)
    private String status;

    private Integer totalQty;

    /** 退货金额（分） */
    private Integer totalAmount;

    @Column(length = 128)
    private String reason;

    @Column(length = 32)
    private String operator;

    private LocalDateTime createdAt;

    private LocalDateTime doneAt;

    public PurchaseReturn() {
    }
}
