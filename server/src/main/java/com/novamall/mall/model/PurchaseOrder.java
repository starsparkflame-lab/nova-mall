package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 采购单 */
@Entity
@Table(name = "pur_order")
@Getter
@Setter
public class PurchaseOrder {
    @Id
    @Column(length = 32)
    private String id;

    @Column(length = 24)
    private String supplierId;

    @Column(length = 64)
    private String supplierName;

    /** 待审核 / 已审核 / 已入库 / 已取消 */
    @Column(length = 16)
    private String status;

    /** 总件数 */
    private Integer totalQty;

    /** 采购总金额（分） */
    private Integer totalAmount;

    @Column(length = 32)
    private String buyer;

    @Column(length = 128)
    private String remark;

    /** 收货仓库 */
    @Column(length = 16)
    private String warehouseId;

    private LocalDateTime createdAt;

    private LocalDateTime approvedAt;

    private LocalDateTime receivedAt;

    public PurchaseOrder() {
    }
}
