package com.shangzhen.workbench;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 账号注册准入：默认关闭公开自助注册（B2B 机构模式由管理员开通，或开启开关+邀请码准入）。
 * 启用注册时，手机号即账号，事务内建号 + 完全空白的专属客户空间，与演示账号及其他租户在数据库层物理隔离。
 */
@Service
public class RegisterService {
    private static final Pattern PHONE = Pattern.compile("1[3-9]\\d{9}");
    private final Store s;
    private final PasswordEncoder encoder;
    private final boolean allowPublicRegister;
    private final String inviteCode;

    public RegisterService(Store s, PasswordEncoder encoder) {
        this(s, encoder, false, "");
    }

    @Autowired
    public RegisterService(
            Store s,
            PasswordEncoder encoder,
            @Value("${app.auth.allow-public-register:false}") boolean allowPublicRegister,
            @Value("${app.auth.invite-code:}") String inviteCode) {
        this.s = s;
        this.encoder = encoder;
        this.allowPublicRegister = allowPublicRegister;
        this.inviteCode = inviteCode == null ? "" : inviteCode.trim();
    }

    @Transactional
    public Map<String, Object> register(String phone, String password, String displayName) {
        return register(phone, password, displayName, null);
    }

    @Transactional
    public Map<String, Object> register(String phone, String password, String displayName, String suppliedInviteCode) {
        if (!allowPublicRegister) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "当前未开放公开注册，请联系管理员在「团队管理」中开通账号");
        }
        if (!inviteCode.isBlank()) {
            String supplied = suppliedInviteCode == null ? "" : suppliedInviteCode.trim();
            if (!MessageDigest.isEqual(inviteCode.getBytes(StandardCharsets.UTF_8), supplied.getBytes(StandardCharsets.UTF_8))) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "邀请码无效，请联系管理员获取");
            }
        }
        String username = phone == null ? "" : phone.trim();
        if (!PHONE.matcher(username).matches()) throw Store.bad("请输入正确的 11 位手机号");
        if (password == null || password.length() < 12 || password.length() > 72) throw Store.bad("密码需要 12–72 位");
        String name = displayName == null ? "" : displayName.trim();
        if (name.length() > 60) name = name.substring(0, 60);
        Integer dup = s.db.queryForObject("SELECT COUNT(*) FROM app_users WHERE LOWER(username)=LOWER(?)", Integer.class, username);
        if (dup != null && dup > 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "这个手机号已经注册过，直接登录即可");
        s.db.update("INSERT INTO app_users(username,password,display_name,role,status,team_owner,created_at) VALUES(?,?,?,?,?,?,?)",
                username, encoder.encode(password), name, "ADMIN", "ACTIVE", username, Store.now());
        String clientId = Store.id();
        s.db.update("INSERT INTO clients VALUES(?,?,?,?,?)", clientId, username, name.isBlank() ? "我的工作空间" : name, "服饰鞋包", Store.now());
        s.db.update("INSERT INTO presets VALUES(?,?,?,?,?,?,?)", Store.id(), clientId, "商品事实优先", "RULE",
                "未提供的价格、材质、性能和功效必须标注待确认，不得编造。", true, Store.now());
        s.audit(clientId, username, "创建工作空间", "受邀注册，初始化独立客户空间");
        return Map.of("username", username);
    }
}
