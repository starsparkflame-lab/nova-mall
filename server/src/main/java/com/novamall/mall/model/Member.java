package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 会员 */
@Entity
@Table(name = "mbr_member")
@Getter
@Setter
public class Member {
    @Id
    @Column(length = 16)
    private String id;

    @Column(length = 48)
    private String nickname;

    @Column(length = 20)
    private String phone;

    /** 会员登录密码（加盐哈希），支持 C 端自助注册 */
    @Column(length = 128)
    private String password;

    @Column(length = 16)
    private String level;

    private Integer points;
    private Integer totalAmount;
    private Integer orderCount;

    @Column(length = 16)
    private String city;

    /** 专属客服（账号），订单与售后默认由他跟进 */
    @Column(length = 32)
    private String serviceAgent;

    @Column(length = 32)
    private String serviceAgentName;

    @Column(length = 16)
    private String status;

    private LocalDateTime regAt;
    private LocalDateTime lastOrderAt;

    public Member() {
    }
}
