package com.novamall.mall.web;

import com.novamall.mall.model.*;
import com.novamall.mall.repo.Db;
import com.novamall.mall.service.PurchaseService;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/** 采购 / 进货 */
@RestController
@RequestMapping("/api")
public class PurchaseController {

    private final Db db;
    private final PurchaseService purchaseService;

    public PurchaseController(Db db, PurchaseService purchaseService) {
        this.db = db;
        this.purchaseService = purchaseService;
    }

    /* ---------------- 供应商 ---------------- */
    @GetMapping("/suppliers")
    public List<Supplier> suppliers() {
        return db.all(Supplier.class).stream()
                .sorted(Comparator.comparing(Supplier::getId))
                .toList();
    }

    @PostMapping("/suppliers")
    @Transactional
    public Supplier createSupplier(@RequestBody Supplier req) {
        if (req.getName() == null || req.getName().isBlank()) {
            throw new GlobalExceptionHandler.BizException("请填写供应商名称");
        }
        Supplier s = new Supplier();
        s.setId("SUP" + (db.count(Supplier.class) + 1));
        s.setName(req.getName().trim());
        s.setCategory(req.getCategory());
        s.setContact(req.getContact());
        s.setPhone(req.getPhone());
        s.setSettleType(req.getSettleType() == null ? "月结30天" : req.getSettleType());
        s.setRating(req.getRating() == null ? "B" : req.getRating());
        s.setStatus("合作中");
        s.setCreatedAt(LocalDateTime.now());
        db.save(s);
        return s;
    }

    /* ---------------- 采购单 ---------------- */
    @GetMapping("/purchases")
    public Map<String, Object> list(@RequestParam(required = false) String status,
                                    @RequestParam(required = false) String kw,
                                    @RequestParam(defaultValue = "1") int page,
                                    @RequestParam(defaultValue = "10") int size) {
        List<PurchaseOrder> all = db.all(PurchaseOrder.class).stream()
                .filter(o -> status == null || status.isBlank() || status.equals(o.getStatus()))
                .filter(o -> kw == null || kw.isBlank()
                        || o.getId().toLowerCase().contains(kw.toLowerCase())
                        || (o.getSupplierName() != null && o.getSupplierName().contains(kw)))
                .sorted(Comparator.comparing(PurchaseOrder::getCreatedAt,
                        Comparator.nullsLast(LocalDateTime::compareTo)).reversed())
                .toList();

        int total = all.size();
        int from = Math.max(0, (page - 1) * size);
        List<Map<String, Object>> items = all.stream()
                .skip(from).limit(size).map(this::vo).toList();

        Map<String, Object> kpi = new LinkedHashMap<>();
        kpi.put("total", total);
        kpi.put("pending", all.stream().filter(o -> "待审核".equals(o.getStatus())).count());
        kpi.put("approved", all.stream().filter(o -> "已审核".equals(o.getStatus())).count());
        kpi.put("received", all.stream().filter(o -> "已入库".equals(o.getStatus())).count());
        kpi.put("amount", all.stream().mapToInt(o -> o.getTotalAmount() == null ? 0 : o.getTotalAmount()).sum());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", total);
        out.put("items", items);
        out.put("kpi", kpi);
        return out;
    }

    @GetMapping("/purchases/{id}")
    public Map<String, Object> detail(@PathVariable String id) {
        PurchaseOrder o = db.find(PurchaseOrder.class, id);
        if (o == null) throw new GlobalExceptionHandler.BizException("采购单不存在", 404);
        List<PurchaseItem> items = db.all(PurchaseItem.class).stream()
                .filter(i -> id.equals(i.getOrderId())).toList();
        Map<String, Object> out = vo(o);
        out.put("lines", items);
        return out;
    }

    @PostMapping("/purchases")
    public PurchaseOrder create(@RequestBody PurchaseService.CreateReq req) {
        return purchaseService.create(req);
    }

    @PostMapping("/purchases/{id}/approve")
    public PurchaseOrder approve(@PathVariable String id) {
        return purchaseService.approve(id);
    }

    @PostMapping("/purchases/{id}/receive")
    public PurchaseOrder receive(@PathVariable String id) {
        return purchaseService.receive(id);
    }

    @PostMapping("/purchases/{id}/cancel")
    public PurchaseOrder cancel(@PathVariable String id) {
        return purchaseService.cancel(id);
    }

    /* ---------------- 采购退货 ---------------- */

    @GetMapping("/purchase-returns")
    public Map<String, Object> returns(@RequestParam(required = false) String status,
                                       @RequestParam(defaultValue = "1") int page,
                                       @RequestParam(defaultValue = "10") int size) {
        List<PurchaseReturn> all = db.all(PurchaseReturn.class).stream()
                .filter(r -> status == null || status.isBlank() || status.equals(r.getStatus()))
                .sorted(Comparator.comparing(PurchaseReturn::getCreatedAt,
                        Comparator.nullsLast(LocalDateTime::compareTo)).reversed())
                .toList();
        int total = all.size();
        int from = Math.max(0, (page - 1) * size);
        List<Map<String, Object>> items = all.stream().skip(from).limit(size).map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", r.getId());
            m.put("purchaseId", r.getPurchaseId());
            m.put("supplierName", r.getSupplierName());
            m.put("status", r.getStatus());
            m.put("totalQty", r.getTotalQty());
            m.put("totalAmount", r.getTotalAmount());
            m.put("reason", r.getReason());
            m.put("operator", r.getOperator());
            m.put("createdAt", r.getCreatedAt());
            m.put("doneAt", r.getDoneAt());
            return m;
        }).toList();

        Map<String, Object> kpi = new LinkedHashMap<>();
        kpi.put("total", total);
        kpi.put("pending", all.stream().filter(r -> "待审核".equals(r.getStatus())).count());
        kpi.put("done", all.stream().filter(r -> "已退货".equals(r.getStatus())).count());
        kpi.put("amount", all.stream().mapToInt(r -> r.getTotalAmount() == null ? 0 : r.getTotalAmount()).sum());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", total);
        out.put("items", items);
        out.put("kpi", kpi);
        return out;
    }

    @PostMapping("/purchase-returns")
    public PurchaseReturn createReturn(@RequestBody PurchaseService.ReturnReq req) {
        return purchaseService.createReturn(req);
    }

    @PostMapping("/purchase-returns/{id}/approve")
    public PurchaseReturn approveReturn(@PathVariable String id) {
        return purchaseService.approveReturn(id);
    }

    @PostMapping("/purchase-returns/{id}/cancel")
    public PurchaseReturn cancelReturn(@PathVariable String id) {
        return purchaseService.cancelReturn(id);
    }

    /** 已入库采购单的明细（用于发起退货） */
    @GetMapping("/purchases/{id}/received-lines")
    public List<Map<String, Object>> receivedLines(@PathVariable String id) {
        return db.all(PurchaseItem.class).stream()
                .filter(i -> id.equals(i.getOrderId()))
                .map(i -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("skuId", i.getSkuId());
                    m.put("skuName", i.getSkuName());
                    m.put("spec", i.getSpec());
                    m.put("qty", i.getQty());
                    m.put("costPrice", i.getCostPrice());
                    Sku s = db.find(Sku.class, i.getSkuId());
                    m.put("stock", s == null ? 0 : s.getStock());
                    return m;
                }).toList();
    }

    /** 可采购的 SKU（含当前库存与成本） */
    @GetMapping("/purchases/options")
    public List<Map<String, Object>> options() {
        Map<String, Product> products = db.all(Product.class).stream()
                .collect(Collectors.toMap(Product::getId, p -> p, (a, b) -> a));
        return db.all(Sku.class).stream().map(s -> {
            Product p = products.get(s.getProductId());
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", s.getId());
            m.put("name", p == null ? s.getId() : p.getName());
            m.put("spec", s.getSpec());
            m.put("stock", s.getStock());
            m.put("cost", s.getCost());
            m.put("price", s.getPrice());
            return m;
        }).toList();
    }

    private Map<String, Object> vo(PurchaseOrder o) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", o.getId());
        m.put("supplierId", o.getSupplierId());
        m.put("supplierName", o.getSupplierName());
        m.put("status", o.getStatus());
        m.put("totalQty", o.getTotalQty());
        m.put("totalAmount", o.getTotalAmount());
        m.put("buyer", o.getBuyer());
        m.put("remark", o.getRemark());
        m.put("warehouseId", o.getWarehouseId());
        m.put("createdAt", o.getCreatedAt());
        m.put("approvedAt", o.getApprovedAt());
        m.put("receivedAt", o.getReceivedAt());
        return m;
    }
}
