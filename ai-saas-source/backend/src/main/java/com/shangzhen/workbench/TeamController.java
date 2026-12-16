package com.shangzhen.workbench;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import java.security.Principal;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 团队管理接口。看成员和工作负荷：团队里没停用的账号都能看；开通、改角色、改负责客户、停用、重设密码：只有管理员。 */
@RestController
@RequestMapping("/api/team")
public class TeamController {
    private final TeamService team;
    TeamController(TeamService team){this.team=team;}
    public record CreateInput(@NotBlank @Size(max=60) String username,@NotBlank @Size(max=60) String displayName,@NotBlank String role,
        @NotNull @Size(max=200) List<String> clientIds,@NotBlank @Size(max=200) String password) {}
    public record UpdateInput(@NotBlank @Size(max=60) String displayName,@NotBlank String role,@NotNull @Size(max=200) List<String> clientIds,@Min(0) int revision) {}
    public record StatusInput(boolean enabled,@Min(0) int revision) {}
    public record PasswordInput(@NotBlank @Size(max=200) String password,@Min(0) int revision) {}
    public record OwnPasswordInput(@NotBlank @Size(max=200) String current,@NotBlank @Size(max=200) String next) {}

    @GetMapping("/members") Map<String,Object> members(Principal u){return team.members(u.getName());}
    @PostMapping("/members") Map<String,Object> create(Principal u,@Valid @RequestBody CreateInput in){return team.create(u.getName(),in);}
    @PutMapping("/members/{username}") Map<String,Object> update(Principal u,@PathVariable String username,@Valid @RequestBody UpdateInput in){return team.update(u.getName(),username,in);}
    @PutMapping("/members/{username}/status") Map<String,Object> status(Principal u,@PathVariable String username,@Valid @RequestBody StatusInput in){return team.setEnabled(u.getName(),username,in.enabled(),in.revision());}
    @PutMapping("/members/{username}/password") Map<String,Object> password(Principal u,@PathVariable String username,@Valid @RequestBody PasswordInput in){return team.resetPassword(u.getName(),username,in.password(),in.revision());}
    @PutMapping("/me/password") Map<String,String> own(Principal u,@Valid @RequestBody OwnPasswordInput in){team.changeOwnPassword(u.getName(),in.current(),in.next());return Map.of("status","ok");}
    @GetMapping("/events") List<Map<String,Object>> events(Principal u){return team.events(u.getName());}
    @GetMapping("/workload") Map<String,Object> workload(Principal u){return team.workload(u.getName());}
}

/**
 * 租户隔离 + RBAC 统一拦截器（覆盖 /api/clients/{clientId}/** 的全部读写请求）：
 * 1. 停用账号拦截覆盖 GET/POST/PUT/DELETE 全方法，防止会话存续期间继续读取数据；
 * 2. 所有客户空间路由统一调用 Store.access(clientId, username) 做多租户强隔离兜底；
 * 3. 按角色限制写操作与敏感只读（如客户 API 密钥列表仅管理员/项目负责人可查看和管理，免确认额度设置仅管理员/项目负责人可改）。
 */
@Component
class RoleGuard implements HandlerInterceptor {
    private static final Pattern CLIENT_PATH=Pattern.compile("^/api/clients/([^/]+)(?:/(.*))?$");
    private static final Pattern REVIEW=Pattern.compile("^jobs/[^/]+/(verdict|reviews)$");
    private static final Pattern PERFORMANCE=Pattern.compile("^(jobs/[^/]+/performance(/.*)?|performance-imports(/.*)?|metrics/import)$");
    private static final Pattern ANALYTICS=Pattern.compile("^analytics(/.*)?$");
    private static final Pattern KNOWLEDGE_WRITE=Pattern.compile("^(presets|guard-words|memes|knowledge/documents|knowledge/api-keys)(/.*)?$");
    private static final Pattern BILLING_SETTINGS=Pattern.compile("^billing/settings$");
    private static final Pattern BILLING_RECHARGE=Pattern.compile("^billing/recharge$");
    private static final Pattern SENSITIVE_READ=Pattern.compile("^knowledge/api-keys(/.*)?$");
    private final TeamService team;
    private final Store store;
    RoleGuard(TeamService team, Store store){this.team=team;this.store=store;}
    @Override public boolean preHandle(HttpServletRequest req,HttpServletResponse res,Object handler){
        Principal p=req.getUserPrincipal();
        if(p==null) return true;
        TeamService.Account a=team.account(p.getName());
        if(a!=null&&a.disabled()) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"这个账号已停用，请联系管理员");
        String path=req.getRequestURI().substring(req.getContextPath().length());
        Matcher m=CLIENT_PATH.matcher(path);
        String rest="";
        if(m.matches()){
            String clientId=m.group(1);
            rest=m.group(2)==null?"":m.group(2);
            store.access(clientId,p.getName());
        }
        String method=req.getMethod();
        if(method.equals("GET")||method.equals("HEAD")||method.equals("OPTIONS")){
            if(a!=null&&SENSITIVE_READ.matcher(rest).matches()&&!Set.of("ADMIN","LEAD").contains(a.role())){
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,"客户 API 密钥仅管理员和项目负责人可查看");
            }
            return true;
        }
        if(a==null) return true;
        String why=denied(a.role(),rest);
        if(why!=null) throw new ResponseStatusException(HttpStatus.FORBIDDEN,why);
        return true;
    }
    static String denied(String role,String rest){
        if(BILLING_RECHARGE.matcher(rest).matches()&&!"ADMIN".equals(Objects.toString(role,"")))
            return "渠道积分充值与额度调配仅管理员可操作";
        return switch(Objects.toString(role,"")){
            case "VIEWER"->"只读账号只能查看，不能修改";
            case "MAKER"->REVIEW.matcher(rest).matches()?"内容制作不能审片，请让投手或项目负责人来审"
                :PERFORMANCE.matcher(rest).matches()?"内容制作只能查看投放数据，不能填写或导入"
                :ANALYTICS.matcher(rest).matches()?"内容制作只能看投流看板，不能导入、管理千川账户或处理投放建议"
                :BILLING_SETTINGS.matcher(rest).matches()?"费用额度设置仅管理员和项目负责人可修改"
                :KNOWLEDGE_WRITE.matcher(rest).matches()?"客户知识与密钥只有管理员和项目负责人能改":null;
            case "BUYER"->BILLING_SETTINGS.matcher(rest).matches()?"费用额度设置仅管理员和项目负责人可修改"
                :KNOWLEDGE_WRITE.matcher(rest).matches()?"客户知识与密钥只有管理员和项目负责人能改":null;
            default->null;
        };
    }
}

@Configuration
class RoleGuardConfig implements WebMvcConfigurer {
    private final RoleGuard guard;
    RoleGuardConfig(RoleGuard guard){this.guard=guard;}
    @Override public void addInterceptors(InterceptorRegistry registry){registry.addInterceptor(guard).addPathPatterns("/api/clients/*/**");}
}
