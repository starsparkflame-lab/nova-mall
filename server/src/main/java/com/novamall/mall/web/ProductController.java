package com.novamall.mall.web;

import com.novamall.mall.model.*;
import com.novamall.mall.repo.Db;
import com.novamall.mall.security.AuthContext;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
public class ProductController {

    private final Db db;
    private final com.novamall.mall.service.PermissionService permission;

    public ProductController(Db db, com.novamall.mall.service.PermissionService permission) {
        this.db = db;
        this.permission = permission;
    }

    /* ---------------- 商品 ---------------- */
    @GetMapping("/products")
    public Dto.Page<Product> products(@RequestParam(required = false) String kw,
                                      @RequestParam(required = false) String category,
                                      @RequestParam(required = false) String status,
                                      @RequestParam(defaultValue = "1") int page,
                                      @RequestParam(defaultValue = "10") int size,
                                      @RequestParam(defaultValue = "updated") String sort,
                                      @RequestParam(defaultValue = "desc") String dir) {
        List<Product> list = db.all(Product.class);
        if (kw != null && !kw.isBlank()) {
            String k = kw.toLowerCase();
            list = list.stream().filter(p -> (p.getName() + p.getBrand() + p.getCategory() + p.getId()).toLowerCase().contains(k)).toList();
        }
        if (category != null && !category.isBlank()) list = list.stream().filter(p -> category.equals(p.getCategory())).toList();
        if (status != null && !status.isBlank()) list = list.stream().filter(p -> status.equals(p.getSaleStatus())).toList();

        /* 数据级隔离：运营只能看到自己负责的类目 */
        Set<String> myCats = permission.myCategories();
        if (myCats != null) list = list.stream().filter(p -> myCats.contains(p.getCategory())).toList();

        Comparator<Product> cmp = switch (sort) {
            case "sales" -> Comparator.comparing(Product::getSales, Comparator.nullsLast(Integer::compareTo));
            case "priceMin" -> Comparator.comparing(Product::getPriceMin, Comparator.nullsLast(Integer::compareTo));
            case "name" -> Comparator.comparing(Product::getName);
            default -> Comparator.comparing(Product::getUpdated, Comparator.nullsLast(LocalDateTime::compareTo));
        };
        if ("desc".equals(dir)) cmp = cmp.reversed();
        List<Product> sorted = list.stream().sorted(cmp).toList();
        int total = sorted.size();
        int from = Math.min(total, Math.max(0, (page - 1) * size));
        return new Dto.Page<>(total, sorted.subList(from, Math.min(total, from + size)));
    }

    @GetMapping("/products/{id}")
    public Map<String, Object> product(@PathVariable String id) {
        Product p = db.find(Product.class, id);
        if (p == null) throw new GlobalExceptionHandler.BizException("商品不存在", 404);
        List<Sku> skus = db.all(Sku.class).stream().filter(s -> id.equals(s.getProductId())).toList();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("product", p);
        m.put("skus", skus);
        m.put("totalStock", skus.stream().mapToInt(s -> nz(s.getStock())).sum());
        return m;
    }

    @PostMapping("/products")
    @Transactional
    public Map<String, Object> createProduct(@RequestBody Map<String, Object> body) {
        Product p = new Product();
        p.setId("P" + (10000 + db.count(Product.class) + 1));
        applyProduct(p, body);
        p.setCreated(LocalDateTime.now());
        p.setUpdated(LocalDateTime.now());
        if (p.getSales() == null) p.setSales(0);
        if (p.getRating() == null) p.setRating(5.0);
        db.save(p);

        List<Map<String, Object>> skus = (List<Map<String, Object>>) body.get("skus");
        if (skus != null) {
            int i = 1;
            for (Map<String, Object> s : skus) {
                Sku sku = new Sku();
                sku.setId("S" + (20000 + db.count(Sku.class) + i));
                sku.setProductId(p.getId());
                sku.setCode("SKU" + p.getId().substring(1) + "-" + i);
                sku.setSpec(str(s.get("spec"), "默认规格"));
                sku.setPrice(num(s.get("price"), p.getPriceMin()));
                sku.setCost(num(s.get("cost"), (int) (sku.getPrice() * 0.6)));
                sku.setStock(num(s.get("stock"), 0));
                sku.setLocked(0);
                sku.setStatus("正常");
                db.save(sku);
                i++;
            }
        }
        log("新增商品「" + p.getName() + "」");
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("product", p);
        return out;
    }

    @PutMapping("/products/{id}")
    @Transactional
    public Product updateProduct(@PathVariable String id, @RequestBody Map<String, Object> body) {
        Product p = db.find(Product.class, id);
        if (p == null) throw new GlobalExceptionHandler.BizException("商品不存在", 404);
        applyProduct(p, body);
        p.setUpdated(LocalDateTime.now());
        db.save(p);
        log("更新商品「" + p.getName() + "」");
        return p;
    }

    @PatchMapping("/products/{id}/status")
    @Transactional
    public Product productStatus(@PathVariable String id, @RequestBody Map<String, String> body) {
        Product p = db.find(Product.class, id);
        if (p == null) throw new GlobalExceptionHandler.BizException("商品不存在", 404);
        p.setSaleStatus(body.getOrDefault("status", "在售"));
        p.setUpdated(LocalDateTime.now());
        db.save(p);
        log("商品「" + p.getName() + "」调整为 " + p.getSaleStatus());
        return p;
    }

    /* ---------------- SKU / 库存 ---------------- */
    @GetMapping("/skus")
    public Map<String, Object> skus(@RequestParam(required = false) String kw,
                                    @RequestParam(required = false) String productId,
                                    @RequestParam(defaultValue = "0") int low,
                                    @RequestParam(defaultValue = "1") int page,
                                    @RequestParam(defaultValue = "10") int size) {
        List<Sku> list = db.all(Sku.class);
        if (productId != null && !productId.isBlank()) list = list.stream().filter(s -> productId.equals(s.getProductId())).toList();
        if (low == 1) list = list.stream().filter(s -> nz(s.getStock()) <= 20).toList();
        Set<String> myCats = permission.myCategories();
        if (myCats != null) {
            Set<String> allowedIds = db.all(Product.class).stream()
                    .filter(p -> myCats.contains(p.getCategory()))
                    .map(Product::getId).collect(Collectors.toSet());
            list = list.stream().filter(s -> allowedIds.contains(s.getProductId())).toList();
        }
        if (kw != null && !kw.isBlank()) {
            String k = kw.toLowerCase();
            List<Product> ps = db.all(Product.class).stream()
                    .filter(p -> (p.getName() + p.getBrand()).toLowerCase().contains(k)).toList();
            Set<String> ids = ps.stream().map(Product::getId).collect(Collectors.toSet());
            list = list.stream().filter(s -> ids.contains(s.getProductId()) || s.getCode().toLowerCase().contains(k)).toList();
        }
        List<Sku> sorted = list.stream().sorted(Comparator.comparing(Sku::getStock, Comparator.nullsLast(Integer::compareTo))).toList();
        int total = sorted.size();
        int from = Math.min(total, Math.max(0, (page - 1) * size));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", total);
        out.put("items", sorted.subList(from, Math.min(total, from + size)));
        out.put("summary", Map.of(
                "totalStock", sorted.stream().mapToInt(s -> nz(s.getStock())).sum(),
                "totalLocked", sorted.stream().mapToInt(s -> nz(s.getLocked())).sum(),
                "lowStock", sorted.stream().filter(s -> nz(s.getStock()) <= 20).count()
        ));
        return out;
    }

    @PatchMapping("/skus/{id}/stock")
    @Transactional
    public Sku adjustStock(@PathVariable String id, @RequestBody Map<String, Object> body) {
        Sku sku = db.find(Sku.class, id);
        if (sku == null) throw new GlobalExceptionHandler.BizException("SKU 不存在", 404);
        String action = String.valueOf(body.getOrDefault("action", "in"));
        int qty = num(body.get("qty"), 0);
        if (qty <= 0) throw new GlobalExceptionHandler.BizException("数量必须大于 0");
        int before = nz(sku.getStock());
        int after = action.equals("in") ? before + qty : Math.max(0, before - qty);
        sku.setStock(after);
        db.save(sku);
        db.save(new StockLog(sku.getId(), label(sku), action.equals("in") ? "入库" : "盘点",
                qty, before, after, null, AuthContext.name(),
                action.equals("in") ? "手动补货入库" : "盘点扣减"));
        log((action.equals("in") ? "补货入库 " : "盘点扣减 ") + label(sku) + " × " + qty);
        return sku;
    }

    @GetMapping("/stock-logs")
    public List<StockLog> stockLogs(@RequestParam(required = false) String skuId,
                                    @RequestParam(defaultValue = "40") int limit) {
        List<StockLog> list = db.all(StockLog.class);
        if (skuId != null && !skuId.isBlank()) list = list.stream().filter(l -> skuId.equals(l.getSkuId())).toList();
        return list.stream().sorted(Comparator.comparing(StockLog::getAt, Comparator.nullsLast(LocalDateTime::compareTo)).reversed())
                .limit(limit).toList();
    }

    @GetMapping("/warehouses")
    public List<Warehouse> warehouses() {
        return db.all(Warehouse.class, "id asc");
    }

    /* ---------------- 工具 ---------------- */
    private void applyProduct(Product p, Map<String, Object> b) {
        if (b.get("name") != null) p.setName(String.valueOf(b.get("name")));
        if (b.get("category") != null) p.setCategory(String.valueOf(b.get("category")));
        if (b.get("brand") != null) p.setBrand(String.valueOf(b.get("brand")));
        if (b.get("status") != null) p.setSaleStatus(String.valueOf(b.get("status")));
        if (b.get("priceMin") != null) p.setPriceMin(num(b.get("priceMin"), 0));
        if (b.get("priceMax") != null) p.setPriceMax(num(b.get("priceMax"), 0));
        if (b.get("tags") != null) p.setTags(String.valueOf(b.get("tags")));
        if (b.get("description") != null) p.setDescription(String.valueOf(b.get("description")));
        if (p.getSaleStatus() == null) p.setSaleStatus("在售");
        if (p.getName() == null || p.getName().isBlank()) throw new GlobalExceptionHandler.BizException("商品名称不能为空");
    }

    private String str(Object o, String def) {
        return o == null ? def : String.valueOf(o);
    }

    private int num(Object o, int def) {
        if (o == null) return def;
        try {
            return (int) Double.parseDouble(String.valueOf(o));
        } catch (Exception e) {
            return def;
        }
    }

    private int nz(Integer v) {
        return v == null ? 0 : v;
    }

    private String label(Sku s) {
        Product p = db.find(Product.class, s.getProductId());
        return (p == null ? "商品" : p.getName()) + " " + s.getSpec();
    }

    private void log(String text) {
        db.save(new AppLog(LocalDateTime.now(), AuthContext.name(), text));
    }
}
