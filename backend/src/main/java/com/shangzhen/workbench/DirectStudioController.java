package com.shangzhen.workbench;

import java.security.Principal;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static com.shangzhen.workbench.Models.*;
import static com.shangzhen.workbench.ProjectFlowService.*;

@RestController
@RequestMapping("/api/clients/{client}/direct-studio")
public class DirectStudioController {
    private final Store s;
    private final ProjectService projects;
    private final ProjectFlowService flow;
    private final VideoLibraryService videos;
    private final AiService ai;
    private final VideoApiClient video;
    private final MediaService media;
    private final boolean rough;

    public DirectStudioController(Store s,ProjectService projects,ProjectFlowService flow,VideoLibraryService videos,
            AiService ai,VideoApiClient video,MediaService media,@Value("${STUDIO_LOCAL_ROUGH:false}") boolean rough) {
        this.s=s; this.projects=projects; this.flow=flow; this.videos=videos;
        this.ai=ai; this.video=video; this.media=media; this.rough=rough;
    }

    static int number(Object n,int fallback){
        return n instanceof Number x ? x.intValue() : fallback;
    }
    static List<String> ids(Object input){
        if(!(input instanceof List<?> list)) return List.of();
        return list.stream().map(Object::toString).distinct().toList();
    }
    record Plan(Project project,List<String> images,String brief,List<Map<String,Object>> knowledge){}

    private List<Map<String,Object>> guidance(String client,Map<String,Object> body){
        var out=new ArrayList<Map<String,Object>>();
        var rules=ids(body.get("knowledgeRuleIds"));
        var memes=ids(body.get("knowledgeMemeIds"));
        for(var row:s.db.queryForList("SELECT id,name,content FROM presets WHERE client_id=? AND enabled=TRUE",client)){
            if(rules.contains(row.get("id"))){row.put("type","RULE");out.add(row);}
        }
        for(var row:s.db.queryForList("SELECT id,name,meaning AS content FROM client_hot_memes WHERE client_id=?",client)){
            if(memes.contains(row.get("id"))){row.put("type","MEME");out.add(row);}
        }
        return out;
    }

    Plan plan(String client,Map<String,Object> body){
        String anchor=str(body.get("productAnchorId"));
        if(anchor.isBlank()) throw Store.bad("请先选择商品");
        var anchors=new LinkedHashSet<String>();
        anchors.add(anchor);
        anchors.addAll(ids(body.get("productAnchorIds")));
        if(anchors.size()>20) throw Store.bad("一次最多选择 20 款商品");
        List<String> images=new ArrayList<>();
        List<String> names=new ArrayList<>();
        var assets=flow.assets(client);
        for(String id:anchors){
            var members=media.productMembers(client,id);
            var card=flow.productCard(members.get(0),assets);
            names.add(str(card.get("name")));
            var pictures=orderedImages(members);
            if(pictures.isEmpty()) throw Store.bad("请先为商品上传图片");
            var selected=new LinkedHashSet<String>();
            if(body.get("selectedCatalogItems") instanceof List<?> items){
                for(Object item:items) if(item instanceof Map<?,?> row && id.equals(row.get("anchorId")) && "SKU".equals(row.get("level"))){
                    String code=str(row.get("skuCode"));
                    var spec=(Map<?,?>)productsSpec(client,id);
                    if(spec.get("skus") instanceof List<?> skus){
                        for(Object value:skus) if(value instanceof Map<?,?> sku && code.equals(sku.get("sku"))){
                            if("缺货".equals(sku.get("stock"))) throw Store.bad("所选规格缺货");
                            String image=str(sku.get("imageId"));
                            if(!image.isBlank()){
                                if(pictures.stream().noneMatch(a->image.equals(a.id()))) throw Store.bad("请检查规格绑定图片");
                                selected.add(image);
                            }
                        }
                    }
                }
            }
            if(selected.isEmpty()) pictures.forEach(a->selected.add(a.id()));
            images.addAll(selected);
        }
        if(images.size()>30) throw Store.bad("商品图合计最多 30 张");
        int duration=number(body.get("duration"),15);
        if(duration<3||duration>45) throw Store.bad("时长超出范围");
        String mode=str(body.get("mode"));
        if(!Set.of("ONE_CLICK","FRAMEWORK","REMAKE","STORY").contains(mode)) throw Store.bad("请选择创作模式");
        String family=str(body.getOrDefault("videoFamily",VideoModels.DEFAULT));
        if(!VideoModels.valid(family)||duration>VideoModels.maxSeconds(family)) throw Store.bad("请检查视频模型和时长");
        String ratio=str(body.getOrDefault("ratio","9:16"));
        String resolution=str(body.getOrDefault("resolution","720p"));
        if(!Set.of("9:16","3:4","1:1","4:3","16:9").contains(ratio)||!Set.of("480p","720p","1080p").contains(resolution)) throw Store.bad("不支持的画面规格");
        String name=String.join("、",names);
        if(name.length()>110) name=name.substring(0,110);
        Map<String,Object> config=new LinkedHashMap<>();
        config.put("creationMode",mode.equals("STORY")?"STORY":mode.equals("REMAKE")?"VIDEO_REMAKE":"ECOMMERCE_VIDEO");
        config.put("productionMode",mode);
        config.put("flowVersion",2);
        config.put("productName",name);
        config.put("productAnchorId",anchor);
        config.put("productAssetIds",images);
        config.put("productCoverId",images.get(0));
        config.put("videoRatio",ratio);
        config.put("videoResolution",resolution);
        config.put("videoFamily",family);
        String ref=str(body.get("referenceAssetId"));
        if(mode.equals("REMAKE")){
            if(ref.isEmpty()||!"REFERENCE".equals(s.asset(client,ref).kind())) throw Store.bad("请从参考视频库选择已上传的视频");
            config.put("referenceAssetId",ref);
        }
        String brief=str(body.get("customCompiledPrompt"));
        if(brief.isBlank()) brief=str(body.get("prompt"));
        var knowledge=guidance(client,body);
        for(var rule:knowledge)brief+="\n"+rule.get("name")+"："+rule.get("content");
        if(!ref.isBlank() && mode.equals("REMAKE")){
            var report=flow.report(client,ref);
            if(report!=null) brief+="\n参考视频拆解："+report.summary();
        }
        if(brief.length()>5000) throw Store.bad("生成指令最多 5000 字");
        config.put("creativeBrief",brief);
        String facts=name+" "+str(body.get("productKnowledge"));
        var p=new Project("",client,name,s.asset(client,anchor).sku(),"电商",str(body.get("channel")),"商品展示",duration,
            facts,true,List.of(),config,"DRAFT",0,Store.now(),Store.now());
        return new Plan(p,images,brief,knowledge);
    }

    private Object productsSpec(String client,String id){
        var meta=s.asset(client,id).metadata();
        var rows=s.db.queryForList("SELECT spec_json FROM product_profiles WHERE client_id=? AND group_id=?",String.class,client,str(meta.get("productGroupId")));
        return rows.isEmpty()?Map.of():s.read(rows.get(0),new com.fasterxml.jackson.core.type.TypeReference<Map<String,Object>>(){});
    }

    @SuppressWarnings("unchecked")
    List<Shot> script(Plan plan,Map<String,Object> body){
        var p=plan.project();
        List<Shot> shots=new ArrayList<>();
        if(Boolean.TRUE.equals(body.get("reviewedPrompt")) && body.get("promptDraft") instanceof List<?> edited){
            if(edited.isEmpty()||edited.size()>20) throw Store.bad("分镜数量无效");
            int cursor=0;
            for(Object value:edited){
                if(!(value instanceof Map<?,?> row)) throw Store.bad("分镜格式无效");
                int end=number(row.get("endSec"),0);
                if(number(row.get("startSec"),-1)!=cursor || end<=cursor) throw Store.bad("请核对分镜时间轴");
                String frame=str(row.get("keyframeAssetId"));
                if(!frame.isBlank()&&!plan.images().contains(frame)){
                    var asset=s.asset(p.clientId(),frame);
                    if(!asset.mime().startsWith("image/")||!p.config().get("productAnchorId").equals(asset.metadata().get("studioAnchor")))throw Store.bad("出镜图与商品不匹配");
                    plan.images().add(frame);
                }
                shots.add(new Shot(end-cursor,str(row.get("visualPrompt")),str(row.get("spokenText")),frame,0,true));
                cursor=end;
            }
        }else shots.addAll((List<Shot>)ai.draft(p).get("shots"));
        var result=new ArrayList<Shot>();
        for(Shot shot:shots){
            if(shot.visual().isBlank()||shot.visual().length()>2000||str(shot.narration()).length()>1000) throw Store.bad("请检查镜头内容和长度");
            result.add(new Shot(shot.duration(),shot.visual(),"SILENT".equals(body.get("voiceMode"))?"":shot.narration(),
                plan.images().contains(shot.assetId())?shot.assetId():plan.images().get(result.size()%plan.images().size()),0,true));
        }
        return result;
    }

    @PostMapping("/rewrite-prompt")
    public Map<String,Object> rewrite(Principal u,@PathVariable String client,@RequestBody Map<String,Object> body){
        s.access(client,u.getName());
        if(str(body.get("productAnchorId")).isBlank()){
            String idea=str(body.get("prompt"));
            return Map.of("angleLabel","场景切入","rewrittenPrompt",idea+" 从真实使用场景切入，用近景展示商品细节，再以使用前后的体验收尾。");
        }
        var plan=plan(client,body);
        var shots=script(plan,body);
        String angle=shots.get(Math.floorMod(number(body.get("attempt"),0),shots.size())).visual();
        return Map.of("angleLabel",angle,"rewrittenPrompt",(plan.brief()+" "+angle+"。"+shots.get(shots.size()-1).visual()).trim());
    }

    @PostMapping("/preview")
    public Map<String,Object> preview(Principal u,@PathVariable String client,@RequestBody Map<String,Object> body){
        s.access(client,u.getName());
        var plan=plan(client,body);
        var shots=script(plan,body);
        var out=new LinkedHashMap<String,Object>();
        for(String k:List.of("mode","duration","ratio","voiceMode","shootStyle","bgmLabel","brandExclusiveOnly")) out.put(k,body.get(k));
        out.put("family",plan.project().config().get("videoFamily"));
        out.put("draftId",Store.id());
        out.put("estimatedShots",shots.size());
        out.put("includeKeyframes",Boolean.TRUE.equals(body.get("includeKeyframes")));
        var list=new ArrayList<Map<String,Object>>();
        int start=0;
        for(var shot:shots){
            int index=list.size()+1;
            list.add(Map.of("key","shot-"+index,"index",index,"title","镜头 "+index,"startSec",start,"endSec",start+shot.duration(),
                "cameraNote","商品展示","visualPrompt",shot.visual(),"spokenText",str(shot.narration()),"keyframeAssetId",shot.assetId(),"keyframeStyle","商品参考图"));
            start+=shot.duration();
        }
        out.put("shots",list);
        out.put("compiledPrompt",plan.brief());
        var rules=s.db.queryForList("SELECT word,kind,note FROM client_guard_words WHERE client_id=?",client);
        String text=plan.brief()+s.write(list);
        out.put("guardHits",rules.stream().filter(r->text.contains(str(r.get("word")))).toList());
        out.put("guardCheckedCount",rules.size());
        out.put("appliedKnowledge",plan.knowledge());
        return out;
    }

    @PostMapping("/generate")
    @Transactional
    public Map<String,Object> generate(Principal u,@PathVariable String client,@RequestBody Map<String,Object> body){
        s.access(client,u.getName());
        int count=number(body.get("count"),1);
        if(count<1||count>5) throw Store.bad("每次生成 1 至 5 条");
        if(!rough&&!video.enabled()) throw Store.bad("视频供应商未启用，未提交生成任务");
        var plan=plan(client,body);
        var p=plan.project();
        if(!"9:16".equals(p.config().get("videoRatio")) && (rough||!"16:9".equals(p.config().get("videoRatio"))))
            throw Store.bad("当前视频通道不支持所选比例，请更换画幅");
        if(!rough && (p.duration()<4||p.duration()>30)) throw Store.bad("当前直出通道支持 4 至 30 秒，未提交任务");
        String campaign=str(body.get("campaignId"));
        if(!campaign.isBlank()) GyCampaignController.check(s,client,campaign,u.getName());
        var shots=script(plan,body);
        var config=p.config();
        config.put("createdBy",u.getName());
        if(!rough && Boolean.TRUE.equals(body.get("reviewedPrompt"))) config.put("creativeBrief","按人工修改后的分镜执行");
        config.put("generationPrompt",str(config.get("creativeBrief"))+"\n"+String.join("\n",shots.stream().map(x->x.duration()+"秒 "+x.visual()+" "+str(x.narration())).toList()));
        var batch=Store.id();
        config.put("studioBatch",batch);
        var projectIds=new ArrayList<String>();
        for(int i=1;i<=count;i++){
            var saved=projects.create(client,u.getName(),new ProjectInput(p.name()+(count>1?" · "+i:""),p.sku(),p.category(),p.platform(),
                p.format(),p.duration(),p.facts(),true,shots,config,0));
            projectIds.add(saved.id());
            s.db.update("INSERT INTO project_profiles(project_id,client_id,folder_id,updated_at) VALUES(?,?,?,?)",saved.id(),client,null,Store.now());
            if(!campaign.isBlank()) s.db.update("INSERT INTO gy_campaign_project VALUES (?,?)",campaign,saved.id());
        }
        var jobs=projects.submit(client,u.getName(),new Submit(projectIds,rough?"LOCAL":"VIDEO_API"));
        return Map.of("batchId",batch,"jobIds",jobs.stream().map(Job::id).toList(),"relayChannel",rough?"本地粗剪":"视频服务","chargedPoints",0);
    }

    @GetMapping("/results")
    public Map<String,Object> results(Principal u,@PathVariable String client,@RequestParam List<String> ids){
        s.access(client,u.getName());
        if(ids.isEmpty()||ids.size()>5) throw Store.bad("任务数量无效");
        var jobs=ids.stream().map(id->s.job(client,id)).toList();
        for(var job:jobs) if(!job.hasOutput()&&!Set.of("QUEUED","RUNNING").contains(job.status()))
            throw Store.bad("生成未完成："+job.message());
        if(jobs.stream().anyMatch(j->!j.hasOutput())) return Map.of("pending",true);
        var project=s.project(client,jobs.get(0).projectId());
        return Map.of("pending",false,"project",flow.items(client,List.of(project)).get(0),"videos",videos.library(client,ids).get("videos"));
    }

    @PostMapping("/qc-tag")
    @Transactional
    public Map<String,Object> qc(Principal u,@PathVariable String client,@RequestBody Map<String,Object> body){
        s.access(client,u.getName());
        var ids=ids(body.get("videoIds"));
        String status=str(body.get("status"));
        if(ids.isEmpty()||ids.size()>100||!Set.of("USABLE","DISCARDED","NEEDS_FIX","PENDING").contains(status)) throw Store.bad("请检查所选成片及状态");
        for(String id:ids){
            int rev=s.db.queryForList("SELECT revision FROM job_verdicts WHERE job_id=? AND client_id=?",Integer.class,id,client).stream().findFirst().orElse(0);
            String reason=str(body.get("reason"));
            flow.verdict(client,u.getName(),id,"NEEDS_FIX".equals(status)?"BAD":null,reason.isBlank()?"待修改":reason,
                Set.of("USABLE","DISCARDED").contains(status)?status:null,rev);
        }
        return Map.of("ok",true,"updatedCount",ids.size(),"videos",videos.library(client,ids).get("videos"));
    }
}
