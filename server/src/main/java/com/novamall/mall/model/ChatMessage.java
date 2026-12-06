package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 聊天消息 */
@Entity
@Table(name = "im_message")
@Getter
@Setter
public class ChatMessage {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 24)
    private String conversationId;

    /** member / cs / system */
    @Column(length = 12)
    private String senderType;

    @Column(length = 32)
    private String senderId;

    @Column(length = 48)
    private String senderName;

    @Column(length = 1000)
    private String content;

    /** text / order / product */
    @Column(length = 12)
    private String msgType;

    /** 卡片数据 JSON（订单号、商品名、金额等） */
    @Column(length = 2000)
    private String payload;

    /** 图片消息的 dataURL（压缩后的 base64） */
    @Lob
    @Column(columnDefinition = "CLOB")
    private String imageData;

    /** 对方是否已读 */
    private Boolean readFlag;

    private LocalDateTime at;

    public ChatMessage() {
    }
}
