package com.novamall.mall;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * NovaMall 交易中台
 * 技术栈：Java 17 · Spring Boot 3.2 · Spring Data JPA · H2 · TypeScript 前端
 */
@SpringBootApplication
@EnableScheduling
public class MallApplication {
    public static void main(String[] args) {
        SpringApplication.run(MallApplication.class, args);
    }
}
