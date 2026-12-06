package com.novamall.mall.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

/** 仓库 */
@Entity
@Table(name = "wms_warehouse")
@Getter
@Setter
public class Warehouse {
    @Id
    @Column(length = 16)
    private String id;

    @Column(length = 48)
    private String name;

    @Column(length = 16)
    private String city;

    @Column(length = 32)
    private String manager;

    private Integer capacity;
    private Integer used;

    @Column(length = 16)
    private String status;

    public Warehouse() {
    }
}
