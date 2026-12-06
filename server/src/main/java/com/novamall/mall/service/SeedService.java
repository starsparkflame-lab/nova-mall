package com.novamall.mall.service;

import com.novamall.mall.model.*;
import com.novamall.mall.repo.Db;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * 演示数据装载：构建一个"正在营业"的电商交易中台。
 * 6 个类目 / 60 个商品 / 150 个 SKU / 300 名会员 / 600 笔订单 / 50 张售后单 / 完整库存流水。
 */
@Component
public class SeedService implements ApplicationRunner {

    private final Db db;
    private final com.novamall.mall.service.MemberLevelService memberLevelService;
    private final Random rnd = new Random(20261201L);

    /** 是否生成演示数据（测试环境关闭） */
    @org.springframework.beans.factory.annotation.Value("${app.demo.seed:true}")
    private boolean seedEnabled;

    /** 经营周期起点，留空则自动取「当年 10 月 1 日」 */
    @org.springframework.beans.factory.annotation.Value("${app.demo.start-date:}")
    private String startDate;
    private static final DateTimeFormatter DF = DateTimeFormatter.ofPattern("yyyyMMdd");

    private static final String[] CITIES = {"北京", "上海", "深圳", "杭州", "成都", "广州", "武汉", "南京", "西安", "苏州"};
    private static final String[] EXPRESS = {"顺丰速运", "京东物流", "中通快递", "圆通速递", "韵达快递"};
    private static final String[] CHANNELS = {"App", "微信小程序", "H5", "抖音直播间", "线下门店", "天猫旗舰店"};
    private static final String[] PAY_TYPES = {"微信支付", "支付宝", "银行卡", "花呗分期", "余额"};

    /** 商品模板：名称 / 类目 / 品牌 / 最低价 / 最高价 */
    private static final String[][] GOODS = {
            {"iPhone 15 Pro 256G", "手机数码", "Apple", "7999", "8999"},
            {"iPhone 15 128G", "手机数码", "Apple", "5999", "5999"},
            {"华为 Mate 60 Pro 512G", "手机数码", "华为", "6999", "7499"},
            {"小米 14 Ultra 16+512", "手机数码", "小米", "5999", "6499"},
            {"荣耀 Magic6 Pro", "手机数码", "荣耀", "4999", "5699"},
            {"OPPO Find X7 Ultra", "手机数码", "OPPO", "5999", "6499"},
            {"vivo X100 Pro", "手机数码", "vivo", "4999", "5499"},
            {"AirPods Pro 2", "手机数码", "Apple", "1799", "1899"},
            {"华为 FreeBuds Pro 3", "手机数码", "华为", "1499", "1499"},
            {"Apple Watch S9 45mm", "手机数码", "Apple", "3199", "3499"},
            {"iPad Pro 11 英寸 256G", "手机数码", "Apple", "6999", "7299"},
            {"小米平板 6 Pro", "手机数码", "小米", "2499", "2799"},
            {"Anker 65W 氮化镓充电器", "手机数码", "Anker", "149", "199"},
            {"MacBook Pro 14 M3 Pro", "电脑办公", "Apple", "15999", "17999"},
            {"MacBook Air 13 M3", "电脑办公", "Apple", "8999", "9999"},
            {"联想 ThinkPad X1 Carbon", "电脑办公", "联想", "9999", "11999"},
            {"华为 MateBook X Pro", "电脑办公", "华为", "8999", "10999"},
            {"戴尔 XPS 13 Plus", "电脑办公", "戴尔", "9999", "10999"},
            {"小米 Redmi Book Pro 15", "电脑办公", "小米", "4999", "5499"},
            {"罗技 MX Master 3S", "电脑办公", "罗技", "699", "749"},
            {"HHKB Pro 3 静电容键盘", "电脑办公", "HHKB", "2199", "2399"},
            {"戴尔 U2723QE 4K 显示器", "电脑办公", "戴尔", "3299", "3599"},
            {"明基 ScreenBar Halo", "电脑办公", "明基", "999", "1099"},
            {"戴森 V15 无线吸尘器", "家用电器", "戴森", "4499", "4999"},
            {"戴森 Supersonic 吹风机", "家用电器", "戴森", "2999", "3199"},
            {"小米空气净化器 4 Pro", "家用电器", "小米", "1299", "1499"},
            {"美的 变频空调 1.5 匹", "家用电器", "美的", "2699", "2999"},
            {"海尔 十字对开门冰箱", "家用电器", "海尔", "4299", "4899"},
            {"石头 G20 扫地机器人", "家用电器", "石头科技", "3999", "4499"},
            {"九阳 破壁机 Y88", "家用电器", "九阳", "899", "1099"},
            {"宜家 POÄNG 单人沙发", "家居家装", "宜家", "999", "1299"},
            {"网易严选 乳胶床垫", "家居家装", "网易严选", "1999", "2599"},
            {"小米智能门锁 M20", "家居家装", "小米", "1299", "1599"},
            {"北鼎 养生壶 K159", "家居家装", "北鼎", "699", "799"},
            {"优衣库 摇粒绒外套", "服饰鞋包", "优衣库", "199", "299"},
            {"Nike Air Force 1", "服饰鞋包", "Nike", "799", "899"},
            {"安踏 氮科技跑鞋", "服饰鞋包", "安踏", "499", "599"},
            {"Lululemon ABC 长裤", "服饰鞋包", "Lululemon", "850", "950"},
            {"新秀丽 20 寸登机箱", "服饰鞋包", "新秀丽", "1299", "1599"},
            {"三只松鼠 每日坚果礼盒", "食品生鲜", "三只松鼠", "99", "139"},
            {"良品铺子 肉类零食大礼包", "食品生鲜", "良品铺子", "89", "129"},
            {"蒙牛 特仑苏纯牛奶 250ml*12", "食品生鲜", "蒙牛", "69", "79"},
            {"盒马 智利车厘子 2kg", "食品生鲜", "盒马", "159", "199"},
            {"星巴克 挂耳咖啡 10 包", "食品生鲜", "星巴克", "99", "119"},
            {"雅诗兰黛 小棕瓶精华 50ml", "美妆个护", "雅诗兰黛", "799", "899"},
            {"SK-II 神仙水 230ml", "美妆个护", "SK-II", "1540", "1690"},
            {"兰蔻 小黑瓶眼霜", "美妆个护", "兰蔻", "520", "580"},
            {"云南白药 牙膏 4 支装", "美妆个护", "云南白药", "59", "79"},
            {"戴森 空气净化耳机", "手机数码", "戴森", "6499", "6999"},
            {"索尼 WH-1000XM5", "手机数码", "索尼", "2599", "2899"},
            {"Bose QC Ultra 耳机", "手机数码", "Bose", "2799", "2999"},
            {"Kindle Paperwhite 16G", "手机数码", "Amazon", "999", "1099"},
            {"极米 H6 投影仪", "家用电器", "极米", "4999", "5499"},
            {"科沃斯 X2 洗地机", "家用电器", "科沃斯", "3499", "3899"},
            {"松下 纳米水离子吹风机", "家用电器", "松下", "899", "1099"},
            {"飞利浦 电动牙刷 HX9924", "美妆个护", "飞利浦", "1299", "1499"},
            {"欧莱雅 男士洗面奶", "美妆个护", "欧莱雅", "69", "89"},
            {"耐克 Dunk Low 复古板鞋", "服饰鞋包", "Nike", "799", "999"},
            {"波司登 轻薄羽绒服", "服饰鞋包", "波司登", "899", "1199"},
            {"小米 米家台灯 Pro", "家居家装", "小米", "299", "349"},
            {"膳魔师 保温杯 500ml", "家居家装", "膳魔师", "199", "269"}
    };

    private static final String[] SPEC_COLORS = {"曜石黑", "星光白", "远峰蓝", "钛金属", "莫兰迪灰", "薄荷绿", "冰川银", "落日金"};
    private static final String[] SPEC_SIZES = {"S", "M", "L", "XL", "均码"};
    /** 城市与行政区对应，避免出现「深圳·浦东新区」这种错配 */
    private static final String[] ADDR_PREFIX = {
            "北京市朝阳区望京街", "北京市海淀区中关村大街", "上海市浦东新区张江路", "上海市徐汇区漕溪北路",
            "深圳市南山区科技园南路", "深圳市福田区深南大道", "杭州市西湖区文三路", "杭州市滨江区江南大道",
            "成都市武侯区天府三街", "成都市高新区天府大道", "广州市天河区珠江新城华夏路", "武汉市洪山区光谷大道",
            "南京市建邺区江东中路", "西安市雁塔区科技路", "苏州市工业园区星湖街"
    };

    public SeedService(Db db, com.novamall.mall.service.MemberLevelService memberLevelService) {
        this.db = db;
        this.memberLevelService = memberLevelService;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!seedEnabled) {
            System.out.println("[seed] app.demo.seed=false，跳过演示数据生成");
            return;
        }
        if (!db.isEmpty(Product.class)) {
            System.out.println("[seed] 已存在业务数据，跳过初始化");
            return;
        }
        long t0 = System.currentTimeMillis();
        List<Warehouse> whs = seedWarehouses();
        List<Product> products = seedProducts();
        List<Sku> skus = seedSkus(products);
        List<Member> members = seedMembers();
        seedCoupons(members);
        seedDemoMember();
        List<MallOrder> orders = seedOrders(members, skus, whs);
        seedRefunds(orders);
        /* 等级必须与累计消费一致：订单生成后统一重算 */
        int fixedLevels = memberLevelService.recalcAll();
        seedPurchases(skus);
        seedReturns();
        seedUsers();
        seedLogs();
        System.out.printf("[seed] 交易中台数据就绪：商品 %d / SKU %d / 会员 %d / 订单 %d，等级重算 %d 人，用时 %d ms%n",
                products.size(), skus.size(), members.size(), orders.size(), fixedLevels,
                System.currentTimeMillis() - t0);
    }

    /* ---------------- 仓库 ---------------- */
    private List<Warehouse> seedWarehouses() {
        String[][] wh = {
                {"W01", "北京亦庄中心仓", "北京", "赵启明", "120000"},
                {"W02", "上海嘉定仓", "上海", "钱伟", "90000"},
                {"W03", "广州白云仓", "广州", "孙莉", "80000"},
                {"W04", "成都双流仓", "成都", "李文博", "60000"},
                {"W05", "武汉东西湖仓", "武汉", "周敏", "50000"},
                {"W06", "杭州萧山仓", "杭州", "吴磊", "45000"}
        };
        List<Warehouse> out = new ArrayList<>();
        for (String[] w : wh) {
            Warehouse x = new Warehouse();
            x.setId(w[0]);
            x.setName(w[1]);
            x.setCity(w[2]);
            x.setManager(w[3]);
            x.setCapacity(Integer.parseInt(w[4]));
            x.setUsed((int) (Integer.parseInt(w[4]) * (0.55 + rnd.nextDouble() * 0.4)));
            x.setStatus("运营中");
            db.save(x);
            out.add(x);
        }
        return out;
    }

    /* ---------------- 商品 ---------------- */
    private List<Product> seedProducts() {
        List<Product> out = new ArrayList<>();
        int seq = 10001;
        for (String[] g : GOODS) {
            Product p = new Product();
            p.setId("P" + seq++);
            p.setName(g[0]);
            p.setCategory(g[1]);
            p.setBrand(g[2]);
            int lo = Integer.parseInt(g[3]);
            int hi = Integer.parseInt(g[4]);
            p.setPriceMin(lo);
            p.setPriceMax(hi);
            p.setSaleStatus(rnd.nextDouble() > .12 ? "在售" : "已下架");
            p.setSales(rnd.nextInt(4000));
            p.setRating(Math.round((4.2 + rnd.nextDouble() * 0.8) * 10) / 10.0);
            p.setTags(String.join(",", pickN(new String[]{"包邮", "7天无理由", "官方正品", "次日达", "以旧换新", "分期免息", "赠运费险"}, 2)));
            p.setDescription(g[0] + "\n\n品牌：" + g[2] + "　类目：" + g[1] + "\n\n商品卖点：\n· 官方旗舰正品，全国联保\n· 支持 7 天无理由退换，赠运费险\n· 下单后 24 小时内发货，一线城市次日达\n\n规格说明：不同规格价格略有差异，以下单页为准。");
            p.setCreated(LocalDateTime.now().minusDays(rnd.nextDouble() < 0.15 ? rnd.nextInt(55) : rnd.nextInt(300) + 10));
            p.setUpdated(LocalDateTime.now().minusDays(rnd.nextInt(20)));
            db.save(p);
            out.add(p);
        }
        return out;
    }

    /* ---------------- SKU ---------------- */
    private List<Sku> seedSkus(List<Product> products) {
        List<Sku> out = new ArrayList<>();
        int seq = 20001;
        for (Product p : products) {
            boolean digital = List.of("手机数码", "电脑办公").contains(p.getCategory());
            int n = digital ? (1 + rnd.nextInt(3)) : (1 + rnd.nextInt(2));
            for (int i = 0; i < n; i++) {
                Sku s = new Sku();
                s.setId("S" + seq++);
                s.setProductId(p.getId());
                s.setCode("SKU" + p.getId().substring(1) + "-" + (i + 1));
                if (digital) {
                    s.setSpec("颜色:" + SPEC_COLORS[rnd.nextInt(SPEC_COLORS.length)] + ";容量:" + pick("128G", "256G", "512G", "1T"));
                    s.setPrice(p.getPriceMin() + i * 800 + rnd.nextInt(200));
                } else {
                    s.setSpec("颜色:" + SPEC_COLORS[rnd.nextInt(SPEC_COLORS.length)] + ";尺码:" + SPEC_SIZES[rnd.nextInt(SPEC_SIZES.length)]);
                    s.setPrice(p.getPriceMin() + i * 50);
                }
                s.setCost((int) (s.getPrice() * (0.55 + rnd.nextDouble() * 0.2)));
                /* 约 12% 的 SKU 处于低库存，用于演示库存预警 */
                s.setStock(rnd.nextDouble() < 0.12 ? rnd.nextInt(19) : 40 + rnd.nextInt(600));
                s.setLocked(0);
                s.setStatus("正常");
                db.save(s);
                out.add(s);
            }
        }
        return out;
    }

    /* ---------------- 会员 ---------------- */
    private List<Member> seedMembers() {
        String[][] names = {
                {"林小满", "黄金"}, {"陈一鸣", "钻石"}, {"周思远", "白银"}, {"吴倩", "普通"}, {"郑浩然", "黄金"},
                {"孙悦", "白银"}, {"钱佳怡", "普通"}, {"冯雨桐", "钻石"}, {"褚明轩", "黄金"}, {"卫子涵", "普通"}
        };
        List<Member> out = new ArrayList<>();
        LocalDateTime now = LocalDateTime.now();
        for (int i = 0; i < 300; i++) {
            Member m = new Member();
            m.setId("M" + (30001 + i));
            if (i < names.length) {
                m.setNickname(names[i][0]);
                m.setLevel(names[i][1]);
            } else {
                m.setNickname(pick(new String[]{"阿", "小", "大"}) + pick(new String[]{"橙", "柠", "柚", "桃", "莓", "栗"}) + pick(new String[]{"同学", "同学", "小姐", "先生", ""}));
                double r = rnd.nextDouble();
                m.setLevel(r > .92 ? "钻石" : r > .75 ? "黄金" : r > .45 ? "白银" : "普通");
            }
            m.setPhone("1" + pick("35", "36", "37", "38", "39", "50", "51", "58", "86", "88") + (10000000 + rnd.nextInt(89999999)));
            /* 演示环境：所有种子会员统一密码，方便直接登录商城 */
            m.setPassword(Sha.hash("123456"));
            m.setPoints(rnd.nextInt(20000));
            /* 会员按顺序分配给两位专属客服 */
            boolean toHeYu = (i % 2 == 0);
            m.setServiceAgent(toHeYu ? "cs" : "cs2");
            m.setServiceAgentName(toHeYu ? "何雨" : "叶小满");
            m.setTotalAmount(0);
            m.setOrderCount(0);
            m.setCity(pick(CITIES));
            m.setStatus(rnd.nextDouble() > .05 ? "正常" : "冻结");
            /* 约 22% 为 10 月以来的新注册会员，其余为老会员 */
            m.setRegAt(rnd.nextDouble() < 0.22
                    ? now.minusDays(rnd.nextInt(60)).minusHours(rnd.nextInt(20))
                    : now.minusDays(60 + rnd.nextInt(480)));
            db.save(m);
            out.add(m);
        }
        return out;
    }

    /* ---------------- 供应商与采购单 ---------------- */
    private void seedPurchases(List<Sku> skus) {
        String[][] sup = {
                {"SUP1", "深圳市华强电子有限公司", "手机数码", "陈国栋", "13800138000", "月结30天", "A"},
                {"SUP2", "东莞市精工制造厂", "电脑办公", "李慧敏", "13711225566", "月结60天", "A"},
                {"SUP3", "杭州云仓供应链", "家居家装", "王振宇", "13905811234", "现结", "B"},
                {"SUP4", "上海优选贸易", "美妆个护", "周雅琴", "13611993322", "月结30天", "A"},
                {"SUP5", "广州food生鲜配送", "食品生鲜", "梁文斌", "13500223344", "现结", "B"},
                {"SUP6", "宁波服装实业", "服饰鞋包", "赵晓梅", "13456778899", "月结30天", "C"},
                {"SUP7", "青岛海信家电代理", "家用电器", "孙建军", "13255667788", "月结60天", "A"},
                {"SUP8", "成都数码港分销", "手机数码", "刘海涛", "13908766554", "现结", "B"}
        };
        List<Supplier> sups = new ArrayList<>();
        for (String[] s : sup) {
            Supplier x = new Supplier();
            x.setId(s[0]);
            x.setName(s[1]);
            x.setCategory(s[2]);
            x.setContact(s[3]);
            x.setPhone(s[4]);
            x.setSettleType(s[5]);
            x.setRating(s[6]);
            x.setStatus("合作中");
            x.setCreatedAt(LocalDateTime.now().minusDays(120 + rnd.nextInt(300)));
            db.save(x);
            sups.add(x);
        }

        /* 历史采购单：24 张，大部分已入库，少量待审核/已审核 */
        for (int n = 0; n < 24; n++) {
            Supplier s = sups.get(rnd.nextInt(sups.size()));
            PurchaseOrder o = new PurchaseOrder();
            o.setId("PO" + (20261000 + n + 1));
            o.setSupplierId(s.getId());
            o.setSupplierName(s.getName());
            o.setBuyer(pick("林可", "苏哲", "周敏"));
            o.setWarehouseId("W0" + (1 + rnd.nextInt(3)));
            o.setRemark(n % 4 == 0 ? "季度补货" : "常规补货");
            o.setCreatedAt(LocalDateTime.now().minusDays(rnd.nextInt(50)).minusHours(rnd.nextInt(20)));

            int totalQty = 0, totalAmount = 0;
            List<PurchaseItem> items = new ArrayList<>();
            int lines = 1 + rnd.nextInt(3);
            for (int i = 0; i < lines; i++) {
                Sku sku = skus.get(rnd.nextInt(skus.size()));
                Product p = db.find(Product.class, sku.getProductId());
                int qty = 20 + rnd.nextInt(180);
                int cost = sku.getCost() == null ? 1000 : sku.getCost();

                PurchaseItem it = new PurchaseItem();
                it.setOrderId(o.getId());
                it.setSkuId(sku.getId());
                it.setSkuName(p == null ? sku.getId() : p.getName());
                it.setSpec(sku.getSpec());
                it.setQty(qty);
                it.setCostPrice(cost);
                it.setAmount(cost * qty);
                items.add(it);
                totalQty += qty;
                totalAmount += cost * qty;
            }
            o.setTotalQty(totalQty);
            o.setTotalAmount(totalAmount);

            int r = rnd.nextInt(10);
            if (r < 7) {
                o.setStatus("已入库");
                o.setApprovedAt(o.getCreatedAt().plusHours(3));
                o.setReceivedAt(o.getCreatedAt().plusDays(1));
            } else if (r < 9) {
                o.setStatus("已审核");
                o.setApprovedAt(o.getCreatedAt().plusHours(3));
            } else {
                o.setStatus("待审核");
            }
            db.save(o);
            for (PurchaseItem it : items) {
                it.setReceivedQty("已入库".equals(o.getStatus()) ? it.getQty() : 0);
                db.save(it);
            }
        }
        System.out.println("[seed] 供应商 " + sups.size() + " 家、采购单 24 张");
    }

    /* ---------------- 采购退货 ---------------- */
    private void seedReturns() {
        List<PurchaseOrder> received = db.all(PurchaseOrder.class).stream()
                .filter(o -> "已入库".equals(o.getStatus())).toList();
        if (received.isEmpty()) return;
        int n = 0;
        for (PurchaseOrder po : received) {
            if (n >= 4) break;
            if (rnd.nextDouble() > 0.35) continue;
            List<PurchaseItem> items = db.all(PurchaseItem.class).stream()
                    .filter(i -> po.getId().equals(i.getOrderId())).toList();
            if (items.isEmpty()) continue;
            PurchaseItem src = items.get(0);
            int qty = Math.max(1, (src.getQty() == null ? 10 : src.getQty()) / 10);

            PurchaseReturn r = new PurchaseReturn();
            r.setId("PR" + (20261000 + n + 1));
            r.setPurchaseId(po.getId());
            r.setSupplierId(po.getSupplierId());
            r.setSupplierName(po.getSupplierName());
            r.setReason(pick("包装破损", "批次质量问题", "型号发错", "临期退换"));
            r.setOperator(pick("林可", "苏哲"));
            r.setTotalQty(qty);
            r.setTotalAmount((src.getCostPrice() == null ? 0 : src.getCostPrice()) * qty);
            r.setCreatedAt(po.getReceivedAt() == null
                    ? LocalDateTime.now().minusDays(3) : po.getReceivedAt().plusDays(2));
            boolean done = n % 3 != 0;
            r.setStatus(done ? "已退货" : "待审核");
            if (done) r.setDoneAt(r.getCreatedAt().plusHours(6));
            db.save(r);

            PurchaseReturnItem it = new PurchaseReturnItem();
            it.setReturnId(r.getId());
            it.setSkuId(src.getSkuId());
            it.setSkuName(src.getSkuName());
            it.setSpec(src.getSpec());
            it.setQty(qty);
            it.setCostPrice(src.getCostPrice());
            it.setAmount(r.getTotalAmount());
            db.save(it);
            n++;
        }
        System.out.println("[seed] 采购退货单 " + n + " 张");
    }

    /* ---------------- 固定演示会员 ---------------- */
    /**
     * 保证演示账号始终可用：13800138001 / abc123456。
     * 即使重建数据，这个账号也会被重新创建，并自带默认地址与新人券。
     */
    private void seedDemoMember() {
        List<Member> exists = db.query("select m from Member m where m.phone = :p",
                Member.class, Map.of("p", "13800138001"));
        if (!exists.isEmpty()) return;

        Member m = new Member();
        m.setId("M30000");
        m.setNickname("小柚同学");
        m.setPhone("13800138001");
        m.setPassword(Sha.hash("abc123456"));
        m.setLevel("普通");
        m.setPoints(200);
        m.setTotalAmount(0);
        m.setOrderCount(0);
        m.setCity("杭州");
        m.setStatus("正常");
        m.setServiceAgent("cs");
        m.setServiceAgentName("何雨");
        m.setRegAt(LocalDateTime.now().minusDays(20));
        db.save(m);

        MallAddress a = new MallAddress();
        a.setId("AD0001");
        a.setMemberId(m.getId());
        a.setReceiver("小柚同学");
        a.setPhone("13800138001");
        a.setCity("浙江省杭州市西湖区");
        a.setDetail("文三路 100 号 2 幢 501");
        a.setIsDefault(true);
        a.setCreatedAt(LocalDateTime.now().minusDays(19));
        db.save(a);

        Coupon c = db.find(Coupon.class, "CP01");
        if (c != null) {
            UserCoupon uc = new UserCoupon();
            uc.setId("UC999999");
            uc.setCouponId("CP01");
            uc.setMemberId(m.getId());
            uc.setMemberName(m.getNickname());
            uc.setStatus("未使用");
            uc.setGotAt(LocalDateTime.now().minusDays(19));
            db.save(uc);
        }
        System.out.println("[seed] 演示会员已就绪：13800138001 / abc123456");
    }

    /* ---------------- 优惠券 ---------------- */
    private void seedCoupons(List<Member> members) {
        LocalDateTime now = LocalDateTime.now();
        List<Coupon> list = new ArrayList<>();
        list.add(coupon("CP01", "新人无门槛 10 元", "无门槛", 0, 1000, null, null, "全场", null, 5000, 1, "独立",
                now.minusDays(55), now.plusDays(35), "注册 30 天内可用，降低首单门槛"));
        list.add(coupon("CP02", "满 199 减 20", "满减", 19900, 2000, null, null, "全场", null, 3000, 2, "可与折扣券叠加",
                now.minusDays(50), now.plusDays(30), "日常小额券，提升客单价"));
        list.add(coupon("CP03", "满 499 减 60", "满减", 49900, 6000, null, null, "全场", null, 2000, 1, "可与折扣券叠加",
                now.minusDays(45), now.plusDays(25), "中额券，主推 3C 配件"));
        list.add(coupon("CP04", "满 999 减 150", "满减", 99900, 15000, null, null, "全场", null, 800, 1, "独立",
                now.minusDays(40), now.plusDays(20), "大额券，配合双十一返场"));
        list.add(coupon("CP05", "手机数码专享 满 2999 减 200", "满减", 299900, 20000, null, null, "类目", "手机数码", 600, 1, "独立",
                now.minusDays(30), now.plusDays(15), "类目券：只抵扣手机数码类目商品金额"));
        list.add(coupon("CP06", "全场 8.8 折（封顶 100 元）", "折扣", 0, null, 88, 10000, "全场", null, 1500, 1, "可与满减券叠加",
                now.minusDays(20), now.plusDays(10), "折扣券：可与满减券叠加，最高抵扣 100 元"));
        list.forEach(db::save);

        int seq = 1;
        for (Member m : members) {
            if (rnd.nextDouble() > 0.55) continue;
            int n = 1 + rnd.nextInt(2);
            for (int k = 0; k < n; k++) {
                Coupon c = list.get(rnd.nextInt(list.size()));
                if (c.getIssued() >= c.getTotal()) continue;
                UserCoupon uc = new UserCoupon();
                uc.setId("UC" + String.format("%06d", seq++));
                uc.setCouponId(c.getId());
                uc.setMemberId(m.getId());
                uc.setMemberName(m.getNickname());
                uc.setStatus("未使用");
                uc.setGotAt(now.minusDays(rnd.nextInt(20)).minusHours(rnd.nextInt(10)));
                db.save(uc);
                c.setIssued(c.getIssued() + 1);
                db.save(c);
            }
        }
    }

    private Coupon coupon(String id, String name, String type, int threshold, Integer amount, Integer discount,
                          Integer maxDiscount, String scope, String category, int total, int perLimit,
                          String stackRule, LocalDateTime start, LocalDateTime end, String remark) {
        Coupon c = new Coupon();
        c.setId(id);
        c.setName(name);
        c.setCouponType(type);
        c.setThreshold(threshold);
        c.setAmount(amount);
        c.setDiscount(discount);
        c.setMaxDiscount(maxDiscount);
        c.setScope(scope);
        c.setCategory(category);
        c.setTotal(total);
        c.setIssued(0);
        c.setUsed(0);
        c.setPerLimit(perLimit);
        c.setStackRule(stackRule);
        c.setStartAt(start);
        c.setEndAt(end);
        c.setStatus("进行中");
        c.setRemark(remark);
        return c;
    }

    /* ---------------- 订单 ---------------- */
    /**
     * 按消费力分层挑会员索引：头部 5% 拿 42% 的订单、次头部 10% 拿 26%、
     * 中部 25% 拿 18%、其余拿 14%。真实电商就是这个二八分布，
     * 完全随机会把人人都压在同一档，会员等级就成了摆设。
     */
    private int pickMemberIndex(int n) {
        int head = Math.max(1, n / 20);
        int second = Math.max(1, n / 10);
        int third = Math.max(1, n / 4);
        double r = rnd.nextDouble();
        int idx;
        if (r < 0.42) {
            idx = rnd.nextInt(head);
        } else if (r < 0.68) {
            idx = head + rnd.nextInt(second);
        } else if (r < 0.86) {
            idx = head + second + rnd.nextInt(third);
        } else {
            int rest = Math.max(1, n - head - second - third);
            idx = head + second + third + rnd.nextInt(rest);
        }
        return Math.min(idx, n - 1);
    }

    private List<MallOrder> seedOrders(List<Member> members, List<Sku> skus, List<Warehouse> whs) {
        List<MallOrder> out = new ArrayList<>();
        int seq = 500001;
        LocalDateTime now = LocalDateTime.now();
        /* 经营数据区间：当年 10 月 1 日 → 今天 */
        LocalDateTime periodStart = periodStart(now);
        long totalMinutes = Math.max(1, java.time.Duration.between(periodStart, now).toMinutes());
        int orderCount = (int) Math.max(600, Math.min(1500, totalMinutes / 70)); // 约每 70 分钟一单
        for (int i = 0; i < orderCount; i++) {
            /*
             * 会员按消费力分层：头部 5% 贡献 42% 的订单，次头部 10% 贡献 26%。
             * 完全随机选人会让人人均摊，全部停在「普通/白银」，演示时看不到
             * 黄金 95 折、钻石 9 折 + 免运费这些权益的差异。
             */
            int mi = pickMemberIndex(members.size());
            Member m = members.get(mi);
            int head = Math.max(1, members.size() / 20);
            int second = Math.max(1, members.size() / 10);
            int third = Math.max(1, members.size() / 4);
            /* 层级越高买得越多，客单价自然拉开：头部 3 倍、次头部 2 倍、中部多买一件 */
            int boost = mi < head ? 3 : mi < head + second ? 2 : mi < head + second + third ? 1 : 0;
            LocalDateTime created = periodStart.plusMinutes((long) (rnd.nextDouble() * totalMinutes));
            long daysAgo = java.time.Duration.between(created, now).toDays();
            String status;
            if (daysAgo <= 1) status = pick("待支付", "待发货", "待发货", "待收货");
            else if (daysAgo <= 7) status = pick("待发货", "待收货", "待收货", "已完成", "退款中");
            else if (daysAgo <= 30) status = pick("已完成", "已完成", "已完成", "退款中", "已退款");
            else status = pick("已完成", "已完成", "已完成", "已完成", "已取消");

            /* 先确定本次买了什么（SKU + 数量），金额与明细共用这一份，保证对得上 */
            List<Map<String, Object>> picked = new ArrayList<>();
            int items = 1 + rnd.nextInt(3);
            if (boost >= 2) items = items * boost;
            for (int k = 0; k < items; k++) {
                Sku s = skus.get(rnd.nextInt(skus.size()));
                int q = 1 + rnd.nextInt(2);
                if (boost >= 2) q = q + (boost - 1);
                else if (boost == 1) q = q + 1;   // 中部会员每单多买一件，才能跨到白银
                boolean merged = false;
                for (Map<String, Object> p : picked) {
                    if (((Sku) p.get("sku")).getId().equals(s.getId())) {
                        p.put("qty", (Integer) p.get("qty") + q);
                        merged = true;
                        break;
                    }
                }
                if (!merged) {
                    Map<String, Object> p = new LinkedHashMap<>();
                    p.put("sku", s);
                    p.put("qty", q);
                    picked.add(p);
                }
            }

            int total = 0;
            int count = 0;
            for (Map<String, Object> p : picked) {
                total += ((Sku) p.get("sku")).getPrice() * (Integer) p.get("qty");
                count += (Integer) p.get("qty");
            }
            int freight = total >= 9900 ? 0 : 800;  // 满 99 元包邮，否则 8 元运费
            int discount = rnd.nextDouble() > .7 ? (10 + rnd.nextInt(90)) : 0;

            MallOrder o = new MallOrder();
            o.setId("NM" + created.format(DF) + String.format("%06d", seq++));
            o.setMemberId(m.getId());
            o.setMemberName(m.getNickname());
            o.setStatus(status);
            o.setTotalAmount(total);
            o.setFreight(freight);
            o.setDiscount(discount);
            o.setPayAmount(Math.max(1, total + freight - discount));
            o.setItemCount(count);
            o.setPayType(pick(PAY_TYPES));
            o.setReceiver(m.getNickname());
            o.setPhone(m.getPhone());
            o.setAddress(pick(ADDR_PREFIX) + (1 + rnd.nextInt(200)) + "号");
            Warehouse w = whs.get(rnd.nextInt(whs.size()));
            o.setWarehouseId(w.getId());
            o.setChannel(pick(CHANNELS));
            o.setCreatedAt(created);
            o.setClientToken("seed-" + o.getId());
            if (!"待支付".equals(status) && !"已取消".equals(status)) o.setPaidAt(created.plusMinutes(1 + rnd.nextInt(20)));
            if (List.of("待收货", "已完成", "退款中", "已退款").contains(status)) o.setShippedAt(created.plusHours(2 + rnd.nextInt(20)));
            if ("已完成".equals(status) || "已退款".equals(status)) o.setFinishedAt(created.plusDays(2 + rnd.nextInt(4)));
            if ("已取消".equals(status)) o.setClosedAt(created.plusMinutes(20));
            db.save(o);

            for (Map<String, Object> p : picked) {
                Sku s = (Sku) p.get("sku");
                int q = (Integer) p.get("qty");
                Product prod = db.find(Product.class, s.getProductId());
                OrderItem it = new OrderItem();
                it.setOrderId(o.getId());
                it.setSkuId(s.getId());
                it.setProductId(s.getProductId());
                it.setTitle(prod == null ? "商品" : prod.getName());
                it.setSpec(s.getSpec());
                it.setPrice(s.getPrice());
                it.setQty(q);
                it.setAmount(s.getPrice() * q);
                it.setRefundStatus("无");
                db.save(it);
            }

            /* 库存随订单同步：待支付/待发货 占锁定；已出库 直接扣减可用库存 */
            for (Map<String, Object> p : picked) {
                Sku old = (Sku) p.get("sku");
                int q = (Integer) p.get("qty");
                Sku s = db.find(Sku.class, old.getId());
                if (s == null) continue;
                int before = s.getStock() == null ? 0 : s.getStock();
                int lockedBefore = s.getLocked() == null ? 0 : s.getLocked();
                if (List.of("待支付", "待发货").contains(status)) {
                    s.setStock(Math.max(0, before - q));
                    s.setLocked(lockedBefore + q);
                    db.save(s);
                    db.save(new StockLog(s.getId(), skuLabel(s), "锁定", q, before, Math.max(0, before - q), o.getId(), "系统", "下单锁定库存"));
                } else if (List.of("待收货", "已完成", "退款中", "已退款").contains(status)) {
                    s.setStock(Math.max(0, before - q));
                    s.setLocked(lockedBefore);
                    db.save(s);
                    db.save(new StockLog(s.getId(), skuLabel(s), "出库扣减", q, before, Math.max(0, before - q), o.getId(), "系统", "支付成功扣减库存"));
                }
            }

            /* 发货单 */
            if (List.of("待收货", "已完成", "退款中", "已退款").contains(status)) {
                Shipment sh = new Shipment();
                sh.setId("SH" + o.getId().substring(2));
                sh.setOrderId(o.getId());
                sh.setExpress(pick(EXPRESS));
                sh.setWaybill(String.valueOf(700000000000L + rnd.nextInt(99999999)));
                sh.setWarehouseId(w.getId());
                sh.setStatus("已完成".equals(status) ? "已签收" : "运输中");
                sh.setOperator(pick(new String[]{"王仓库", "李打包", "赵发货"}));
                sh.setShippedAt(o.getShippedAt() == null ? created.plusHours(3) : o.getShippedAt());
                if ("已完成".equals(status)) sh.setReceivedAt(sh.getShippedAt().plusDays(2));
                db.save(sh);
            }

            /* 会员累计 */
            if (!List.of("待支付", "已取消").contains(status)) {
                m.setTotalAmount(m.getTotalAmount() + o.getPayAmount());
                m.setOrderCount(m.getOrderCount() + 1);
                m.setLastOrderAt(created);
                db.save(m);
            }
            out.add(o);
        }
        return out;
    }

    /* ---------------- 售后 ---------------- */
    private void seedRefunds(List<MallOrder> orders) {
        int seq = 80001;
        List<MallOrder> candidates = orders.stream().filter(o -> List.of("已完成", "待收货", "退款中", "已退款").contains(o.getStatus())).toList();
        for (int i = 0; i < 50 && i < candidates.size(); i++) {
            MallOrder o = candidates.get(rnd.nextInt(candidates.size()));
            List<OrderItem> items = db.all(OrderItem.class).stream().filter(x -> o.getId().equals(x.getOrderId())).toList();
            if (items.isEmpty()) continue;
            OrderItem it = items.get(0);
            String[] types = {"仅退款", "退货退款", "换货"};
            String type = types[rnd.nextInt(types.length)];
            Refund r = new Refund();
            r.setId("RF" + (seq++));
            r.setOrderId(o.getId());
            r.setItemId(it.getId());
            r.setMemberName(o.getMemberName());
            r.setRefundType(type);
            r.setAmount("仅退款".equals(type) ? it.getAmount() : (int) (it.getAmount() * 0.9));
            r.setReason(pick("尺码不合适", "商品与描述不符", "包装破损", "7 天无理由退货", "质量问题", "拍错型号", "物流太慢"));
            String st = i < 8 ? "待审核" : pick("已同意", "已退款", "已完成", "已拒绝");
            r.setStatus(st);
            r.setOperator(pick(new String[]{"客服小美", "客服阿杰", "客服小满"}));
            r.setRemark("已拒绝".equals(st) ? "超出 7 天无理由期限，已与客户沟通" : "");
            r.setCreatedAt(o.getCreatedAt().plusDays(1 + rnd.nextInt(5)));
            /* 售后单默认跟着会员的专属客服走，少量留在待领取池做扩缩容演示 */
            Member owner = db.find(Member.class, o.getMemberId());
            if (owner != null && owner.getServiceAgent() != null && rnd.nextDouble() < 0.88) {
                r.setAssignee(owner.getServiceAgent());
                r.setAssigneeName(owner.getServiceAgentName());
            }
            if (!"待审核".equals(st)) r.setHandledAt(r.getCreatedAt().plusHours(2 + rnd.nextInt(48)));
            db.save(r);

            if (List.of("已退款", "已完成").contains(st)) it.setRefundStatus("已退款");
            else if ("已同意".equals(st)) it.setRefundStatus("退款中");
            db.save(it);
        }
    }

    /* ---------------- 账号 / 日志 ---------------- */
    private void seedUsers() {
        String[][] users = {
                {"U001", "苏哲", "admin", "admin", "admin"},
                {"U002", "林可", "ops", "123456", "ops"},
                {"U003", "何雨", "cs", "123456", "cs"},
                {"U004", "周敏", "finance", "123456", "finance"},
                {"U005", "陆宇航", "viewer", "123456", "viewer"},
                {"U006", "叶小满", "cs2", "123456", "cs"}
        };
        for (String[] u : users) {
            SysUser x = new SysUser();
            x.setId(u[0]);
            x.setName(u[1]);
            x.setAccount(u[2]);
            x.setPassword(Sha.hash(u[3]));
            x.setRole(u[4]);
            x.setEmail(u[2] + "@novamall.com");
            if ("ops".equals(u[4])) x.setCategories("手机数码,电脑办公");
            if ("cs".equals(u[4])) x.setCategories("");
            x.setStatus("正常");
            x.setLast(LocalDateTime.now().minusHours(rnd.nextInt(30)));
            db.save(x);
        }
    }

    private void seedLogs() {
        String[][] logs = {
                {"林可", "批量发货 24 单，均为顺丰标快"},
                {"何雨", "审核通过 3 张退货退款申请，共 ¥2,417"},
                {"系统", "库存预警：iPhone 15 Pro 256G 曜石黑 库存低于安全阈值"},
                {"苏哲", "调整「美妆个护」类目满减规则：满 299 减 30"},
                {"周敏", "导出 10 月至今日对账单，覆盖订单 1,200 笔"},
                {"系统", "自动关单：37 笔超时未支付订单已释放库存"}
        };
        for (int i = 0; i < logs.length; i++) {
            db.save(new AppLog(LocalDateTime.now().minusHours(i * 5 + 1), logs[i][0], logs[i][1]));
        }
    }

    /* ---------------- 工具 ---------------- */
    private String skuLabel(Sku s) {
        Product p = db.find(Product.class, s.getProductId());
        return (p == null ? "商品" : p.getName()) + " " + s.getSpec();
    }

    /** 经营周期起点：优先取 app.demo.start-date，否则当年 10 月 1 日（若当前早于 10 月则取上一年） */
    private LocalDateTime periodStart(LocalDateTime now) {
        if (startDate != null && !startDate.isBlank()) {
            return java.time.LocalDate.parse(startDate.trim()).atStartOfDay();
        }
        int year = now.getMonthValue() >= 10 ? now.getYear() : now.getYear() - 1;
        return LocalDateTime.of(year, 10, 1, 0, 0);
    }

    private String pick(String... arr) {
        return arr[rnd.nextInt(arr.length)];
    }

    private List<String> pickN(String[] arr, int n) {
        List<String> copy = new ArrayList<>(Arrays.asList(arr));
        Collections.shuffle(copy, rnd);
        return copy.subList(0, Math.min(n, copy.size()));
    }
}
