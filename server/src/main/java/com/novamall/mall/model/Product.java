package com.novamall.mall.model;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 商品 SPU */
@Entity
@Table(name = "prd_product")
@Getter
@Setter
public class Product {
    @Id
    @Column(length = 16)
    private String id;

    @Column(nullable = false, length = 96)
    private String name;

    @Column(length = 24)
    private String category;

    @Column(length = 32)
    private String brand;

    @JsonProperty("status")
    @Column(length = 16)
    private String saleStatus;

    private Integer priceMin;
    private Integer priceMax;
    private Integer sales;
    private Double rating;

    @Column(length = 4000)
    private String description;

    @Column(length = 64)
    private String tags;

    private LocalDateTime created;
    private LocalDateTime updated;

    public Product() {
    }
}
