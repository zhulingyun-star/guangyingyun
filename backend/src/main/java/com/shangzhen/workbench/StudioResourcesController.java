package com.shangzhen.workbench;

import java.security.Principal;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static com.shangzhen.workbench.ProjectFlowService.str;

@RestController
@RequestMapping("/api/clients/{client}")
@Transactional
public class StudioResourcesController {
    private final Store s;
    private final TeamService team;
    private final VideoLibraryService videos;
    public StudioResourcesController(Store s, TeamService team, VideoLibraryService videos){
        this.s=s; this.team=team; this.videos=videos;
    }

    @PostMapping({"/jobs/{id}/publish-asset","/gy-campaigns/{campaign}/videos/{id}/publish-asset"})
    public Map<String,Object> publish(Principal u,@PathVariable String client,@PathVariable String id,
            @PathVariable(required=false) String campaign,@RequestBody Map<String,Object> body){
        s.access(client,u.getName());
        var job=s.job(client,id);
        if(!job.hasOutput()) throw Store.bad("尚无可入库的成片");
        if(campaign!=null && s.db.queryForObject("SELECT COUNT(*) FROM gy_campaign_project WHERE campaign_id=? AND project_id=?",Integer.class,campaign,job.projectId())!=1)
            throw Store.bad("成片与活动不匹配");
        if(!(body.get("published") instanceof Boolean value)) throw Store.bad("请选择入库状态");
        s.db.update("DELETE FROM studio_publications WHERE client_id=? AND job_id=?",client,id);
        if(value)s.db.update("INSERT INTO studio_publications VALUES(?,?,?,?)",id,client,u.getName(),Store.now());
        s.audit(client,u.getName(),value?"成片入库":"成片移出公共库",id);
        return Map.of("ok",true,"published",value);
    }

    @PostMapping({"/direct-studio/export-jianying","/direct-studio/export-live"})
    public Map<String,Object> export(Principal u,@PathVariable String client,@RequestBody Map<String,Object> body,
            jakarta.servlet.http.HttpServletRequest req){
        s.access(client,u.getName());
        var ids=DirectStudioController.ids(body.get("videoIds"));
        if(ids.isEmpty()||ids.size()>100) throw Store.bad("请选择 1 到 100 条成片");
        boolean live=req.getRequestURI().endsWith("export-live");
        var files=new ArrayList<Map<String,Object>>();
        for(String id:ids){
            var job=s.job(client,id);
            if(!job.hasOutput()) throw Store.bad("成片尚未生成");
            var snap=s.snapshot(s.db.queryForObject("SELECT snapshot FROM jobs WHERE id=? AND client_id=?",String.class,id,client));
            if(live && snap.duration()!=3) continue;
            files.add(Map.of("id",id,"name",job.name(),"duration",snap.duration()*1000000L,
                "path","/api/clients/"+client+"/jobs/"+id+"/file?type=mp4","shots",snap.shots()));
        }
        if(files.isEmpty()) throw Store.bad("请选择 3 秒成片");
        return Map.of("ok",true,"filename",live?"live-manifest.json":"studio-timeline.json","exportedCount",files.size(),
            "skippedCount",ids.size()-files.size(),"videos",videos.library(client,ids).get("videos"),
            live?"liveBundle":"draftJson",Map.of("format","guangyingyun-media-list","materials",files));
    }

    void check(String client,String id){
        if(s.db.queryForObject("SELECT COUNT(*) FROM studio_groups WHERE client_id=? AND id=?",Integer.class,client,id)==0)throw Store.bad("该分团队不在当前空间");
    }

    @GetMapping("/sub-teams")
    public Map<String,Object> groups(Principal u,@PathVariable String client){
        s.access(client,u.getName());
        var admin=team.requireMember(u.getName()).admin();
        var result=new ArrayList<Map<String,Object>>();
        var mine=new ArrayList<String>();
        var visible=new HashSet<String>();
        var links=s.db.query("SELECT a,b FROM studio_links JOIN studio_groups ON a=id WHERE client_id=?",(r,n)->List.of(r.getString(1),r.getString(2)),client);
        for(var row:s.db.queryForList("SELECT * FROM studio_groups WHERE client_id=? ORDER BY created_at",client)){
            String id=str(row.get("id"));
            var members=s.db.query("SELECT m.username,u.display_name,u.role FROM studio_members m JOIN app_users u ON u.username=m.username WHERE group_id=?",
                (r,n)->Map.of("username",r.getString(1),"displayName",str(r.getString(2)),"role",r.getString(3),"roleLabel",r.getString(3)),id);
            var names=members.stream().map(m->m.get("username")).toList();
            var shared=links.stream().filter(pair->pair.contains(id)).map(pair->pair.get(0).equals(id)?pair.get(1):pair.get(0)).toList();
            if(names.contains(u.getName())){mine.add(id);visible.add(id);visible.addAll(shared);}
            var item=new LinkedHashMap<String,Object>();
            item.put("id",id);item.put("name",row.get("name"));item.put("description",row.get("description"));
            item.put("clientId",client);item.put("members",members);item.put("memberUsernames",names);
            item.put("leadUsername",row.get("lead_name"));item.put("leadName",row.get("lead_name"));
            item.put("createdAt",row.get("created_at"));item.put("updatedAt",row.get("updated_at"));
            item.put("campaignCount",s.db.queryForObject("SELECT COUNT(*) FROM gy_campaign WHERE group_id=?",Integer.class,id));
            String from=" FROM gy_campaign c JOIN gy_campaign_project l ON l.campaign_id=c.id ";
            item.put("taskCount",s.db.queryForObject("SELECT COUNT(*)"+from+" WHERE c.group_id=?",Integer.class,id));
            item.put("videoCount",s.db.queryForObject("SELECT COUNT(*)"+from+" JOIN jobs j ON j.project_id=l.project_id WHERE c.group_id=? AND j.output_name IS NOT NULL",Integer.class,id));
            item.put("publishedCount",s.db.queryForObject("SELECT COUNT(*)"+from+" JOIN jobs j ON j.project_id=l.project_id JOIN studio_publications p ON p.job_id=j.id WHERE c.group_id=?",Integer.class,id));
            item.put("sharedWithTeamIds",shared);result.add(item);
        }
        for(var item:result){
            item.put("visible",admin || visible.contains(item.get("id")));
            item.put("isMember",mine.contains(item.get("id")));
        }
        return Map.of("canManage",admin,"mySubTeamIds",mine,"visibleSubTeamIds",admin?"ALL":visible,"visibilityPairs",links,"subTeams",result);
    }

    @PostMapping("/sub-teams")
    public Map<String,String> add(Principal u,@PathVariable String client,@RequestBody Map<String,Object> body){
        return save(u,client,null,body);
    }
    @PutMapping("/sub-teams/{id}")
    public Map<String,String> save(Principal u,@PathVariable String client,@PathVariable String id,@RequestBody Map<String,Object> body){
        s.access(client,u.getName());team.requireAdmin(u.getName());
        String name=str(body.get("name")).trim(),desc=str(body.get("description")),lead=str(body.get("leadUsername"));
        var names=new HashSet<>(DirectStudioController.ids(body.get("memberUsernames")));
        if(!lead.isBlank()) names.add(lead);
        if(name.isBlank()||name.length()>100||desc.length()>2000||names.size()>200) throw Store.bad("请检查分团队名称、描述和成员");
        for(String user:names){s.access(client,user);team.requireMember(user);}
        if(id==null){
            id=Store.id();
            s.db.update("INSERT INTO studio_groups VALUES(?,?,?,?,?,?,?)",id,client,name,desc,lead,Store.now(),Store.now());
        }else{
            check(client,id);
            s.db.update("UPDATE studio_groups SET name=?,description=?,lead_name=?,updated_at=? WHERE id=?",name,desc,lead,Store.now(),id);
            s.db.update("DELETE FROM studio_members WHERE group_id=?",id);
        }
        for(String user:names)s.db.update("INSERT INTO studio_members VALUES(?,?)",id,user);
        return Map.of("id",id,"name",name);
    }
    @PutMapping("/sub-teams/visibility")
    public Map<String,Boolean> link(Principal u,@PathVariable String client,@RequestBody Map<String,Object> body){
        s.access(client,u.getName());team.requireAdmin(u.getName());
        String a=str(body.get("teamAId")),b=str(body.get("teamBId"));
        check(client,a);check(client,b);
        if(a.equals(b)) throw Store.bad("请选择两个不同的分团队");
        if(a.compareTo(b)>0){String tmp=a;a=b;b=tmp;}
        s.db.update("DELETE FROM studio_links WHERE a=? AND b=?",a,b);
        if(Boolean.TRUE.equals(body.get("visible")))s.db.update("INSERT INTO studio_links VALUES(?,?)",a,b);
        return Map.of("ok",true);
    }
    @DeleteMapping("/sub-teams/{id}")
    public Map<String,Boolean> delete(Principal u,@PathVariable String client,@PathVariable String id){
        s.access(client,u.getName());team.requireAdmin(u.getName());check(client,id);
        s.db.update("DELETE FROM studio_groups WHERE id=?",id);
        return Map.of("ok",true);
    }
}
