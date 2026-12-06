package com.novamall.mall.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;
import java.util.Map;

/** 令牌校验拦截器 */
@Component
public class AuthInterceptor implements HandlerInterceptor {

    private final JwtUtil jwt;
    private final ObjectMapper mapper = new ObjectMapper();

    public AuthInterceptor(JwtUtil jwt) {
        this.jwt = jwt;
    }

    @Override
    public boolean preHandle(HttpServletRequest req, HttpServletResponse resp, Object handler) throws Exception {
        if ("OPTIONS".equalsIgnoreCase(req.getMethod())) return true;
        String auth = req.getHeader("Authorization");
        String token = auth != null && auth.startsWith("Bearer ") ? auth.substring(7) : req.getParameter("token");
        Map<String, Object> payload = jwt.verify(token);
        if (payload == null) {
            resp.setStatus(401);
            resp.setCharacterEncoding(StandardCharsets.UTF_8.name());
            resp.setContentType("application/json;charset=UTF-8");
            mapper.writeValue(resp.getWriter(), Map.of("error", "登录已过期，请重新登录"));
            return false;
        }
        AuthContext.set(new AuthContext.User(
                String.valueOf(payload.get("sub")),
                String.valueOf(payload.getOrDefault("name", "")),
                String.valueOf(payload.getOrDefault("role", "viewer")),
                String.valueOf(payload.getOrDefault("cats", ""))));
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest req, HttpServletResponse resp, Object handler, Exception ex) {
        AuthContext.clear();
    }
}

