package com.novamall.mall.web;

import java.util.List;

/** 通用传输对象 */
public class Dto {

    public record Page<T>(long total, List<T> items) {
    }

    public record Ok(boolean ok, String msg) {
        public static Ok of(String msg) {
            return new Ok(true, msg);
        }
    }

    public record Id(String id) {
    }
}

