package com.novamall.mall.model;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 售后单（逆向流程：退款 / 退货退款 / 换货） */
@Entity
@Table(name = "trd_refund")
@Getter
@Setter
public class Refund {
    @Id
    @Column(length = 32)
    private String id;

    @Column(length = 32)
    private String orderId;

    private Long itemId;

    @Column(length = 48)
    private String memberName;

    @JsonProperty("type")
    @Column(length = 16)
    private String refundType;

    private Integer amount;

    @Column(length = 256)
    private String reason;

    /** 待审核 / 已同意 / 已拒绝 / 已退款 / 已完成 */
    private String status;

    @Column(length = 32)
    private String operator;

    /** 售后负责人（客服账号），CS 角色只能看到分配给自己的或未分配的 */
    @Column(length = 32)
    private String assignee;

    @Column(length = 32)
    private String assigneeName;

    @Column(length = 256)
    private String remark;

    private LocalDateTime createdAt;
    private LocalDateTime handledAt;

    public Refund() {
    }
}
