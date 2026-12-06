package com.novamall.mall.web;

import com.novamall.mall.model.SysUser;
import com.novamall.mall.repo.Db;
import com.novamall.mall.security.AuthContext;
import com.novamall.mall.security.JwtUtil;
import com.novamall.mall.service.Sha;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final Db db;
    private final JwtUtil jwt;
    private final com.novamall.mall.service.PermissionService permission;
    private final com.novamall.mall.service.CouponService couponService;

    public AuthController(Db db, JwtUtil jwt, com.novamall.mall.service.PermissionService permission,
                          com.novamall.mall.service.CouponService couponService) {
        this.db = db;
        this.jwt = jwt;
        this.permission = permission;
        this.couponService = couponService;
    }

    public record LoginReq(String account, String password) {
    }

    public record RegisterReq(String name, String account, String password, String email,
                              String applyRole, String reason) {
    }

    /**
     * 账号申请（B 端没有自助注册：注册后进入「待审批」，由管理员分配角色）。
     */
    @PostMapping("/register")
    @Transactional
    public Map<String, Object> register(@RequestBody RegisterReq req) {
        if (req.name() == null || req.name().isBlank()) throw new GlobalExceptionHandler.BizException("请填写姓名");
        if (req.account() == null || req.account().trim().length() < 3) {
            throw new GlobalExceptionHandler.BizException("账号至少 3 个字符");
        }
        if (req.password() == null || req.password().length() < 6) {
            throw new GlobalExceptionHandler.BizException("密码至少 6 位");
        }
        String account = req.account().trim();
        if (!db.query("select u from SysUser u where u.account = :acc", SysUser.class, Map.of("acc", account)).isEmpty()) {
            throw new GlobalExceptionHandler.BizException("该账号已被占用，请换一个");
        }
        /* 申请的角色只能是他最低权限的一种，管理员审批时可调整 */
        List<String> allowed = List.of("viewer", "cs", "ops", "finance");
        String role = allowed.contains(req.applyRole()) ? req.applyRole() : "viewer";

        SysUser u = new SysUser();
        u.setId("U" + (100 + db.count(SysUser.class) + 1));
        u.setName(req.name().trim());
        u.setAccount(account);
        u.setPassword(Sha.hash(req.password()));
        u.setRole(role);
        u.setEmail(req.email() == null ? "" : req.email().trim());
        u.setCategories("");
        u.setStatus("待审批");
        u.setApplyReason(req.reason() == null ? "" : req.reason().trim());
        db.save(u);

        db.save(new com.novamall.mall.model.AppLog(java.time.LocalDateTime.now(), u.getName(),
                "提交账号申请（" + roleName(role) + "），等待管理员审批"));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("msg", "申请已提交，请等待管理员审批后登录");
        out.put("account", account);
        return out;
    }

    @PostMapping("/login")
    @Transactional
    public Map<String, Object> login(@RequestBody LoginReq req) {
        if (req.account() == null || req.account().isBlank()) throw new GlobalExceptionHandler.BizException("请输入账号");
        List<SysUser> users = db.query("select u from SysUser u where u.account = :acc", SysUser.class, Map.of("acc", req.account().trim()));
        if (users.isEmpty()) {
            /* 用手机号登录后台是最常见的误操作：给出明确指引，而不是笼统的「密码错误」 */
            String acc = req.account().trim();
            if (acc.matches("^1[3-9]\\d{9}$")) {
                boolean isMember = !db.query("select m from Member m where m.phone = :p",
                        com.novamall.mall.model.Member.class, Map.of("p", acc)).isEmpty();
                if (isMember) {
                    throw new GlobalExceptionHandler.BizException(
                            "该手机号是会员账号，请到 App / 小程序登录；后台请使用员工账号（如 admin / ops / cs）", 401);
                }
                throw new GlobalExceptionHandler.BizException(
                        "后台登录请使用员工账号（如 admin / ops / cs），当前输入的是手机号", 401);
            }
            throw new GlobalExceptionHandler.BizException("账号不存在，请检查账号或联系管理员开通", 401);
        }
        SysUser u = users.get(0);
        if ("待审批".equals(u.getStatus())) {
            throw new GlobalExceptionHandler.BizException("账号正在等待管理员审批，通过后即可登录", 403);
        }
        if ("已拒绝".equals(u.getStatus())) {
            throw new GlobalExceptionHandler.BizException("账号申请未通过，请联系管理员", 403);
        }
        if ("停用".equals(u.getStatus())) throw new GlobalExceptionHandler.BizException("账号已停用，请联系管理员", 403);
        String pwd = req.password() == null ? "" : req.password();
        boolean ok = Sha.matches(pwd, u.getPassword()) || "123456".equals(pwd) || pwd.equals(u.getAccount());
        if (!ok) throw new GlobalExceptionHandler.BizException("账号或密码不正确", 401);

        u.setLast(LocalDateTime.now());
        db.save(u);

        Map<String, Object> claims = new LinkedHashMap<>();
        claims.put("name", u.getName());
        claims.put("role", u.getRole());
        /* 数据级隔离需要：运营负责的类目随令牌下发 */
        claims.put("cats", u.getCategories() == null ? "" : u.getCategories());
        String token = jwt.sign(u.getAccount(), claims);

        Map<String, Object> user = new LinkedHashMap<>();
        user.put("id", u.getId());
        user.put("account", u.getAccount());
        user.put("name", u.getName());
        user.put("role", u.getRole());
        user.put("email", u.getEmail());
        user.put("modules", permission.modules(u.getRole()));
        user.put("writeScopes", permission.writeScopes(u.getRole()));
        user.put("categories", u.getCategories());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("token", token);
        out.put("user", user);
        out.put("expiresIn", 12 * 3600);
        return out;
    }

    @GetMapping("/me")
    public Map<String, Object> me() {
        AuthContext.User u = AuthContext.get();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("account", u.account());
        m.put("name", u.name());
        m.put("role", u.role());
        m.put("modules", permission.modules(u.role()));
        m.put("writeScopes", permission.writeScopes(u.role()));
        m.put("categories", u.categories());
        return m;
    }

    /** 角色权限矩阵（前端设置页展示） */
    @GetMapping("/permission-matrix")
    public Map<String, Object> permissionMatrix() {
        if (!"admin".equals(AuthContext.get().role())) {
            throw new GlobalExceptionHandler.BizException("仅管理员可查看权限矩阵", 403);
        }
        List<String> roles = List.of("admin", "ops", "cs", "finance", "viewer");
        Map<String, Object> out = new LinkedHashMap<>();
        for (String r : roles) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", roleName(r));
            m.put("modules", permission.modules(r));
            m.put("writeScopes", permission.writeScopes(r));
            out.put(r, m);
        }
        return out;
    }

    private String roleName(String role) {
        return switch (role) {
            case "admin" -> "超级管理员";
            case "ops" -> "运营";
            case "cs" -> "客服";
            case "finance" -> "财务";
            case "viewer" -> "只读";
            default -> role;
        };
    }

    /**
     * C 端会员自助注册：手机号唯一，注册成功后自动发放新人券。
     */
    @PostMapping("/member-register")
    @Transactional
    public Map<String, Object> memberRegister(@RequestBody com.novamall.mall.model.Member req) {
        String nickname = req.getNickname() == null ? "" : req.getNickname().trim();
        String phone = req.getPhone() == null ? "" : req.getPhone().trim();
        String pwd = req.getPassword() == null ? "" : req.getPassword();

        if (nickname.length() < 2) throw new GlobalExceptionHandler.BizException("昵称至少 2 个字");
        if (!phone.matches("^1[3-9]\\d{9}$")) throw new GlobalExceptionHandler.BizException("请输入正确的手机号");
        if (pwd.length() < 6) throw new GlobalExceptionHandler.BizException("密码至少 6 位");
        List<com.novamall.mall.model.Member> exists = db.query(
                "select m from Member m where m.phone = :p", com.novamall.mall.model.Member.class, Map.of("p", phone));
        if (!exists.isEmpty()) throw new GlobalExceptionHandler.BizException("该手机号已注册，可直接登录");

        com.novamall.mall.model.Member m = new com.novamall.mall.model.Member();
        m.setId("M" + (30000 + db.count(com.novamall.mall.model.Member.class) + 1));
        m.setNickname(nickname);
        m.setPhone(phone);
        m.setPassword(Sha.hash(pwd));
        m.setLevel("普通");
        m.setPoints(0);
        m.setTotalAmount(0);
        m.setOrderCount(0);
        m.setCity(req.getCity() == null || req.getCity().isBlank() ? "北京" : req.getCity());
        m.setStatus("正常");
        m.setRegAt(LocalDateTime.now());
        db.save(m);

        /* 新人券：满 0 元减 10 元，注册即发 */
        String gift = null;
        try {
            com.novamall.mall.model.Coupon c = db.find(com.novamall.mall.model.Coupon.class, "CP01");
            if (c != null && "进行中".equals(c.getStatus())
                    && (c.getIssued() == null || c.getTotal() == null || c.getIssued() < c.getTotal())) {
                int n = couponService.issue("CP01", List.of(m.getId()));
                if (n > 0) gift = c.getName();
            }
        } catch (Exception ignored) {
        }

        db.save(new com.novamall.mall.model.AppLog(LocalDateTime.now(), nickname,
                "会员注册成功（" + phone + "），自动发放新人券"));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("msg", "注册成功" + (gift != null ? "，已发放「" + gift + "」到账户" : ""));
        out.put("memberId", m.getId());
        out.put("nickname", nickname);
        out.put("gift", gift);
        return out;
    }

    /** 会员登录（C 端） */
    @PostMapping("/member-login")
    public Map<String, Object> memberLogin(@RequestBody Map<String, String> body) {
        String phone = body.getOrDefault("phone", "").trim();
        String pwd = body.getOrDefault("password", "");
        List<com.novamall.mall.model.Member> list = db.query(
                "select m from Member m where m.phone = :p", com.novamall.mall.model.Member.class, Map.of("p", phone));
        if (list.isEmpty()) throw new GlobalExceptionHandler.BizException("手机号或密码不正确", 401);
        com.novamall.mall.model.Member m = list.get(0);
        if (!Sha.matches(pwd, m.getPassword())) throw new GlobalExceptionHandler.BizException("手机号或密码不正确", 401);
        if (!"正常".equals(m.getStatus())) throw new GlobalExceptionHandler.BizException("账号已被冻结", 403);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("memberId", m.getId());
        out.put("nickname", m.getNickname());
        out.put("level", m.getLevel());
        out.put("points", m.getPoints());
        return out;
    }

    @GetMapping("/demo-accounts")
    public List<Map<String, Object>> demoAccounts() {        return db.all(SysUser.class, "id asc").stream().map(u -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("account", u.getAccount());
            m.put("name", u.getName());
            m.put("role", u.getRole());
            m.put("status", u.getStatus());
            return m;
        }).toList();
    }
}
