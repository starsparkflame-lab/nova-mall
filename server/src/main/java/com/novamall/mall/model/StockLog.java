package com.novamall.mall.model;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 库存流水（可追溯每一次库存变动） */
@Entity
@Table(name = "prd_stock_log")
@Getter
@Setter
public class StockLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 20)
    private String skuId;

    @Column(length = 96)
    private String skuName;

    /** 入库 / 锁定 / 释放 / 出库扣减 / 退款回补 / 盘点 */
    @JsonProperty("type")
    @Column(length = 16)
    private String bizType;

    private Integer qty;
    private Integer before;
    private Integer after;

    @Column(length = 24)
    private String orderNo;

    @Column(length = 32)
    private String operator;

    @Column(length = 128)
    private String remark;

    private LocalDateTime at;

    public StockLog() {
    }

    public StockLog(String skuId, String skuName, String bizType, Integer qty, Integer before, Integer after,
                    String orderNo, String operator, String remark) {
        this.skuId = skuId;
        this.skuName = skuName;
        this.bizType = bizType;
        this.qty = qty;
        this.before = before;
        this.after = after;
        this.orderNo = orderNo;
        this.operator = operator;
        this.remark = remark;
        this.at = LocalDateTime.now();
    }
}
