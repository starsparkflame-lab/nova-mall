package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 会员收货地址 */
@Entity
@Table(name = "mbr_address")
@Getter
@Setter
public class MallAddress {
    @Id
    @Column(length = 24)
    private String id;

    @Column(length = 16)
    private String memberId;

    @Column(length = 32)
    private String receiver;

    @Column(length = 20)
    private String phone;

    /** 省市区 */
    @Column(length = 64)
    private String city;

    /** 详细地址 */
    @Column(length = 128)
    private String detail;

    private Boolean isDefault;

    private LocalDateTime createdAt;

    public MallAddress() {
    }
}
