package com.novamall.mall.web;

import com.novamall.mall.model.ChatMessage;
import com.novamall.mall.model.Conversation;
import com.novamall.mall.model.MallOrder;
import com.novamall.mall.model.Member;
import com.novamall.mall.model.OrderItem;
import com.novamall.mall.model.Product;
import com.novamall.mall.model.Sku;
import com.novamall.mall.repo.Db;
import com.novamall.mall.security.AuthContext;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * 买卖家聊天。
 *
 * 会员侧走 /api/shop/chat/**（只认会员令牌），客服侧走 /api/chat/**（后台角色）。
 * 消息用轮询拉取（3 秒），不引入 WebSocket，保证部署简单。
 */
@RestController
public class ChatController {

    private final Db db;

    public ChatController(Db db) {
        this.db = db;
    }

    public record SendReq(String content, String conversationId, String orderId,
                          String msgType, String payload, String imageData) {
    }

    /* ==================== 会员侧 ==================== */

    @GetMapping("/api/shop/chat")
    @Transactional
    public Map<String, Object> memberChat() {
        Member m = currentMember();
        Conversation c = ensureConversation(m, null);
        c.setMemberUnread(0);
        db.save(c);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("conversation", c);
        out.put("messages", messages(c.getId(), null));
        return out;
    }

    @PostMapping("/api/shop/chat/send")
    @Transactional
    public Map<String, Object> memberSend(@RequestBody SendReq req) {
        Member m = currentMember();
        Conversation c = ensureConversation(m, req.orderId());
        String type = req.msgType() == null || req.msgType().isBlank() ? "text" : req.msgType();
        String text = req.content() == null ? "" : req.content().trim();
        if ("text".equals(type) && text.isEmpty()) {
            throw new GlobalExceptionHandler.BizException("消息不能为空");
        }
        if (text.length() > 500) text = text.substring(0, 500);

        String payload = req.payload();
        if ("order".equals(type)) {
            /* 只能发自己的订单 */
            MallOrder o = db.find(MallOrder.class, req.orderId());
            if (o == null || !m.getId().equals(o.getMemberId())) {
                throw new GlobalExceptionHandler.BizException("订单不存在");
            }
            if (payload == null || payload.isBlank()) {
                payload = orderPayload(o);
            }
            if (text.isEmpty()) text = "[订单] " + o.getId();
        }
        if ("product".equals(type) && (payload == null || payload.isBlank())) {
            throw new GlobalExceptionHandler.BizException("商品信息不能为空");
        }
        String image = null;
        if ("image".equals(type)) {
            image = req.imageData();
            if (image == null || image.length() < 100) {
                throw new GlobalExceptionHandler.BizException("图片内容为空");
            }
            if (image.length() > 2_800_000) {
                throw new GlobalExceptionHandler.BizException("图片太大，请选择小一点的图片");
            }
            if (text.isEmpty()) text = "[图片]";
        }

        ChatMessage msg = new ChatMessage();
        msg.setConversationId(c.getId());
        msg.setSenderType("member");
        msg.setSenderId(m.getId());
        msg.setSenderName(m.getNickname());
        msg.setContent(text);
        msg.setMsgType(type);
        msg.setPayload(payload);
        msg.setImageData(image);
        msg.setReadFlag(false);
        msg.setAt(LocalDateTime.now());
        db.save(msg);

        c.setLastMessage("image".equals(type) ? "[图片]"
                : "order".equals(type) ? "[订单卡片] " + text.replace("[订单] ", "")
                : "product".equals(type) ? "[商品卡片] " + text.replace("[商品] ", "") : text);
        c.setLastAt(msg.getAt());
        c.setCsUnread((c.getCsUnread() == null ? 0 : c.getCsUnread()) + 1);
        c.setStatus("进行中");
        db.save(c);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("message", msg);
        return out;
    }

    @GetMapping("/api/shop/chat/messages")
    @Transactional
    public List<ChatMessage> memberMessages(@RequestParam(required = false) Long after) {
        Member m = currentMember();
        Conversation c = ensureConversation(m, null);
        c.setMemberUnread(0);
        db.save(c);
        return messages(c.getId(), after, "member");
    }

    /* ==================== 客服侧 ==================== */

    @GetMapping("/api/chat/conversations")
    public List<Map<String, Object>> conversations(@RequestParam(required = false) String status) {
        boolean isCs = "cs".equals(AuthContext.get().role());
        String me = AuthContext.get().account();
        List<Conversation> list = db.all(Conversation.class).stream()
                /* 客服只看自己客户的会话，以及还没人接待的 */
                .filter(c -> !isCs || isMyCustomer(c.getMemberId(), me))
                .filter(c -> status == null || status.isBlank() || status.equals(c.getStatus()))
                .sorted(Comparator.comparing(Conversation::getLastAt,
                        Comparator.nullsLast(LocalDateTime::compareTo)).reversed())
                .toList();
        return list.stream().map(c -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", c.getId());
            m.put("memberId", c.getMemberId());
            m.put("memberName", c.getMemberName());
            m.put("subject", c.getSubject());
            m.put("orderId", c.getOrderId());
            m.put("lastMessage", c.getLastMessage());
            m.put("lastAt", c.getLastAt());
            m.put("csUnread", c.getCsUnread() == null ? 0 : c.getCsUnread());
            m.put("status", c.getStatus());
            m.put("assigneeName", c.getAssigneeName());
            /* 会员的专属客服，方便工作台判断归属 */
            Member owner = db.find(Member.class, c.getMemberId());
            m.put("ownerAccount", owner == null ? null : owner.getServiceAgent());
            m.put("ownerName", owner == null ? null : owner.getServiceAgentName());
            return m;
        }).toList();
    }

    @GetMapping("/api/chat/messages")
    @Transactional
    public List<ChatMessage> csMessages(@RequestParam String conversationId,
                                        @RequestParam(required = false) Long after) {
        Conversation c = db.find(Conversation.class, conversationId);
        if (c == null) throw new GlobalExceptionHandler.BizException("会话不存在", 404);
        c.setCsUnread(0);
        db.save(c);
        return messages(conversationId, after, "cs");
    }

    @PostMapping("/api/chat/send")
    @Transactional
    public Map<String, Object> csSend(@RequestBody SendReq req) {
        if (req.conversationId() == null) {
            throw new GlobalExceptionHandler.BizException("会话不存在", 404);
        }
        Conversation c = db.find(Conversation.class, req.conversationId());
        if (c == null) throw new GlobalExceptionHandler.BizException("会话不存在", 404);
        String text = req.content() == null ? "" : req.content().trim();
        if (text.length() > 500) text = text.substring(0, 500);

        ChatMessage msg = new ChatMessage();
        msg.setConversationId(c.getId());
        msg.setSenderType("cs");
        String csType = req.msgType() == null || req.msgType().isBlank() ? "text" : req.msgType();
        msg.setMsgType(csType);
        msg.setPayload(req.payload());
        msg.setReadFlag(false);
        if ("image".equals(csType)) {
            if (req.imageData() == null || req.imageData().length() < 100) {
                throw new GlobalExceptionHandler.BizException("图片内容为空");
            }
            if (req.imageData().length() > 2_800_000) {
                throw new GlobalExceptionHandler.BizException("图片太大，请选择小一点的图片");
            }
            msg.setImageData(req.imageData());
            if (text.isEmpty()) text = "[图片]";
        }
        msg.setSenderId(AuthContext.get().account());
        msg.setSenderName(AuthContext.name());
        msg.setContent(text);
        msg.setAt(LocalDateTime.now());
        db.save(msg);

        c.setLastMessage("image".equals(csType) ? "[图片]" : text);
        c.setLastAt(msg.getAt());
        c.setMemberUnread((c.getMemberUnread() == null ? 0 : c.getMemberUnread()) + 1);
        c.setStatus("进行中");
        if (c.getAssignee() == null || c.getAssignee().isBlank()) {
            c.setAssignee(AuthContext.get().account());
            c.setAssigneeName(AuthContext.name());
        }
        db.save(c);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("message", msg);
        return out;
    }

    /** 客服接入会话 */
    @PostMapping("/api/chat/claim")
    @Transactional
    public Conversation claim(@RequestBody Map<String, String> body) {
        Conversation c = db.find(Conversation.class, body.get("conversationId"));
        if (c == null) throw new GlobalExceptionHandler.BizException("会话不存在", 404);
        c.setAssignee(AuthContext.get().account());
        c.setAssigneeName(AuthContext.name());
        c.setStatus("进行中");
        db.save(c);
        return c;
    }

    /** 结束会话 */
    @PostMapping("/api/chat/close")
    @Transactional
    public Dto.Ok close(@RequestBody Map<String, String> body) {
        Conversation c = db.find(Conversation.class, body.get("conversationId"));
        if (c == null) throw new GlobalExceptionHandler.BizException("会话不存在", 404);
        c.setStatus("已结束");
        db.save(c);
        return Dto.Ok.of("会话已结束");
    }

    /** 商品基础信息（客服在聊天里查看商品卡片用） */
    @GetMapping("/api/chat/product")
    public Map<String, Object> productInfo(@RequestParam String id) {
        Product p = db.find(Product.class, id);
        if (p == null) throw new GlobalExceptionHandler.BizException("商品不存在", 404);
        List<Sku> skus = db.all(Sku.class).stream()
                .filter(s -> p.getId().equals(s.getProductId())).toList();
        int stock = skus.stream().mapToInt(s -> s.getStock() == null ? 0 : s.getStock()).sum();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", p.getId());
        out.put("name", p.getName());
        out.put("brand", p.getBrand());
        out.put("category", p.getCategory());
        out.put("priceMin", p.getPriceMin());
        out.put("sales", p.getSales());
        out.put("stock", stock);
        out.put("specs", skus.stream().map(Sku::getSpec).toList());
        return out;
    }

    /** 客服端未读汇总（顶部提示用） */
    @GetMapping("/api/chat/summary")
    public Map<String, Object> summary() {
        List<Conversation> list = db.all(Conversation.class);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", list.size());
        out.put("unread", list.stream().mapToInt(c -> c.getCsUnread() == null ? 0 : c.getCsUnread()).sum());
        out.put("open", list.stream().filter(c -> !"已结束".equals(c.getStatus())).count());
        return out;
    }

    /* ==================== 工具 ==================== */

    private boolean isMyCustomer(String memberId, String agent) {
        Member m = db.find(Member.class, memberId);
        if (m == null) return true;
        String owner = m.getServiceAgent();
        return owner == null || owner.isBlank() || owner.equals(agent);
    }

    private List<ChatMessage> messages(String conversationId, Long after) {
        return messages(conversationId, after, null);
    }

    /**
     * 拉取消息；readerType 非空时，把对方发来的消息标记为已读（用于已读回执）。
     */
    private List<ChatMessage> messages(String conversationId, Long after, String readerType) {
        List<ChatMessage> all = db.all(ChatMessage.class);
        if (readerType != null) {
            boolean changed = false;
            for (ChatMessage m : all) {
                if (conversationId.equals(m.getConversationId())
                        && !readerType.equals(m.getSenderType())
                        && !Boolean.TRUE.equals(m.getReadFlag())) {
                    m.setReadFlag(true);
                    db.save(m);
                    changed = true;
                }
            }
            if (changed) all = db.all(ChatMessage.class);
        }
        return all.stream()
                .filter(m -> conversationId.equals(m.getConversationId()))
                .filter(m -> after == null || m.getId() > after)
                .sorted(Comparator.comparing(ChatMessage::getId))
                .toList();
    }

    private String orderPayload(MallOrder o) {
        List<OrderItem> items = db.all(OrderItem.class).stream()
                .filter(i -> o.getId().equals(i.getOrderId())).toList();
        StringBuilder sb = new StringBuilder("{");
        sb.append("\"orderId\":\"").append(o.getId()).append("\",");
        sb.append("\"status\":\"").append(o.getStatus()).append("\",");
        sb.append("\"payAmount\":").append(o.getPayAmount() == null ? 0 : o.getPayAmount()).append(",");
        sb.append("\"title\":\"").append(items.isEmpty() ? "订单" : items.get(0).getTitle().replace("\"", "")).append("\",");
        sb.append("\"spec\":\"").append(items.isEmpty() ? "" : String.valueOf(items.get(0).getSpec()).replace("\"", "")).append("\",");
        sb.append("\"qty\":").append(items.isEmpty() ? 1 : items.get(0).getQty());
        sb.append("}");
        return sb.toString();
    }

    private Conversation ensureConversation(Member m, String orderId) {
        List<Conversation> list = db.query("select c from Conversation c where c.memberId = :mid",
                Conversation.class, Map.of("mid", m.getId()));
        if (!list.isEmpty()) {
            Conversation c = list.get(0);
            if (orderId != null && c.getOrderId() == null) {
                c.setOrderId(orderId);
                c.setSubject("订单咨询");
                db.save(c);
            }
            return c;
        }
        Conversation c = new Conversation();
        c.setId("CV" + System.currentTimeMillis() % 100000000L);
        c.setMemberId(m.getId());
        c.setMemberName(m.getNickname());
        c.setSubject(orderId != null ? "订单咨询" : "售前咨询");
        c.setOrderId(orderId);
        c.setLastMessage("");
        c.setLastAt(LocalDateTime.now());
        c.setMemberUnread(0);
        c.setCsUnread(0);
        c.setStatus("进行中");
        c.setCreatedAt(LocalDateTime.now());
        db.save(c);

        /* 自动欢迎语 */
        ChatMessage welcome = new ChatMessage();
        welcome.setConversationId(c.getId());
        welcome.setSenderType("cs");
        welcome.setSenderId("system");
        welcome.setSenderName("NovaMall 客服");
        welcome.setContent("您好，我是 NovaMall 客服，关于商品、订单或售后都可以直接问我～");
        welcome.setAt(LocalDateTime.now());
        db.save(welcome);
        c.setLastMessage(welcome.getContent());
        c.setLastAt(welcome.getAt());
        db.save(c);
        return c;
    }

    private Member currentMember() {
        String id = AuthContext.get().account();
        Member m = db.find(Member.class, id);
        if (m == null) throw new GlobalExceptionHandler.BizException("会员不存在", 401);
        return m;
    }
}
