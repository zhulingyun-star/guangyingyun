package com.shangzhen.workbench;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static com.shangzhen.workbench.Models.*;

@RestController
@RequestMapping("/api/clients/{client}")
@Transactional
public class CatalogImportController {
    private final Store s;
    private final ProductLibraryService products;

    private final TeamService team;
    private final AiService ai;
    private final jakarta.validation.Validator validator;
    public CatalogImportController(Store s, ProductLibraryService products, TeamService team, AiService ai,jakarta.validation.Validator validator) {
        this.team=team;this.ai=ai;this.validator=validator;
        this.s = s;
        this.products = products;
    }

    // Metadata-only assets have no playable media. Never fabricate an image or sound file.
    private Asset save(String client, String user, AssetInput body) {
        String metadata = s.write(body.metadata());
        if (metadata.length() > 20000) throw Store.bad("素材说明过长");
        String id = Store.id();
        s.db.update("INSERT INTO assets VALUES(?,?,?,?,?,?,?,?,?,?,?)",id,client,body.name(),body.kind(),
            Objects.toString(body.sku(),""),Objects.toString(body.tags(),""),"application/json",0,
            id+".json",metadata,Store.now());
        s.audit(client,user,"新增档案",body.name());
        return s.asset(client,id);
    }

    @PostMapping(value="/assets", consumes="application/json")
    public Asset profile(Principal user, @PathVariable String client, @Valid @RequestBody AssetInput body) {
        s.access(client,user.getName());
        if (!Set.of("IP","MODEL","VOICE").contains(body.kind())) throw Store.bad("此类型需要上传文件");
        return save(client,user.getName(),body);
    }

    public record Row(@NotBlank @Size(max=100) String productName, @NotBlank @Size(max=100) String spuCode,
        @Size(max=60) String spec, @NotBlank @Size(max=60) String sku, @Size(max=60) String price,
        @Size(max=60) String promoPrice, @Size(max=200) String sellingPoint) {}
    public record Batch(@NotNull @Pattern(regexp="csv") String source,
        @NotEmpty @Size(max=300) List<@NotNull @Valid Row> rows) {}

    public record Feishu(@NotBlank @Pattern(regexp="[A-Za-z0-9_-]{1,120}") String appToken,
        @NotBlank @Pattern(regexp="[A-Za-z0-9_-]{1,120}") String tableId,
        boolean autoSync,@NotNull @Size(max=12) Map<String,@NotBlank @Size(max=100) String> mapping) {}

    @GetMapping("/integrations/feishu")
    public Map<String,Object> config(Principal user,@PathVariable String client){
        s.access(client,user.getName());
        var values=s.db.queryForList("SELECT settings FROM studio_feishu WHERE client_id=?",String.class,client);
        if(!values.isEmpty())return s.read(values.get(0),new com.fasterxml.jackson.core.type.TypeReference<Map<String,Object>>(){});
        return Map.of("appToken","","tableId","","autoSync",false,"syncedCount",0,"mapping",Map.of(
            "nameCol","商品名称","spuCol","SPU款号","skuCol","SKU编码","colorSizeCol","颜色尺码","priceCol","大促到手价","pointsCol","短视频核心卖点"));
    }
    @PutMapping("/integrations/feishu")
    public Map<String,Object> configure(Principal user,@PathVariable String client,@Valid @RequestBody Feishu body){
        s.access(client,user.getName());team.requireAdmin(user.getName());
        if(!body.mapping().keySet().containsAll(Set.of("nameCol","spuCol","skuCol","colorSizeCol","priceCol","pointsCol")))
            throw Store.bad("请补全字段映射");
        s.db.update("DELETE FROM studio_feishu WHERE client_id=?",client);
        s.db.update("INSERT INTO studio_feishu VALUES(?,?)",client,s.write(Map.of("appToken",body.appToken(),"tableId",body.tableId(),
            "mapping",body.mapping(),"autoSync",false,"syncedCount",0)));
        return config(user,client);
    }
    private static String cell(com.fasterxml.jackson.databind.JsonNode f,String col){
        var value=f.path(col);
        return value.isArray()?value.path(0).path("text").asText(""):value.asText("");
    }
    private List<Row> readFeishu(Principal user,String client){
        team.requireAdmin(user.getName());
        String token=System.getenv("FEISHU_TENANT_ACCESS_TOKEN");
        if(token==null||token.isBlank()||!client.equals(System.getenv("FEISHU_CLIENT_ID")))
            throw Store.bad("请先在服务器配置当前工作空间的飞书授权");
        var cfg=config(user,client);
        var map=(Map<?,?>)cfg.get("mapping");
        try {
            var uri=java.net.URI.create("https://open.feishu.cn/open-apis/bitable/v1/apps/"+cfg.get("appToken")+"/tables/"+cfg.get("tableId")+"/records?page_size=301");
            var req=java.net.http.HttpRequest.newBuilder(uri).timeout(java.time.Duration.ofSeconds(25)).header("Authorization","Bearer "+token).build();
            var response=java.net.http.HttpClient.newHttpClient().send(req,java.net.http.HttpResponse.BodyHandlers.ofString());
            var data=s.json.readTree(response.body());
            if(response.statusCode()!=200||data.path("code").asInt(-1)!=0||data.path("data").path("has_more").asBoolean())throw new IllegalStateException();
            var rows=new ArrayList<Row>();
            for(var item:data.path("data").path("items")){
                var fields=item.path("fields");
                java.util.function.Function<String,String> get=k->cell(fields,map.get(k).toString());
                rows.add(new Row(get.apply("nameCol"),get.apply("spuCol"),get.apply("colorSizeCol"),get.apply("skuCol"),"",
                    get.apply("priceCol"),get.apply("pointsCol")));
            }
            return rows;
        }catch(Exception e){throw Store.bad("读取飞书失败，请检查授权、表格和行数（最多 300 行）");}
    }
    record Parsed(List<Row> rows){}
    public record Import(@NotNull @Pattern(regexp="csv|feishu|ai_parse") String source,
        @Size(max=300) List<@NotNull @Valid Row> rows,@Size(max=10000) String rawText) {}

    @PostMapping("/product-library/import")
    public Map<String,Object> batch(Principal user,@PathVariable String client,@Valid @RequestBody Import input){
        s.access(client,user.getName());
        List<Row> rows=input.rows();
        if("feishu".equals(input.source())) rows=readFeishu(user,client);
        if("ai_parse".equals(input.source())){
            if(!ai.enabled()) throw Store.bad("未启用文本模型，请使用表格导入");
            if(input.rawText()==null||input.rawText().isBlank())throw Store.bad("请填写商品资料");
            try{
                rows=ai.structured("提取商品表格，返回 JSON {rows:[{productName,spuCode,spec,sku,price,promoPrice,sellingPoint}]}。仅按资料提取，每个规格一行，不捏造价格或功效。",input.rawText(),Parsed.class).rows();
            }catch(Exception e){throw Store.bad("商品解析失败，请核对文本或使用表格导入");}
        }
        var batch=new Batch("csv",rows);
        if(!validator.validate(batch).isEmpty()) throw Store.bad("请检查商品名称、款号、规格编码及行数");
        Map<String,List<Row>> groups = new LinkedHashMap<>();
        for (Row row : batch.rows()) groups.computeIfAbsent(row.spuCode().trim(),k->new ArrayList<>()).add(row);
        List<Map<String,Object>> items = new ArrayList<>();
        s.db.queryForObject("SELECT id FROM clients WHERE id=? FOR UPDATE",String.class,client);
        for (var group : groups.entrySet()) {
            String code = group.getKey();
            String name = group.getValue().get(0).productName().trim();
            if (s.db.queryForObject("SELECT COUNT(*) FROM assets WHERE client_id=? AND kind='PRODUCT' AND sku=?",
                Integer.class,client,code)>0) throw Store.bad("已有该 SPU，本次未导入："+code);
            var skus = new ArrayList<Map<String,String>>();
            var seen = new HashSet<String>();
            var points = new LinkedHashSet<String>();
            for (Row row : group.getValue()) {
                if (!name.equals(row.productName().trim())) throw Store.bad("同一 SPU 的名称不一致："+code);
                if (!seen.add(row.sku().trim())) throw Store.bad("规格编码重复："+row.sku());
                skus.add(Map.of("sku",row.sku().trim(),"spec",Objects.toString(row.spec(),""),
                    "price",Objects.toString(row.price(),""),"promoPrice",Objects.toString(row.promoPrice(),"")));
                if (row.sellingPoint()!=null && !row.sellingPoint().isBlank()) points.add(row.sellingPoint().trim());
            }
            Asset anchor = save(client,user.getName(),new AssetInput(name,"PRODUCT",code,"表格导入",
                Map.of("productName",name,"productGroupId",Store.id())));
            products.saveSpec(client,user.getName(),anchor.id(),Map.of("spuCode",code,"skus",skus,"points",points.stream().toList()),0);
            items.add(Map.of("productName",name,"spuCode",code,"skuCount",skus.size(),"anchorId",anchor.id()));
        }
        return Map.of("ok",true,"source",input.source(),"importedSpuCount",items.size(),"importedSkuCount",batch.rows().size(),
            "chargedPoints",0,"items",items);
    }
}
