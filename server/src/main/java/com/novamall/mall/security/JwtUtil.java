package com.novamall.mall.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 轻量 JWT（HS256）实现，无第三方依赖。
 */
@Component
public class JwtUtil {

    private static final Base64.Encoder ENC = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder DEC = Base64.getUrlDecoder();
    private static final ObjectMapper M = new ObjectMapper();

    private final byte[] secret;
    private final long ttlMillis;

    public JwtUtil(@Value("${app.jwt.secret}") String secret,
                   @Value("${app.jwt.ttl-hours:12}") long ttlHours) {
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
        this.ttlMillis = ttlHours * 3600_000L;
    }

    public String sign(String subject, Map<String, Object> extra) {
        try {
            Map<String, Object> header = Map.of("alg", "HS256", "typ", "JWT");
            Map<String, Object> payload = new LinkedHashMap<>(extra);
            payload.put("sub", subject);
            payload.put("iat", System.currentTimeMillis() / 1000);
            payload.put("exp", (System.currentTimeMillis() + ttlMillis) / 1000);

            String h = ENC.encodeToString(M.writeValueAsBytes(header));
            String p = ENC.encodeToString(M.writeValueAsBytes(payload));
            String data = h + "." + p;
            return data + "." + ENC.encodeToString(hmac(data));
        } catch (Exception e) {
            throw new IllegalStateException("签发令牌失败", e);
        }
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> verify(String token) {
        if (token == null) return null;
        String[] parts = token.split("\\.");
        if (parts.length != 3) return null;
        try {
            String data = parts[0] + "." + parts[1];
            if (!java.security.MessageDigest.isEqual(hmac(data), DEC.decode(parts[2]))) return null;
            Map<String, Object> payload = M.readValue(DEC.decode(parts[1]), Map.class);
            Object exp = payload.get("exp");
            if (exp instanceof Number && ((Number) exp).longValue() * 1000 < System.currentTimeMillis()) return null;
            return payload;
        } catch (Exception e) {
            return null;
        }
    }

    private byte[] hmac(String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret, "HmacSHA256"));
        return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
    }
}

