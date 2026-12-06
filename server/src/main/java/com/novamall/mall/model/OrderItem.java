package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

/** 订单明细（下单时对商品标题、规格、单价做快照） */
@Entity
@Table(name = "trd_order_item")
@Getter
@Setter
public class OrderItem {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 32)
    private String orderId;

    @Column(length = 20)
    private String skuId;

    @Column(length = 16)
    private String productId;

    @Column(length = 96)
    private String title;

    @Column(length = 96)
    private String spec;

    private Integer price;
    private Integer qty;
    private Integer amount;

    @Column(length = 16)
    private String refundStatus;

    public OrderItem() {
    }
}
