package com.novamall.mall.service;

import com.novamall.mall.model.*;
import com.novamall.mall.repo.Db;
import com.novamall.mall.security.AuthContext;
import com.novamall.mall.web.GlobalExceptionHandler;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * 采购（进货）流程：
 *   新建采购单（待审核）→ 审核（已审核）→ 收货入库（已入库，SKU 库存增加并记录流水）
 */
@Service
public class PurchaseService {

    private final Db db;

    @PersistenceContext
    private EntityManager em;

    public PurchaseService(Db db) {
        this.db = db;
    }

    public record Line(String skuId, Integer qty, Integer costPrice) {
    }

    public record CreateReq(String supplierId, List<Line> items, String warehouseId, String remark) {
    }

    @Transactional
    public PurchaseOrder create(CreateReq req) {
        if (req.items() == null || req.items().isEmpty()) {
            throw new GlobalExceptionHandler.BizException("请至少选择一个商品");
        }
        Supplier sup = db.find(Supplier.class, req.supplierId());
        if (sup == null) throw new GlobalExceptionHandler.BizException("供应商不存在");

        PurchaseOrder o = new PurchaseOrder();
        o.setId("PO" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss")));
        o.setSupplierId(sup.getId());
        o.setSupplierName(sup.getName());
        o.setStatus("待审核");
        o.setBuyer(AuthContext.name());
        o.setWarehouseId(req.warehouseId() == null || req.warehouseId().isBlank() ? "W01" : req.warehouseId());
        o.setRemark(req.remark());
        o.setCreatedAt(LocalDateTime.now());

        int totalQty = 0;
        int totalAmount = 0;
        List<PurchaseItem> items = new ArrayList<>();
        for (Line l : req.items()) {
            Sku sku = db.find(Sku.class, l.skuId());
            if (sku == null) throw new GlobalExceptionHandler.BizException("SKU 不存在：" + l.skuId());
            int qty = l.qty() == null ? 0 : l.qty();
            if (qty <= 0) throw new GlobalExceptionHandler.BizException("数量必须大于 0");
            int cost = l.costPrice() != null && l.costPrice() > 0
                    ? l.costPrice() : (sku.getCost() == null ? 0 : sku.getCost());
            Product p = db.find(Product.class, sku.getProductId());

            PurchaseItem it = new PurchaseItem();
            it.setOrderId(o.getId());
            it.setSkuId(sku.getId());
            it.setSkuName(p == null ? sku.getId() : p.getName());
            it.setSpec(sku.getSpec());
            it.setQty(qty);
            it.setCostPrice(cost);
            it.setAmount(cost * qty);
            it.setReceivedQty(0);
            items.add(it);

            totalQty += qty;
            totalAmount += cost * qty;
        }
        o.setTotalQty(totalQty);
        o.setTotalAmount(totalAmount);
        db.save(o);
        items.forEach(db::save);

        db.save(new AppLog(LocalDateTime.now(), AuthContext.name(),
                "创建采购单 " + o.getId() + "（" + sup.getName() + "，" + totalQty + " 件）"));
        return o;
    }

    @Transactional
    public PurchaseOrder approve(String id) {
        PurchaseOrder o = load(id);
        if (!"待审核".equals(o.getStatus())) {
            throw new GlobalExceptionHandler.BizException("只有待审核的采购单可以审核");
        }
        o.setStatus("已审核");
        o.setApprovedAt(LocalDateTime.now());
        db.save(o);
        db.save(new AppLog(LocalDateTime.now(), AuthContext.name(), "审核采购单 " + id));
        return o;
    }

    /** 收货入库：增加 SKU 库存、更新进价、写库存流水 */
    @Transactional
    public PurchaseOrder receive(String id) {
        PurchaseOrder o = load(id);
        if ("已入库".equals(o.getStatus())) {
            throw new GlobalExceptionHandler.BizException("该采购单已入库");
        }
        if ("已取消".equals(o.getStatus())) {
            throw new GlobalExceptionHandler.BizException("已取消的采购单不能入库");
        }
        List<PurchaseItem> items = db.all(PurchaseItem.class).stream()
                .filter(i -> id.equals(i.getOrderId())).toList();
        if (items.isEmpty()) throw new GlobalExceptionHandler.BizException("采购单没有明细");

        for (PurchaseItem it : items) {
            int qty = it.getQty() == null ? 0 : it.getQty();
            if (qty <= 0) continue;
            /* 原子加库存，避免并发覆盖 */
            em.createQuery("update Sku s set s.stock = s.stock + :q where s.id = :id")
                    .setParameter("q", qty)
                    .setParameter("id", it.getSkuId())
                    .executeUpdate();
            em.flush();
            Sku sku = db.find(Sku.class, it.getSkuId());
            if (sku == null) continue;

            int after = sku.getStock() == null ? 0 : sku.getStock();
            int before = after - qty;
            /* 最新进价即为成本 */
            if (it.getCostPrice() != null && it.getCostPrice() > 0) {
                sku.setCost(it.getCostPrice());
                db.save(sku);
            }

            StockLog log = new StockLog();
            log.setSkuId(sku.getId());
            log.setSkuName(it.getSkuName() + " · " + it.getSpec());
            log.setBizType("采购入库");
            log.setQty(qty);
            log.setBefore(before);
            log.setAfter(after);
            log.setOrderNo(o.getId());
            log.setOperator(AuthContext.name());
            log.setRemark("供应商 " + o.getSupplierName());
            log.setAt(LocalDateTime.now());
            db.save(log);

            it.setReceivedQty(qty);
            db.save(it);
        }

        o.setStatus("已入库");
        o.setReceivedAt(LocalDateTime.now());
        db.save(o);
        db.save(new AppLog(LocalDateTime.now(), AuthContext.name(),
                "采购单 " + id + " 已入库（" + o.getTotalQty() + " 件）"));
        return o;
    }

    @Transactional
    public PurchaseOrder cancel(String id) {
        PurchaseOrder o = load(id);
        if ("已入库".equals(o.getStatus())) {
            throw new GlobalExceptionHandler.BizException("已入库的采购单不能取消");
        }
        o.setStatus("已取消");
        db.save(o);
        db.save(new AppLog(LocalDateTime.now(), AuthContext.name(), "取消采购单 " + id));
        return o;
    }

    /* ==================== 采购退货 ==================== */

    public record ReturnLine(String skuId, Integer qty) {
    }

    public record ReturnReq(String purchaseId, String reason, List<ReturnLine> items) {
    }

    @Transactional
    public PurchaseReturn createReturn(ReturnReq req) {
        PurchaseOrder po = load(req.purchaseId());
        if (!"已入库".equals(po.getStatus())) {
            throw new GlobalExceptionHandler.BizException("只有已入库的采购单可以退货");
        }
        if (req.items() == null || req.items().isEmpty()) {
            throw new GlobalExceptionHandler.BizException("请选择要退的商品");
        }
        List<PurchaseItem> poItems = db.all(PurchaseItem.class).stream()
                .filter(i -> po.getId().equals(i.getOrderId())).toList();

        PurchaseReturn r = new PurchaseReturn();
        r.setId("PR" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss")));
        r.setPurchaseId(po.getId());
        r.setSupplierId(po.getSupplierId());
        r.setSupplierName(po.getSupplierName());
        r.setStatus("待审核");
        r.setReason(req.reason() == null ? "质量问题" : req.reason());
        r.setOperator(AuthContext.name());
        r.setCreatedAt(LocalDateTime.now());

        int totalQty = 0, totalAmount = 0;
        List<PurchaseReturnItem> items = new ArrayList<>();
        for (ReturnLine l : req.items()) {
            PurchaseItem src = poItems.stream().filter(x -> x.getSkuId().equals(l.skuId())).findFirst().orElse(null);
            if (src == null) throw new GlobalExceptionHandler.BizException("该商品不在原采购单中");
            int qty = l.qty() == null ? 0 : l.qty();
            if (qty <= 0) throw new GlobalExceptionHandler.BizException("退货数量必须大于 0");
            int bought = src.getQty() == null ? 0 : src.getQty();
            if (qty > bought) throw new GlobalExceptionHandler.BizException("退货数量不能超过采购数量（" + bought + "）");

            PurchaseReturnItem it = new PurchaseReturnItem();
            it.setReturnId(r.getId());
            it.setSkuId(src.getSkuId());
            it.setSkuName(src.getSkuName());
            it.setSpec(src.getSpec());
            it.setQty(qty);
            it.setCostPrice(src.getCostPrice());
            it.setAmount((src.getCostPrice() == null ? 0 : src.getCostPrice()) * qty);
            items.add(it);

            totalQty += qty;
            totalAmount += it.getAmount();
        }
        r.setTotalQty(totalQty);
        r.setTotalAmount(totalAmount);
        db.save(r);
        items.forEach(db::save);

        db.save(new AppLog(LocalDateTime.now(), AuthContext.name(),
                "创建采购退货单 " + r.getId() + "（" + po.getSupplierName() + "，" + totalQty + " 件）"));
        return r;
    }

    /** 退货出库：扣库存（库存不足则拒绝）、写流水、冲减应付 */
    @Transactional
    public PurchaseReturn approveReturn(String id) {
        PurchaseReturn r = db.find(PurchaseReturn.class, id);
        if (r == null) throw new GlobalExceptionHandler.BizException("退货单不存在", 404);
        if (!"待审核".equals(r.getStatus())) {
            throw new GlobalExceptionHandler.BizException("只有待审核的退货单可以确认");
        }
        List<PurchaseReturnItem> items = db.all(PurchaseReturnItem.class).stream()
                .filter(i -> id.equals(i.getReturnId())).toList();

        for (PurchaseReturnItem it : items) {
            int qty = it.getQty() == null ? 0 : it.getQty();
            if (qty <= 0) continue;
            /* 条件更新：库存足够才扣，避免负库存 */
            int affected = em.createQuery(
                            "update Sku s set s.stock = s.stock - :q where s.id = :id and s.stock >= :q")
                    .setParameter("q", qty)
                    .setParameter("id", it.getSkuId())
                    .executeUpdate();
            if (affected == 0) {
                throw new GlobalExceptionHandler.BizException(
                        "库存不足，无法退货：" + it.getSkuName() + "（当前库存不足以退 " + qty + " 件）");
            }
            em.flush();
            Sku sku = db.find(Sku.class, it.getSkuId());
            if (sku == null) continue;
            int after = sku.getStock() == null ? 0 : sku.getStock();

            StockLog log = new StockLog();
            log.setSkuId(sku.getId());
            log.setSkuName(it.getSkuName() + " · " + it.getSpec());
            log.setBizType("采购退货");
            log.setQty(-qty);
            log.setBefore(after + qty);
            log.setAfter(after);
            log.setOrderNo(r.getId());
            log.setOperator(AuthContext.name());
            log.setRemark("退给供应商 " + r.getSupplierName());
            log.setAt(LocalDateTime.now());
            db.save(log);
        }

        r.setStatus("已退货");
        r.setDoneAt(LocalDateTime.now());
        db.save(r);
        db.save(new AppLog(LocalDateTime.now(), AuthContext.name(),
                "采购退货单 " + id + " 已确认出库（" + r.getTotalQty() + " 件）"));
        return r;
    }

    @Transactional
    public PurchaseReturn cancelReturn(String id) {
        PurchaseReturn r = db.find(PurchaseReturn.class, id);
        if (r == null) throw new GlobalExceptionHandler.BizException("退货单不存在", 404);
        if (!"待审核".equals(r.getStatus())) {
            throw new GlobalExceptionHandler.BizException("只有待审核的退货单可以取消");
        }
        r.setStatus("已取消");
        db.save(r);
        return r;
    }

    private PurchaseOrder load(String id) {
        PurchaseOrder o = db.find(PurchaseOrder.class, id);
        if (o == null) throw new GlobalExceptionHandler.BizException("采购单不存在", 404);
        return o;
    }
}
