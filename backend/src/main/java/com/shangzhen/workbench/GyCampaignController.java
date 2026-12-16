package com.shangzhen.workbench;

import java.security.Principal;
import java.util.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/clients/{client}/gy-campaigns")
@Transactional
public class GyCampaignController {
    private final Store s;
    private final ProjectFlowService flow;
    private final VideoLibraryService videos;

    public GyCampaignController(Store s, ProjectFlowService flow, VideoLibraryService videos) {
        this.s = s;
        this.flow = flow;
        this.videos = videos;
    }

    public record Input(@NotBlank @Size(max=150) String name, @NotNull @Size(max=150) String period,
        @NotNull @Size(max=8000) String description, @NotNull @Pattern(regexp="ACTIVE|PLANNING|COMPLETED") String status,
        @Size(max=200) List<@NotBlank String> productAnchorIds) {}
    public record Products(@NotNull @Size(max=200) List<@NotBlank String> productAnchorIds) {}

    static void check(Store s, String client, String id) {
        if (s.db.queryForObject("SELECT COUNT(*) FROM gy_campaign WHERE client_id=? AND id=?",Integer.class,client,id)==0)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,"活动不存在");
    }

    @PostMapping
    public Map<String,String> create(Principal u, @PathVariable String client, @Valid @RequestBody Input body) {
        s.access(client,u.getName());
        String id = Store.id();
        var now = Store.now();
        s.db.update("INSERT INTO gy_campaign VALUES (?,?,?,?,?,?,?,?,?)",id,client,body.name(),body.period(),
            body.description(),body.status(),u.getName(),now,now);
        if (body.productAnchorIds()!=null) products(u,client,id,new Products(body.productAnchorIds()));
        return Map.of("id",id,"name",body.name());
    }

    @PutMapping("/{id}/products")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void products(Principal u, @PathVariable String client, @PathVariable String id, @Valid @RequestBody Products body) {
        s.access(client,u.getName());
        check(s,client,id);
        var assets = flow.assets(client);
        s.db.update("UPDATE gy_campaign SET updated_at=? WHERE id=?",Store.now(),id);
        s.db.update("DELETE FROM gy_campaign_asset WHERE campaign_id=?",id);
        for (String anchor : new LinkedHashSet<>(body.productAnchorIds())) {
            if (!assets.containsKey(anchor) || !"PRODUCT".equals(assets.get(anchor).kind())) throw Store.bad("商品不存在");
            s.db.update("INSERT INTO gy_campaign_asset VALUES (?,?)",id,anchor);
        }
    }

    @PutMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void update(Principal u, @PathVariable String client, @PathVariable String id, @Valid @RequestBody Input body) {
        s.access(client,u.getName());
        check(s,client,id);
        s.db.update("UPDATE gy_campaign SET name=?,period=?,description=?,status=?,updated_at=? WHERE id=?",
            body.name(),body.period(),body.description(),body.status(),Store.now(),id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(Principal u, @PathVariable String client, @PathVariable String id) {
        s.access(client,u.getName());
        check(s,client,id);
        s.db.update("DELETE FROM gy_campaign WHERE id=? AND client_id=?",id,client);
    }

    @GetMapping
    public Map<String,Object> list(Principal u, @PathVariable String client) {
        s.access(client,u.getName());
        return Map.of("campaigns",load(client,null),"subTeams",List.of(),"mySubTeamIds",List.of(),"canManageTeams",false);
    }

    @GetMapping("/{id}")
    public Map<String,Object> detail(Principal u, @PathVariable String client, @PathVariable String id) {
        s.access(client,u.getName());
        return load(client,id).stream().findFirst().orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @SuppressWarnings("unchecked")
    private List<Map<String,Object>> load(String client,String filter) {
        var rows = s.db.queryForList("SELECT * FROM gy_campaign WHERE client_id=? ORDER BY updated_at DESC",client);
        if (filter!=null) rows.removeIf(r->!filter.equals(r.get("id")));
        if (rows.isEmpty()) return List.of();
        var assets = flow.assets(client);
        var projects = (List<Map<String,Object>>)flow.library(client).get("projects");
        var clips = (List<Map<String,Object>>)videos.library(client).get("videos");
        List<Map<String,Object>> result = new ArrayList<>();
        for (var row : rows) {
            String id = (String)row.get("id");
            var ids = new HashSet<>(s.db.queryForList("SELECT project_id FROM gy_campaign_project WHERE campaign_id=?",String.class,id));
            var tasks = projects.stream().filter(p->ids.contains(p.get("id"))).toList();
            var items = clips.stream().filter(v->ids.contains(v.get("projectId"))).toList();
            var products = s.db.queryForList("SELECT asset_id FROM gy_campaign_asset WHERE campaign_id=?",String.class,id)
                .stream().map(a->flow.productCard(assets.get(a),assets)).filter(Objects::nonNull).toList();
            Map<String,Object> out = new LinkedHashMap<>();
            for (String key : List.of("id","name","period","description","status")) out.put(key,row.get(key));
            out.put("clientId",client);
            out.put("createdAt",row.get("created_at"));
            out.put("updatedAt",row.get("updated_at"));
            out.put("createdBy",row.get("creator"));
            out.put("createdByName",row.get("creator"));
            out.put("canEdit",true);
            out.put("isOwnTeam",true);
            out.put("subTeamName","当前工作空间");
            out.put("products",products);
            out.put("skuCount",products.size());
            out.put("tasks",tasks);
            out.put("taskCount",tasks.size());
            out.put("videos",items);
            out.put("videoCount",items.size());
            out.put("publishedCount",0);
            result.add(out);
        }
        return result;
    }
}
