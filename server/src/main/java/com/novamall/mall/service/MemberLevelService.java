package com.novamall.mall.service;

import com.novamall.mall.model.AppLog;
import com.novamall.mall.model.Member;
import com.novamall.mall.repo.Db;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 会员成长体系。
 *
 * 规则：按累计消费金额（成功支付的订单金额，不含运费）自动升级，只升不降。
 *   普通  ¥0    起步
 *   白银  ¥500
 *   黄金  ¥2,000
 *   钻石  ¥5,000
 *
 * 触发点：订单支付成功、订单签收、退款冲账后重算。
 */
@Service
public class MemberLevelService {

    public record Level(String name, int threshold, String perk) {
    }

    public static final List<Level> LEVELS = List.of(
            new Level("普通", 0, "基础权益，享积分累计"),
            new Level("白银", 50_000, "专属客服，生日券"),
            new Level("黄金", 200_000, "95 折会员价，优先发货"),
            new Level("钻石", 500_000, "专属客服经理，免运费，优先售后")
    );

    private final Db db;

    public MemberLevelService(Db db) {
        this.db = db;
    }

    /** 等级折扣（百分比，100 表示不打折） */
    public int discountRate(String level) {
        if (level == null) return 100;
        return switch (level) {
            case "钻石" -> 90;
            case "黄金" -> 95;
            default -> 100;
        };
    }

    /** 钻石会员免运费 */
    public boolean freeShipping(String level) {
        return "钻石".equals(level);
    }

    public Level levelOf(int totalAmount) {
        Level hit = LEVELS.get(0);
        for (Level l : LEVELS) {
            if (totalAmount >= l.threshold()) hit = l;
        }
        return hit;
    }

    public int indexOf(String levelName) {
        for (int i = 0; i < LEVELS.size(); i++) {
            if (LEVELS.get(i).name().equals(levelName)) return i;
        }
        return 0;
    }

    /** 距离下一等级还差多少（分） */
    public Map<String, Object> progress(Member m) {
        int total = m.getTotalAmount() == null ? 0 : m.getTotalAmount();
        int idx = indexOf(m.getLevel());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("level", m.getLevel());
        out.put("totalAmount", total);
        out.put("levels", LEVELS.stream().map(l -> {
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("name", l.name());
            x.put("threshold", l.threshold());
            x.put("perk", l.perk());
            x.put("reached", total >= l.threshold());
            return x;
        }).toList());
        if (idx >= LEVELS.size() - 1) {
            out.put("maxLevel", true);
            out.put("nextLevel", null);
            out.put("need", 0);
            out.put("percent", 100);
            return out;
        }
        Level next = LEVELS.get(idx + 1);
        int curBase = LEVELS.get(idx).threshold();
        int span = Math.max(1, next.threshold() - curBase);
        int percent = (int) Math.min(100, Math.max(0, Math.round((total - curBase) * 100.0 / span)));
        out.put("maxLevel", false);
        out.put("nextLevel", next.name());
        out.put("nextThreshold", next.threshold());
        out.put("need", Math.max(0, next.threshold() - total));
        out.put("percent", percent);
        return out;
    }

    /**
     * 支付成功后累计消费，跨档自动升级。
     * @return 升级后的等级名；未升级返回 null
     */
    @Transactional
    public String addConsumption(Member m, int amount) {
        if (m == null || amount <= 0) return null;
        m.setTotalAmount((m.getTotalAmount() == null ? 0 : m.getTotalAmount()) + amount);
        /* 积分：每消费 1 元记 1 分 */
        m.setPoints((m.getPoints() == null ? 0 : m.getPoints()) + amount / 100);
        String before = m.getLevel();
        String after = levelOf(m.getTotalAmount()).name();
        if (!after.equals(before) && indexOf(after) > indexOf(before)) {
            m.setLevel(after);
            db.save(m);
            db.save(new AppLog(LocalDateTime.now(), "系统",
                    "会员「" + m.getNickname() + "」累计消费达 " + yuan(m.getTotalAmount()) + "，由 " + before + " 升级为 " + after));
            return after;
        }
        db.save(m);
        return null;
    }

    /** 退款冲账：扣回累计消费（等级不降，符合行业惯例） */
    @Transactional
    public void reduceConsumption(Member m, int amount) {
        if (m == null || amount <= 0) return;
        m.setTotalAmount(Math.max(0, (m.getTotalAmount() == null ? 0 : m.getTotalAmount()) - amount));
        m.setPoints(Math.max(0, (m.getPoints() == null ? 0 : m.getPoints()) - amount / 100));
        db.save(m);
    }

    /** 按当前累计消费重算等级（用于历史数据纠正） */
    @Transactional
    public int recalcAll() {
        int changed = 0;
        List<Member> all = new ArrayList<>(db.all(Member.class));
        for (Member m : all) {
            String target = levelOf(m.getTotalAmount() == null ? 0 : m.getTotalAmount()).name();
            if (!target.equals(m.getLevel())) {
                m.setLevel(target);
                db.save(m);
                changed++;
            }
        }
        return changed;
    }

    private String yuan(Integer fen) {
        return "¥" + String.format("%.2f", (fen == null ? 0 : fen) / 100.0);
    }
}
