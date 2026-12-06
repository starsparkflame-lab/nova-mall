package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 供应商 */
@Entity
@Table(name = "pur_supplier")
@Getter
@Setter
public class Supplier {
    @Id
    @Column(length = 24)
    private String id;

    @Column(length = 64)
    private String name;

    /** 主营类目 */
    @Column(length = 32)
    private String category;

    @Column(length = 32)
    private String contact;

    @Column(length = 20)
    private String phone;

    /** 结算方式：现结 / 月结30天 / 月结60天 */
    @Column(length = 16)
    private String settleType;

    /** 评级 A/B/C */
    @Column(length = 4)
    private String rating;

    @Column(length = 16)
    private String status;

    private LocalDateTime createdAt;

    public Supplier() {
    }
}
