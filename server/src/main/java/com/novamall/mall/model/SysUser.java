package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 后台账号 */
@Entity
@Table(name = "sys_user")
@Getter
@Setter
public class SysUser {
    @Id
    @Column(length = 16)
    private String id;

    @Column(length = 32)
    private String name;

    @Column(length = 32, unique = true)
    private String account;

    @Column(length = 128)
    private String password;

    /** admin / ops / cs / finance / viewer */
    @Column(length = 16)
    private String role;

    @Column(length = 48)
    private String email;

    /** 负责类目（逗号分隔），空表示不限；用于运营的数据级隔离 */
    @Column(length = 128)
    private String categories;

    /** 账号申请理由（注册时填写） */
    @Column(length = 256)
    private String applyReason;

    @Column(length = 16)
    private String status;

    private LocalDateTime last;

    public SysUser() {
    }
}
