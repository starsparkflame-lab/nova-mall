package com.novamall.mall.config;

import com.novamall.mall.security.AuthInterceptor;
import com.novamall.mall.security.AuthorizationInterceptor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * 拦截器顺序：先认证（AuthInterceptor），再授权（AuthorizationInterceptor）。
 * 静态资源交给 Spring Boot 默认策略（classpath:/static/）。
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final AuthInterceptor authInterceptor;
    private final AuthorizationInterceptor authorizationInterceptor;

    public WebConfig(AuthInterceptor authInterceptor, AuthorizationInterceptor authorizationInterceptor) {
        this.authInterceptor = authInterceptor;
        this.authorizationInterceptor = authorizationInterceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(authInterceptor)
                .addPathPatterns("/api/**")
                .excludePathPatterns(
                        "/api/auth/login",
                        "/api/auth/register",
                        "/api/auth/member-register",
                        "/api/auth/member-login",
                        "/api/shop/login",
                        "/api/auth/demo-accounts",
                        "/api/ping",
                        "/api/health"
                )
                .order(1);

        registry.addInterceptor(authorizationInterceptor)
                .addPathPatterns("/api/**")
                .excludePathPatterns(
                        "/api/auth/login",
                        "/api/auth/register",
                        "/api/auth/member-register",
                        "/api/auth/member-login",
                        "/api/shop/login",
                        "/api/auth/demo-accounts",
                        "/api/auth/me",
                        "/api/ping",
                        "/api/health",
                        "/api/refs"
                )
                .order(2);
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOriginPatterns("*")
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                .allowedHeaders("*")
                .maxAge(3600);
    }
}
