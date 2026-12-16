package com.shangzhen.workbench;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.core.io.Resource;
import org.springframework.http.ResponseEntity;
import java.security.Principal;

@RestController
@RequestMapping("/api/clients/{client}/assets/{asset}")
public class ReferenceStoryboardController {
    private final Store store; private final ReferenceStoryboardService service; private final MediaService media; private final BillingService billing;
    public ReferenceStoryboardController(Store store,ReferenceStoryboardService service,MediaService media,BillingService billing){this.store=store;this.service=service;this.media=media;this.billing=billing;}
    public record Start(@Min(0) int revision,boolean confirmed,String shotId,boolean slow) {}
    public record Edit(@Min(0) int revision,@NotNull ReferenceStoryboardService.Report report) {}
    @GetMapping("/storyboard") Object get(Principal user,@PathVariable String client,@PathVariable String asset){store.access(client,user.getName());return service.get(client,asset);}
    @PostMapping("/storyboard") Object start(Principal user,@PathVariable String client,@PathVariable String asset,@Valid @RequestBody Start input){
        store.access(client,user.getName());
        String refId=billing.charge(client,user.getName(),"STORYBOARD","参考视频 AI 拆镜解析",BillingService.UNIFIED_UNIT_POINTS,Store.id());
        try { return service.start(client,asset,input); }
        catch(RuntimeException e) { billing.refund(refId,"参考视频拆镜启动失败自动退分"); throw e; }
    }
    @PutMapping("/storyboard") Object edit(Principal user,@PathVariable String client,@PathVariable String asset,@Valid @RequestBody Edit input){store.access(client,user.getName());return service.edit(client,asset,input.revision(),input.report());}
    @DeleteMapping("/reference") @ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    void delete(Principal user,@PathVariable String client,@PathVariable String asset){store.access(client,user.getName());service.deleteReference(client,asset,user.getName());}
    @GetMapping("/storyboard/thumbnail") ResponseEntity<Resource> thumbnail(Principal user,@PathVariable String client,@PathVariable String asset,@RequestParam double at) throws Exception {
        store.access(client,user.getName());return media.file(service.thumbnail(client,asset,at),"image/jpeg","thumbnail.jpg",false);
    }
}
