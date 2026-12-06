package com.novamall.mall.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

/** 口令摘要（演示环境使用加盐 SHA-256） */
public final class Sha {

    private static final String SALT = "nova-hrms$2026";

    private Sha() {
    }

    public static String hash(String raw) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] d = md.digest((SALT + raw).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(d);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public static boolean matches(String raw, String stored) {
        return stored != null && stored.equalsIgnoreCase(hash(raw));
    }
}

