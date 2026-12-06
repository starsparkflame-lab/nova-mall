package com.novamall.mall.security;

/** 当前请求的登录用户（ThreadLocal 持有） */
public class AuthContext {

    public record User(String account, String name, String role, String categories) {
    }

    private static final ThreadLocal<User> HOLDER = new ThreadLocal<>();

    public static void set(User u) {
        HOLDER.set(u);
    }

    public static User get() {
        User u = HOLDER.get();
        return u == null ? new User("guest", "访客", "viewer", "") : u;
    }

    public static String name() {
        return get().name();
    }

    public static String role() {
        return get().role();
    }

    public static String categories() {
        return get().categories();
    }

    public static void clear() {
        HOLDER.remove();
    }
}

