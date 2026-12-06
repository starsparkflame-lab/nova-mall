package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 发货单 / 物流 */
@Entity
@Table(name = "trd_shipment")
@Getter
@Setter
public class Shipment {
    @Id
    @Column(length = 32)
    private String id;

    @Column(length = 32)
    private String orderId;

    @Column(length = 24)
    private String express;

    @Column(length = 32)
    private String waybill;

    @Column(length = 16)
    private String warehouseId;

    @Column(length = 16)
    private String status;

    @Column(length = 32)
    private String operator;

    private LocalDateTime shippedAt;
    private LocalDateTime receivedAt;

    public Shipment() {
    }
}
