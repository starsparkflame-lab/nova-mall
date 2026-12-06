package com.novamall.mall.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.novamall.mall.service.PermissionService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 授权拦截器：在认证之后校验「这个角色能不能访问这个模块 / 执行这个写操作」。
 * 前端隐藏菜单只是体验，真正的边界在这里。
 */
@Component
public class AuthorizationInterceptor implements HandlerInterceptor {

    private final PermissionService permission;
    private final ObjectMapper mapper = new ObjectMapper();

    public AuthorizationInterceptor(PermissionService permission) {
        this.permission = permission;
    }

    @Override
    public boolean preHandle(HttpServletRequest req, HttpServletResponse resp, Object handler) throws Exception {
        String path = req.getRequestURI();
        if (!path.startsWith("/api")) return true;

        AuthContext.User user = AuthContext.get();
        String role = user.role();
        String method = req.getMethod();

        /*
         * 0. 会员端接口只接受会员身份。
         * 后台角色误访问 /api/shop/** 时报 403「无权访问」会让人以为权限配错了，
         * 实际是走错入口 —— 用 400 明确告诉调用方。
         */
        if (path.startsWith("/api/shop/")
                && !path.startsWith("/api/shop/login")
                && !path.startsWith("/api/shop/register")
                && !"member".equals(role)) {
            return reject(resp, 400, "这是会员端接口，当前登录的是后台账号（" + role + "），请改用后台对应功能", "WRONG_PORTAL");
        }

        /* 1. 模块级读取权限 */
        String module = permission.moduleOf(path);
        if (!permission.canAccessModule(role, module)) {
            return reject(resp, 403, "当前角色（" + role + "）无权访问「" + moduleName(module) + "」");
        }

        /* 2. 写操作权限 */
        String scope = permission.writeScopeOf(method, path);
        if (scope != null && !permission.canWrite(role, scope)) {
            return reject(resp, 403, "当前角色（" + role + "）没有「" + moduleName(scope) + "」的操作权限");
        }

        return true;
    }

    private boolean reject(HttpServletResponse resp, int status, String msg) throws Exception {
        return reject(resp, status, msg, "FORBIDDEN");
    }

    private boolean reject(HttpServletResponse resp, int status, String msg, String code) throws Exception {
        resp.setStatus(status);
        resp.setCharacterEncoding(StandardCharsets.UTF_8.name());
        resp.setContentType("application/json;charset=UTF-8");
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", msg);
        body.put("ok", false);
        body.put("code", code);
        mapper.writeValue(resp.getWriter(), body);
        return false;
    }

    private String moduleName(String key) {
        if (key == null) return "公共资源";
        return switch (key) {
            case "dashboard" -> "经营看板";
            case "products" -> "商品中心";
            case "inventory" -> "库存中心";
            case "orders" -> "订单中心";
            case "fulfillment" -> "履约发货";
            case "afterSale" -> "售后管理";
            case "marketing" -> "营销中心";
            case "members" -> "会员运营";
            case "finance" -> "财务对账";
            case "reports" -> "数据报表";
            case "settings" -> "系统设置";
            default -> key;
        };
    }
}
