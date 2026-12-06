package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 客服会话（一个会员一条主会话） */
@Entity
@Table(name = "im_conversation")
@Getter
@Setter
public class Conversation {
    @Id
    @Column(length = 24)
    private String id;

    @Column(length = 16)
    private String memberId;

    @Column(length = 48)
    private String memberName;

    /** 主题：订单咨询 / 售后 / 商品咨询 */
    @Column(length = 32)
    private String subject;

    @Column(length = 32)
    private String orderId;

    @Column(length = 256)
    private String lastMessage;

    private LocalDateTime lastAt;

    /** 会员未读数（客服发的还没看） */
    private Integer memberUnread;

    /** 客服未读数（会员发的还没看） */
    private Integer csUnread;

    @Column(length = 16)
    private String status;

    /** 当前接待客服 */
    @Column(length = 32)
    private String assignee;

    @Column(length = 32)
    private String assigneeName;

    private LocalDateTime createdAt;

    public Conversation() {
    }
}
