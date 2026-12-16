package com.shangzhen.workbench;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

/**
 * 统一积分扣费、预扣冻结、失败自动退分与渠道额度管理服务（第一阶段统一按 1 积分/次扣减，预留分档配置）。
 * 所有 AI 模型调用（数据助手、知识库问答、商品识别、参考视频拆解、脚本/方向/短剧生成、视频出片）均经此服务记账。
 */
@Service
public class BillingService {
    /** 现阶段全链路 AI 操作统一按 1 积分计费，后续分档定价只需调整 COST_TABLE */
    public static final int UNIFIED_UNIT_POINTS = 1;
    public static final long DEFAULT_INITIAL_QUOTA = 500L;

    private static final Map<String, Integer> COST_TABLE = Map.of(
            "ASSISTANT", UNIFIED_UNIT_POINTS,
            "KNOWLEDGE_QA", UNIFIED_UNIT_POINTS,
            "ANALYSIS", UNIFIED_UNIT_POINTS,
            "STORYBOARD", UNIFIED_UNIT_POINTS,
            "SCRIPT", UNIFIED_UNIT_POINTS,
            "STORY", UNIFIED_UNIT_POINTS,
            "VIDEO", UNIFIED_UNIT_POINTS
    );

    private static final Map<String, String> KIND_LABELS = Map.of(
            "ASSISTANT", "数据助手问答",
            "KNOWLEDGE_QA", "知识库 AI 问答",
            "ANALYSIS", "商品多维识图",
            "STORYBOARD", "参考视频拆镜",
            "SCRIPT", "营销脚本与方向",
            "STORY", "短剧剧本与分镜",
            "VIDEO", "AI 视频生成"
    );

    private final Store s;
    private final TeamService team;

    public BillingService(Store s, TeamService team) {
        this.s = s;
        this.team = team;
    }

    public int costFor(String kind) {
        return COST_TABLE.getOrDefault(kind, UNIFIED_UNIT_POINTS);
    }

    /** 兼容旧调用点：直接记一条已结算流水（若传入 <=0 则自动按当前统一 1 积分扣减） */
    @Transactional
    public void record(String client, String user, String kind, String label, int points) {
        int cost = points > 0 ? points : costFor(kind);
        charge(client, user, kind, label, cost, Store.id());
    }

    /** 同步 AI 调用扣分：锁客户行校验余额并记录 COMMITTED 流水，返回 refId 供异常时自动退分 */
    @Transactional
    public String charge(String client, String user, String kind, String label, int points, String refId) {
        return deduct(client, user, kind, label, points > 0 ? points : costFor(kind), refId, "COMMITTED");
    }

    /** 异步 AI 任务预扣冻结（如视频生成）：先冻结 1 积分，成功调 commit，失败/取消调 refund */
    @Transactional
    public String freeze(String client, String user, String kind, String label, int points, String refId) {
        return deduct(client, user, kind, label, points > 0 ? points : costFor(kind), refId, "FROZEN");
    }

    private String deduct(String client, String user, String kind, String label, int points, String refId, String status) {
        s.db.queryForObject("SELECT id FROM clients WHERE id=? FOR UPDATE", String.class, client);
        long quota = ensureQuota(client, user);
        long used = activePoints(client);
        long available = quota - used;
        if (available < points) {
            throw new ResponseStatusException(HttpStatus.PAYMENT_REQUIRED,
                    "当前客户空间积分不足（剩余 " + Math.max(0, available) + " 积分，本次需 " + points + " 积分），请联系管理员补充额度");
        }
        String key = (refId == null || refId.isBlank()) ? Store.id() : refId;
        String clipped = label == null ? kind : (label.length() > 200 ? label.substring(0, 200) : label);
        s.db.update(
                "INSERT INTO usage_records(id,client_id,kind,label,points,created_by,created_at,status,ref_id,note) VALUES(?,?,?,?,?,?,?,?,?,?)",
                Store.id(), client, kind, clipped, points, user, Store.now(), status, key, "");
        return key;
    }

    /** 异步任务成功：将冻结记录转为已结算 */
    @Transactional
    public void commit(String refId) {
        if (refId == null || refId.isBlank()) return;
        s.db.update("UPDATE usage_records SET status='COMMITTED' WHERE ref_id=? AND status='FROZEN'", refId);
    }

    /** 任务失败或取消：幂等自动退分，避免重复退分 */
    @Transactional
    public void refund(String refId, String reason) {
        if (refId == null || refId.isBlank()) return;
        String note = reason == null || reason.isBlank() ? "模型调用失败自动退分" : (reason.length() > 280 ? reason.substring(0, 280) : reason);
        s.db.update("UPDATE usage_records SET status='REFUNDED', note=? WHERE ref_id=? AND status IN ('FROZEN','COMMITTED')", note, refId);
    }

    /** 管理员人工充额并记录渠道/销售归属（支持正数充值或负数核销） */
    @Transactional
    public Map<String, Object> recharge(String client, String user, long deltaPoints, String channelName, String salesOwner, String note) {
        s.access(client, user);
        team.requireAdmin(user);
        if (deltaPoints == 0 || Math.abs(deltaPoints) > 10_000_000L) {
            throw Store.bad("单次调整积分需为非零且不超过 10,000,000");
        }
        s.db.queryForObject("SELECT id FROM clients WHERE id=? FOR UPDATE", String.class, client);
        long currentQuota = ensureQuota(client, user);
        long nextQuota = currentQuota + deltaPoints;
        if (nextQuota < 0) throw Store.bad("调整后总额度不能小于 0");
        String ch = (channelName == null || channelName.isBlank()) ? "官方直客" : channelName.trim();
        String owner = salesOwner == null ? "" : salesOwner.trim();
        String remark = note == null ? "" : note.trim();
        var now = Store.now();
        s.db.update("UPDATE client_points_quota SET quota=?, updated_by=?, updated_at=? WHERE client_id=?", nextQuota, user, now, client);
        String rid = Store.id();
        s.db.update("INSERT INTO points_channel_records(id,client_id,channel_name,sales_owner,delta_points,note,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)",
                rid, client, ch, owner, deltaPoints, remark, user, now);
        s.audit(client, user, "渠道积分充值", ch + (owner.isBlank() ? "" : " / " + owner) + " " + (deltaPoints > 0 ? "+" : "") + deltaPoints + " 积分");
        return balanceOf(client);
    }

    private long ensureQuota(String client, String user) {
        List<Long> found = s.db.queryForList("SELECT quota FROM client_points_quota WHERE client_id=?", Long.class, client);
        if (!found.isEmpty() && found.get(0) != null) return found.get(0);
        s.db.update("INSERT INTO client_points_quota(client_id,quota,updated_by,updated_at) VALUES(?,?,?,?)",
                client, DEFAULT_INITIAL_QUOTA, user, Store.now());
        return DEFAULT_INITIAL_QUOTA;
    }

    private long activePoints(String client) {
        Long sum = s.db.queryForObject(
                "SELECT COALESCE(SUM(points),0) FROM usage_records WHERE client_id=? AND status IN ('FROZEN','COMMITTED')",
                Long.class, client);
        return sum == null ? 0L : sum;
    }

    public Map<String, Object> balanceOf(String client) {
        List<Long> qRows = s.db.queryForList("SELECT quota FROM client_points_quota WHERE client_id=?", Long.class, client);
        long quota = (!qRows.isEmpty() && qRows.get(0) != null) ? qRows.get(0) : DEFAULT_INITIAL_QUOTA;
        Long committed = s.db.queryForObject("SELECT COALESCE(SUM(points),0) FROM usage_records WHERE client_id=? AND status='COMMITTED'", Long.class, client);
        Long frozen = s.db.queryForObject("SELECT COALESCE(SUM(points),0) FROM usage_records WHERE client_id=? AND status='FROZEN'", Long.class, client);
        long used = (committed == null ? 0L : committed);
        long frz = (frozen == null ? 0L : frozen);
        Map<String, Object> bal = new LinkedHashMap<>();
        bal.put("quota", quota);
        bal.put("used", used);
        bal.put("frozen", frz);
        bal.put("available", Math.max(0L, quota - used - frz));
        return bal;
    }

    public Map<String, Object> overview(String client, String user) {
        s.access(client, user);
        TeamService.Account me = team.account(user);
        List<Map<String, Object>> found = s.db.queryForList(
                "SELECT free_confirm_limit FROM client_billing_settings WHERE client_id=?", client);
        Map<String, Object> settings = found.isEmpty()
                ? Map.of("freeConfirmLimit", 50)
                : Map.of("freeConfirmLimit", found.get(0).get("free_confirm_limit"));

        List<Map<String, Object>> records = s.db.query(
                "SELECT id,kind,label,points,status,note,ref_id,created_by,created_at FROM usage_records WHERE client_id=? ORDER BY created_at DESC LIMIT 100",
                (rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", rs.getString(1));
                    m.put("kind", rs.getString(2));
                    m.put("label", rs.getString(3));
                    m.put("points", rs.getInt(4));
                    m.put("status", rs.getString(5));
                    m.put("note", Objects.toString(rs.getString(6), ""));
                    m.put("refId", Objects.toString(rs.getString(7), ""));
                    m.put("by", rs.getString(8));
                    m.put("at", String.valueOf(rs.getTimestamp(9)));
                    return m;
                }, client);

        List<Map<String, Object>> recharges = s.db.query(
                "SELECT id,channel_name,sales_owner,delta_points,note,created_by,created_at FROM points_channel_records WHERE client_id=? ORDER BY created_at DESC LIMIT 50",
                (rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", rs.getString(1));
                    m.put("channelName", rs.getString(2));
                    m.put("salesOwner", rs.getString(3));
                    m.put("deltaPoints", rs.getLong(4));
                    m.put("note", rs.getString(5));
                    m.put("by", rs.getString(6));
                    m.put("at", String.valueOf(rs.getTimestamp(7)));
                    return m;
                }, client);

        Long totalCalls = s.db.queryForObject("SELECT COUNT(*) FROM usage_records WHERE client_id=?", Long.class, client);
        Long activeUsed = s.db.queryForObject("SELECT COALESCE(SUM(points),0) FROM usage_records WHERE client_id=? AND status IN ('FROZEN','COMMITTED')", Long.class, client);
        Long refundedCount = s.db.queryForObject("SELECT COUNT(*) FROM usage_records WHERE client_id=? AND status='REFUNDED'", Long.class, client);
        Long refundedPoints = s.db.queryForObject("SELECT COALESCE(SUM(points),0) FROM usage_records WHERE client_id=? AND status='REFUNDED'", Long.class, client);

        Map<String, Object> totals = new LinkedHashMap<>();
        totals.put("totalCalls", totalCalls == null ? 0L : totalCalls);
        totals.put("totalPoints", activeUsed == null ? 0L : activeUsed);
        totals.put("refundedCount", refundedCount == null ? 0L : refundedCount);
        totals.put("refundedPoints", refundedPoints == null ? 0L : refundedPoints);

        List<Map<String, Object>> pricing = new ArrayList<>();
        for (Map.Entry<String, Integer> e : COST_TABLE.entrySet()) {
            pricing.add(Map.of(
                    "kind", e.getKey(),
                    "label", KIND_LABELS.getOrDefault(e.getKey(), e.getKey()),
                    "points", e.getValue(),
                    "mode", "UNIFIED_1PT"
            ));
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("settings", settings);
        out.put("balance", balanceOf(client));
        out.put("pricing", pricing);
        out.put("totals", totals);
        out.put("records", records);
        out.put("recharges", recharges);
        out.put("canManage", me != null && me.admin());
        return out;
    }

    public Map<String, Object> saveSettings(String client, String user, int freeConfirmLimit) {
        s.access(client, user);
        if (freeConfirmLimit < 0 || freeConfirmLimit > 100000) throw Store.bad("免确认额度需在 0–100000 之间");
        int updated = s.db.update("UPDATE client_billing_settings SET free_confirm_limit=?, updated_at=? WHERE client_id=?", freeConfirmLimit, Store.now(), client);
        if (updated == 0)
            s.db.update("INSERT INTO client_billing_settings VALUES(?,?,?)", client, freeConfirmLimit, Store.now());
        s.audit(client, user, "更新费用设置", "免确认额度 " + freeConfirmLimit + " 积分");
        return Map.of("freeConfirmLimit", freeConfirmLimit);
    }
}