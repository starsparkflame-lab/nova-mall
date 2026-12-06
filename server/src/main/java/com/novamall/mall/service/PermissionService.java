package com.novamall.mall.service;

import org.springframework.stereotype.Service;

import java.util.*;

/**
 * RBAC 权限定义。
 *
 * 三层控制：
 * 1. 模块级（读）：每个角色只能访问授权模块的接口，越权直接 403；
 * 2. 操作级（写）：GET 之外的请求再校验一次写权限，只读角色一律拒绝；
 * 3. 前端：登录后返回 modules / writeScopes，用于渲染菜单与按钮。
 *
 * 设计原则：前端只负责「不显示」，真正的边界在服务端。
 */
@Service
public class PermissionService {

    public static final List<String> ALL_MODULES = List.of(
            "dashboard", "products", "inventory", "orders", "fulfillment", "afterSale",
            "marketing", "members", "finance", "reports", "settings", "chat", "purchase");

    /** C 端会员只拥有商城模块，与后台完全隔离 */
    public static final String SHOP_MODULE = "shop";

    /** 角色 → 可访问模块 */
    private static final Map<String, Set<String>> MODULES = Map.of(
            "admin", new LinkedHashSet<>(ALL_MODULES),
            "ops", new LinkedHashSet<>(List.of("dashboard", "products", "inventory", "orders",
                    "fulfillment", "afterSale", "marketing", "members", "reports", "chat", "purchase")),
            "cs", new LinkedHashSet<>(List.of("dashboard", "orders", "afterSale", "members", "chat")),
            "finance", new LinkedHashSet<>(List.of("dashboard", "orders", "afterSale", "finance", "reports")),
            "viewer", new LinkedHashSet<>(List.of("dashboard", "reports")),
            "member", new LinkedHashSet<>(List.of(SHOP_MODULE))
    );

    /** 角色 → 可执行写操作的范围 */
    private static final Map<String, Set<String>> WRITE = Map.of(
            /* 超级管理员拥有全部模块的写权限：直接取 ALL_MODULES，避免新增模块时漏配 */
            "admin", new LinkedHashSet<>(ALL_MODULES),
            "ops", new LinkedHashSet<>(List.of("products", "inventory", "orders", "fulfillment",
                    "afterSale", "marketing", "chat", "purchase")),
            "cs", new LinkedHashSet<>(List.of("afterSale", "chat")),
            "finance", new LinkedHashSet<>(List.of("afterSale")),
            "viewer", Collections.emptySet(),
            "member", new LinkedHashSet<>(List.of(SHOP_MODULE))
    );

    /** 路径前缀 → 模块（按最长前缀匹配） */
    private static final String[][] PATH_MODULE = {
            {"/api/dashboard", "dashboard"},
            {"/api/products", "products"},
            {"/api/skus", "inventory"},
            {"/api/stock-logs", "inventory"},
            {"/api/warehouses", "inventory"},
            {"/api/shipments", "fulfillment"},
            {"/api/orders", "orders"},
            {"/api/refunds", "afterSale"},
            {"/api/coupons", "marketing"},
            {"/api/user-coupons", "marketing"},
            {"/api/members", "members"},
            {"/api/reports", "reports"},
            {"/api/finance", "finance"},
            {"/api/users", "settings"},
            {"/api/logs", "settings"},
            {"/api/shop", "shop"},
            {"/api/chat", "chat"},
            {"/api/purchases", "purchase"},
            {"/api/purchase-returns", "purchase"},
            {"/api/suppliers", "purchase"}
    };

    public Set<String> modules(String role) {
        return MODULES.getOrDefault(role, Collections.emptySet());
    }

    public Set<String> writeScopes(String role) {
        return WRITE.getOrDefault(role, Collections.emptySet());
    }

    public boolean canAccessModule(String role, String module) {
        return module == null || modules(role).contains(module);
    }

    public boolean canWrite(String role, String scope) {
        return scope == null || writeScopes(role).contains(scope);
    }

    /** 从请求路径推断所属模块 */
    public String moduleOf(String path) {
        if (path == null) return null;
        String best = null;
        String hit = null;
        for (String[] row : PATH_MODULE) {
            if (path.startsWith(row[0]) && (best == null || row[0].length() > best.length())) {
                best = row[0];
                hit = row[1];
            }
        }
        if (hit != null) return hit;
        /* 未登记的接口（如 /api/refs）按公共资源处理 */
        return null;
    }

    /** 从「方法 + 路径」推断写操作范围 */
    public String writeScopeOf(String method, String path) {
        if (method == null || "GET".equalsIgnoreCase(method) || "OPTIONS".equalsIgnoreCase(method)) return null;
        if (path == null) return null;
        /* C 端商城的写操作统一归 shop 范围，不要落到后台的 orders / afterSale */
        if (path.startsWith("/api/shop")) return SHOP_MODULE;
        /* 客服聊天 */
        if (path.startsWith("/api/chat")) return "chat";
        if (path.startsWith("/api/purchases") || path.startsWith("/api/suppliers")
                || path.startsWith("/api/purchase-returns")) return "purchase";
        if (path.endsWith("/refund") || path.contains("/refunds/")) return "afterSale";
        if (path.contains("/orders/batch-ship") || path.endsWith("/ship")) return "fulfillment";
        if (path.contains("/orders")) return "orders";
        if (path.contains("/products") || path.contains("/skus")) return "products";
        if (path.contains("/coupons")) return "marketing";
        if (path.contains("/users")) return "settings";
        if (path.contains("/members")) return "members";
        return "admin";
    }

    /* ==================== 数据级隔离（ABAC） ==================== */

    /**
     * 当前登录人能看到的类目集合。
     * 返回 null 表示不限制（管理员 / 财务 / 只读，或运营未配置类目）。
     */
    public Set<String> myCategories() {
        String role = com.novamall.mall.security.AuthContext.role();
        String raw = com.novamall.mall.security.AuthContext.categories();
        if (!"ops".equals(role)) return null;
        if (raw == null || raw.isBlank()) return null;
        Set<String> set = new LinkedHashSet<>();
        for (String s : raw.split("[,，]")) {
            if (!s.isBlank()) set.add(s.trim());
        }
        return set.isEmpty() ? null : set;
    }

    /** 类目是否在当前人的数据范围内 */
    public boolean canSeeCategory(String category) {
        Set<String> mine = myCategories();
        return mine == null || category == null || mine.contains(category);
    }

    /**
     * 售后单的数据可见性：
     * - 客服（cs）：只能看到「分配给自己」或「尚未分配」的售后单；
     * - 其他角色：全部可见。
     */
    public boolean canSeeRefund(String assignee) {
        String role = com.novamall.mall.security.AuthContext.role();
        if (!"cs".equals(role)) return true;
        if (assignee == null || assignee.isBlank()) return true;
        return assignee.equals(com.novamall.mall.security.AuthContext.get().account());
    }

    /** 数据范围描述，给前端做提示 */
    public String dataScopeHint() {
        String role = com.novamall.mall.security.AuthContext.role();
        Set<String> cats = myCategories();
        if ("cs".equals(role)) return "仅显示分配给我和待领取的售后单";
        if (cats != null) return "仅显示我负责的类目：" + String.join(" / ", cats);
        return null;
    }
}
