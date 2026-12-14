package com.shangzhen.workbench;

import jakarta.servlet.http.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.*;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.*;
import org.springframework.security.core.context.*;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.*;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.*;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.security.Principal;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Configuration
public class SecurityConfig {
    @Bean PasswordEncoder passwords() { return new BCryptPasswordEncoder(); }
    @Bean UserDetailsService users(Store s) {
        return name -> s.db.query("SELECT * FROM app_users WHERE username=?",(r,n)->User.withUsername(r.getString("username")).password(r.getString("password")).roles("USER").disabled("DISABLED".equals(r.getString("status"))).build(),name)
            .stream().findFirst().orElseThrow(()->new UsernameNotFoundException("账号或密码错误"));
    }
    @Bean AuthenticationManager authenticationManager(UserDetailsService users, PasswordEncoder encoder) {
        var provider=new org.springframework.security.authentication.dao.DaoAuthenticationProvider(users);
        provider.setPasswordEncoder(encoder);
        return new ProviderManager(provider);
    }
    @Bean SecurityFilterChain security(HttpSecurity http) throws Exception {
        return http.csrf(c->c.csrfTokenRepository(new HttpSessionCsrfTokenRepository()))
            .authorizeHttpRequests(a->a.requestMatchers("/api/auth/csrf","/api/auth/login","/api/auth/register","/api/auth/me","/actuator/health","/error").permitAll().anyRequest().authenticated())
            .exceptionHandling(e->e.authenticationEntryPoint((req,res,ex)->{res.setStatus(401);res.setContentType("application/json;charset=UTF-8");res.getWriter().write("{\"message\":\"请先登录\"}");})
                .accessDeniedHandler((req,res,ex)->{res.setStatus(403);res.setContentType("application/json;charset=UTF-8");res.getWriter().write("{\"message\":\"请求校验失败，请刷新后重试\"}");}))
            .headers(h->h.contentTypeOptions(c->{}).frameOptions(f->f.deny()).referrerPolicy(r->r.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.SAME_ORIGIN)))
            .logout(l->l.logoutUrl("/api/auth/logout").invalidateHttpSession(true).clearAuthentication(true).deleteCookies("JSESSIONID","SESSION").logoutSuccessHandler((req,res,a)->res.setStatus(204)))
            .build();
    }
}

@RestController
@RequestMapping("/api/auth")
class AuthController {
    public record RegisterInput(@NotBlank @Size(max=20) String phone,@NotBlank @Size(max=200) String password,@Size(max=60) String displayName,@Size(max=64) String inviteCode) {}
    private final AuthenticationManager auth;
    private final TeamService team;
    private final RegisterService registers;
    private final int maxAttempts;
    private final long windowMs;
    private final ConcurrentHashMap<String, Deque<Long>> failedAttempts = new ConcurrentHashMap<>();

    AuthController(
            AuthenticationManager auth,
            TeamService team,
            RegisterService registers,
            @Value("${app.auth.login-max-attempts:10}") int maxAttempts,
            @Value("${app.auth.login-window-minutes:5}") int windowMinutes) {
        this.auth = auth;
        this.team = team;
        this.registers = registers;
        this.maxAttempts = Math.max(3, maxAttempts);
        this.windowMs = Math.max(1, windowMinutes) * 60_000L;
    }

    /** 账号注册：默认由管理员开通；开启公开/受邀注册时校验邀请码并物理隔离客户空间 */
    @PostMapping("/register") Map<String,Object> register(@Valid @RequestBody RegisterInput in) {
        return registers.register(in.phone(), in.password(), in.displayName(), in.inviteCode());
    }

    @GetMapping("/csrf") Map<String,String> csrf(CsrfToken token) { return Map.of("token",token.getToken(),"headerName",token.getHeaderName()); }

    @PostMapping("/login") Map<String,String> login(@Valid @RequestBody Models.Login login,HttpServletRequest req,HttpServletResponse res) {
        String key = rateKey(req, login.username());
        checkRateLimit(key);
        Authentication result;
        try {
            result = auth.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(login.username(), login.password()));
        } catch (AuthenticationException ex) {
            recordFailure(key);
            throw ex;
        }
        failedAttempts.remove(key);
        if(req.getSession(false)!=null) req.changeSessionId();
        var context=SecurityContextHolder.createEmptyContext(); context.setAuthentication(result); SecurityContextHolder.setContext(context);
        new HttpSessionSecurityContextRepository().saveContext(context,req,res);
        team.loggedIn(result.getName());
        return Map.of("username",result.getName());
    }

    /** 当前账号：账号名、显示名、角色。没登录时回 204（不是 401），登录页探测登录状态不在浏览器里留报错 */
    @GetMapping("/me") org.springframework.http.ResponseEntity<Map<String,Object>> me(Principal user) {
        if(user==null) return org.springframework.http.ResponseEntity.noContent().build();
        TeamService.Account acc = team.account(user.getName());
        if(acc != null && acc.disabled()) return org.springframework.http.ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "这个账号已停用，请联系管理员"));
        return org.springframework.http.ResponseEntity.ok(team.me(user.getName()));
    }

    private String rateKey(HttpServletRequest req, String username) {
        String ip = req.getRemoteAddr() == null ? "unknown" : req.getRemoteAddr();
        String u = username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
        return ip + "|" + u;
    }

    private void checkRateLimit(String key) {
        Deque<Long> q = failedAttempts.get(key);
        if (q == null) return;
        long cutoff = System.currentTimeMillis() - windowMs;
        synchronized (q) {
            while (!q.isEmpty() && q.peekFirst() < cutoff) q.pollFirst();
            if (q.size() >= maxAttempts) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "登录尝试过于频繁，请 5 分钟后再试");
            }
        }
    }

    private void recordFailure(String key) {
        if (failedAttempts.size() > 10_000) failedAttempts.clear();
        long now = System.currentTimeMillis();
        long cutoff = now - windowMs;
        Deque<Long> q = failedAttempts.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            while (!q.isEmpty() && q.peekFirst() < cutoff) q.pollFirst();
            q.addLast(now);
        }
    }
}
