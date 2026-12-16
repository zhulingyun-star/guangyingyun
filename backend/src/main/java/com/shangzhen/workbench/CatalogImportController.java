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

    public CatalogImportController(Store s, ProductLibraryService products) {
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

    @PostMapping("/product-library/import")
    public Map<String,Object> batch(Principal user, @PathVariable String client, @Valid @RequestBody Batch batch) {
        s.access(client,user.getName());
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
        return Map.of("ok",true,"source","csv","importedSpuCount",items.size(),"importedSkuCount",batch.rows().size(),
            "chargedPoints",0,"items",items);
    }
}
