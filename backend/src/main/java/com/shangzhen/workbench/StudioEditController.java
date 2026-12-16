package com.shangzhen.workbench;

import java.nio.file.*;
import java.security.Principal;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.*;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import static com.shangzhen.workbench.ProjectFlowService.*;

@RestController
@RequestMapping("/api/clients/{client}/direct-studio")
public class StudioEditController {
    private final Store s;
    private final MediaService media;
    private final VideoLibraryService library;
    private final String url,key;
    public StudioEditController(Store s,MediaService media,VideoLibraryService library,
            @Value("${STUDIO_EDIT_URL:}") String url,@Value("${STUDIO_EDIT_KEY:}") String key){
        this.s=s;this.media=media;this.library=library;this.url=url;this.key=key;
    }

    // Only a server-configured editor receives media. The browser cannot choose the destination.
    byte[] edit(String operation,Path file,Map<String,Object> params){
        if(url.isBlank()) throw Store.bad("未配置局部重绘服务，原作品保持不变");
        if(!Files.isRegularFile(file)) throw Store.bad("原素材不可用");
        if(s.write(params).length()>12000) throw Store.bad("编辑指令过长");
        var form=new LinkedMultiValueMap<String,Object>();
        form.add("source",new FileSystemResource(file));form.add("instructions",s.write(params));
        var factory=new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(10000);factory.setReadTimeout(300000);
        try {
            return RestClient.builder().requestFactory(factory).build().post().uri(url+"/"+operation)
                .headers(h->{if(!key.isBlank())h.setBearerAuth(key);})
                .contentType(MediaType.MULTIPART_FORM_DATA).body(form).exchange((req,res)->{
                    if(!res.getStatusCode().is2xxSuccessful()) throw new java.io.IOException();
                    int limit=operation.equals("redraw-keyframe")?16000000:100000000;
                    var data=res.getBody().readNBytes(limit+1);
                    if(data.length>limit||data.length<32)throw new java.io.IOException();
                    return data;
                });
        }catch(Exception ex){throw Store.bad("重绘请求未完成，请核对服务记录，原作品未改动");}
    }

    @PostMapping("/redraw-keyframe")
    @Transactional(rollbackFor=Exception.class)
    public Map<String,Object> keyframe(Principal u,@PathVariable String client,@RequestBody Map<String,Object> body) throws Exception {
        s.access(client,u.getName());
        String anchor=str(body.get("productAnchorId"));
        var images=orderedImages(media.productMembers(client,anchor));
        if(images.isEmpty())throw Store.bad("请先上传商品图");
        byte[] data=edit("redraw-keyframe",media.assetPath(client,images.get(0).id()),body);
        if(data[0]!=(byte)137||data[1]!=80||data[2]!=78||data[3]!=71)throw Store.bad("重绘服务未返回 PNG 图片");
        String id=Store.id();
        s.db.update("INSERT INTO assets VALUES(?,?,?,?,?,?,?,?,?,?,?)",id,client,"分镜参考图.png","OTHER","","分镜参考图","image/png",data.length,id+".png",
            s.write(Map.of("studioAnchor",anchor)),Store.now());
        Files.write(media.resolve(id+".png"),data,StandardOpenOption.CREATE_NEW);
        return Map.of("keyframeAssetId",id,"keyframeStyle","重绘参考图","visualPrompt",str(body.get("visualPrompt")),
            "redrawCount",DirectStudioController.number(body.get("redrawCount"),0)+1);
    }

    @PostMapping("/regenerate-segment")
    @Transactional(rollbackFor=Exception.class)
    public Map<String,Object> segment(Principal u,@PathVariable String client,@RequestBody Map<String,Object> body) throws Exception {
        s.access(client,u.getName());
        String old=str(body.get("videoId"));
        var job=s.job(client,old);
        if(!job.hasOutput()||str(body.get("segmentKey")).isBlank()) throw Store.bad("请选择已生成的成片片段");
        String snapshot=s.db.queryForObject("SELECT snapshot FROM jobs WHERE id=?",String.class,old);
        var input=new LinkedHashMap<>(body);
        input.put("shots",s.snapshot(snapshot).shots());
        byte[] data=edit("regenerate-segment",media.resolve(old+".mp4"),input);
        if(data[4]!=102||data[5]!=116||data[6]!=121||data[7]!=112)throw Store.bad("重绘服务未返回 MP4");
        String id=Store.id();
        s.db.queryForObject("SELECT id FROM projects WHERE id=? FOR UPDATE",String.class,job.projectId());
        int rev=s.db.queryForObject("SELECT MAX(revision)+1 FROM jobs WHERE project_id=?",Integer.class,job.projectId());
        s.db.update("INSERT INTO jobs(id,client_id,project_id,name,provider,status,progress,snapshot,message,output_name,revision,created_at,updated_at,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            id,client,job.projectId(),job.name(),job.provider(),"REVIEW",100,snapshot,"局部重绘："+old,id+".mp4",rev,Store.now(),Store.now(),u.getName());
        Files.write(media.resolve(id+".mp4"),data,StandardOpenOption.CREATE_NEW);
        if(Files.isRegularFile(media.resolve(old+".srt")))Files.copy(media.resolve(old+".srt"),media.resolve(id+".srt"));
        return Map.of("ok",true,"revision",rev,"segmentKey",body.get("segmentKey"),"video",library.detail(client,id));
    }
}
