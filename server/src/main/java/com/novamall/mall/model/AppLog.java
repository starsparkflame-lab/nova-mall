package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 操作日志 */
@Entity
@Table(name = "sys_log")
@Getter
@Setter
public class AppLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private LocalDateTime at;

    @Column(length = 32)
    private String who;

    @Column(length = 512)
    private String text;

    public AppLog() {
    }

    public AppLog(LocalDateTime at, String who, String text) {
        this.at = at;
        this.who = who;
        this.text = text;
    }
}
