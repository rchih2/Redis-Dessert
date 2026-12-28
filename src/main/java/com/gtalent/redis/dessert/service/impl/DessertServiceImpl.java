package com.gtalent.redis.dessert.service.impl;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;
import com.gtalent.redis.dessert.service.DuplicateNameException;
import com.gtalent.redis.dessert.service.InsufficientStockException;
import com.gtalent.redis.dessert.service.ReadOnlyFieldException; // 新增：name 欄位在建立後唯讀，PUT 更改時拋出
import com.gtalent.redis.dessert.model.Dessert;
import com.gtalent.redis.dessert.repository.DessertRepository;
import com.gtalent.redis.dessert.metrics.BusinessMetrics;
import com.gtalent.redis.dessert.search.DessertSearchIndexService;
import com.gtalent.redis.dessert.service.DessertService;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class DessertServiceImpl implements DessertService {

    private static final String CACHE_KEY_PREFIX = "dessert:item:";
    private static final Duration CACHE_TTL = Duration.ofMinutes(10);

    private final DessertRepository dessertRepository;
    private final StringRedisTemplate stringRedisTemplate;
    private final JsonMapper objectMapper;
    // 新增：Elasticsearch 搜尋索引同步。跟 Redis 快取一樣是「附帶效果」，
    // 同步失敗只記 log，不影響甜點 CRUD 這條主流程（見 DessertSearchIndexService 說明）。
    private final ObjectProvider<DessertSearchIndexService> dessertSearchIndexService;
    // 新增：庫存 Gauge / 低庫存警示指標。跟 Redis 快取、Elasticsearch 索引一樣是「附帶效果」，
    // 只更新指標數值，不影響甜點 CRUD 主流程。
    private final BusinessMetrics businessMetrics;

    @Override
    public Dessert create(Dessert dessert) {
        // 新增時 id 一律由資料庫自增產生，避免前端誤傳 id 造成覆蓋既有資料
        dessert.setId(null);

        // 軟刪除新增：新增的資料一律強制設為「未刪除」，
        // 防止前端傳入 deleted=true 的異常資料，或未來欄位被誤用
        dessert.setDeleted(false);

        // 只檢查「未被刪除」的資料，避免舊的、已軟刪除的同名品項擋住新品項的新增
        if (dessertRepository.existsByNameAndDeletedFalse(dessert.getName())) {
            throw new DuplicateNameException("「" + dessert.getName() + "」已存在，不可新增重複名稱的品項");
        }

        Dessert created = dessertRepository.save(dessert);
        dessertSearchIndexService.ifAvailable(s -> s.index(created));
        // 新增：新品項上架時，同步把初始庫存寫進 dessert_inventory Gauge
        businessMetrics.updateInventory(created.getId(), created.getName(), created.getStock());
        return created;
    }

    @Override
    public List<Dessert> findAll() {
        // 軟刪除修改：改用 findByDeletedFalse()，
        // 讓已經被「刪除」的甜點不會出現在清單 API 的回傳結果裡
        return dessertRepository.findByDeletedFalse();
    }

    @Override
    public Dessert getById(Long id) {
        String cacheKey = buildCacheKey(id);

        String cachedJson = stringRedisTemplate.opsForValue().get(cacheKey);
        if (cachedJson != null) {
            Dessert cached = deserialize(cachedJson);
            if (cached != null) {
                log.debug("Cache hit: {}", cacheKey);
                businessMetrics.recordCacheHit();
                return cached;
            }
        }

        log.debug("Cache miss: {}, querying MySQL", cacheKey);
        businessMetrics.recordCacheMiss();

        // 軟刪除修改：改用 findByIdAndDeletedFalse()，
        // 就算 Redis 沒快取到、直接查資料庫，遇到已刪除的品項一樣視為「找不到」
        Dessert dessert = dessertRepository.findByIdAndDeletedFalse(id)
                .orElseThrow(() -> new EntityNotFoundException("找不到 id=" + id + " 的甜點品項"));

        cacheDessert(cacheKey, dessert);

        return dessert;
    }

    @Override
    public Dessert update(Long id, Dessert dessert) {
        // 軟刪除修改：改用 findByIdAndDeletedFalse()，
        // 已經被軟刪除的品項不允許再被修改（視同不存在）
        Dessert existing = dessertRepository.findByIdAndDeletedFalse(id)
                .orElseThrow(() -> new EntityNotFoundException("找不到 id=" + id + " 的甜點品項"));

        // name 欄位設計為「建立後唯讀」：只要 PUT 傳入的 name 跟資料庫現有值不同，
        // 就直接擋下這次更新，避免品項名稱被隨意更改造成資料混亂
        //（例如歷史訂單快照的名稱跟現在的甜點對不上）。
        // 注意：這裡刻意放在「補貨判斷」之前，確保就算是補貨情境也一樣受限。
        if (dessert.getName() != null && !dessert.getName().equals(existing.getName())) {
            throw new ReadOnlyFieldException(
                    "甜點名稱建立後不可修改，目前名稱為「" + existing.getName() + "」，不可改為「" + dessert.getName() + "」");
        }

        // 判斷這次更新是不是「補貨」：原本庫存是 0（賣完/沒庫存），
        // 這次更新後的庫存變成正數，就視為補貨動作
        boolean wasSoldOut = existing.getStock() != null && existing.getStock() <= 0;
        boolean isRestocking = wasSoldOut && dessert.getStock() != null && dessert.getStock() > 0;

        existing.setPrice(dessert.getPrice());
        existing.setStock(dessert.getStock());
        existing.setImageUrl(dessert.getImageUrl());
        existing.setDescription(dessert.getDescription());

        if (isRestocking) {
            // 補貨自動恢復上架：不論前端這次傳進來的 enabled 是 true 還是 false，
            // 只要是從「庫存 0」補回「庫存 > 0」，一律強制改成 true，
            // 跟 deductStock 裡「庫存歸零自動下架」的規則對稱
            existing.setEnabled(true);
        } else {
            // 非補貨情境（例如純粹改名字、改價格、或庫存本來就 > 0），
            // enabled 還是照前端傳的值走，讓使用者可以手動上下架
            existing.setEnabled(dessert.getEnabled());
        }

        Dessert updated = dessertRepository.save(existing);

        // 更新後，刪除舊快取，讓下次查詢重新回寫最新資料
        evictCache(id);

        // 同步更新 Elasticsearch 索引，讓搜尋結果反映最新的價格/庫存/上架狀態
        dessertSearchIndexService.ifAvailable(s -> s.index(updated));

        // 新增：庫存/上架狀態可能因為這次更新而改變，同步更新 dessert_inventory Gauge
        // 與低庫存警示計數
        businessMetrics.updateInventory(updated.getId(), updated.getName(), updated.getStock());

        return updated;
    }

    @Override
    public void delete(Long id) {
        // 軟刪除修改：原本是 dessertRepository.deleteById(id)（實體刪除），
        // 因為 order_item 有外鍵參照 dessert.id，實體刪除會導致
        // 「Cannot delete or update a parent row: a foreign key constraint fails」錯誤。
        //
        // 改成：先查出這筆資料（順便確認存不存在、有沒有被刪過），
        // 把 deleted 設成 true 後存回去，資料實際上還在資料庫裡，
        // 只是之後所有查詢（findByDeletedFalse / findByIdAndDeletedFalse）都會跳過它。
        Dessert dessert = dessertRepository.findByIdAndDeletedFalse(id)
                .orElseThrow(() -> new EntityNotFoundException("找不到 id=" + id + " 的甜點品項"));

        dessert.setDeleted(true);
        dessertRepository.save(dessert);

        evictCache(id);

        // 軟刪除的甜點不應再出現在搜尋結果裡，一併從 Elasticsearch 索引移除
        dessertSearchIndexService.ifAvailable(s -> s.remove(id));
    }

    @Override
    public void deleteAll() {
        // 軟刪除修改：原本是 dessertRepository.deleteAll() + resetAutoIncrement()（實體刪除全部）。
        //
        // 改成：撈出「目前還沒被刪除」的資料，逐筆把 deleted 設為 true 後批次存回去。
        // 這樣一來：
        // 1. 不會再觸發 order_item 的外鍵約束錯誤
        // 2. 舊訂單仍然可以正常查到當初訂購的甜點名稱、價格（因為資料實際還在）
        List<Dessert> desserts = dessertRepository.findByDeletedFalse();
        desserts.forEach(d -> d.setDeleted(true));
        dessertRepository.saveAll(desserts);

        // 批次軟刪除的甜點一併從 Elasticsearch 索引移除，避免搜尋結果出現已刪除品項
        dessertSearchIndexService.ifAvailable(s -> s.removeAll(desserts.stream().map(Dessert::getId).toList()));

        // 軟刪除修改：不再呼叫 resetAutoIncrement()。
        // 因為資料列並沒有真的從表裡消失，continue 用原本的自增序號即可，
        // 重置自增反而可能導致「新資料的 id」跟「舊的、已軟刪除資料的 id」衝突或混淆。
        // dessertRepository.resetAutoIncrement();

        Set<String> keys = stringRedisTemplate.keys(CACHE_KEY_PREFIX + "*");
        if (keys != null && !keys.isEmpty()) {
            stringRedisTemplate.delete(keys);
            log.debug("刪除全部甜點快取，共 {} 筆", keys.size());
        }
    }

    @Override
    public void deductStock(Long id, Integer quantity) {
        // 用一條原子 UPDATE 同時完成「檢查庫存 + 扣減」，
        // 交給資料庫的 row lock 保證併發安全，不會有「兩人同時讀到有庫存、一起扣成負數」的問題
        //
        // 註：dessertRepository.deductStock() 內部的 SQL 已經加上 d.deleted = false 條件，
        // 所以已軟刪除的品項不會被扣到庫存，這裡的方法本體不需要額外修改
        int updatedRows = dessertRepository.deductStock(id, quantity);

        if (updatedRows == 0) {
            // 沒扣到，先分清楚是「品項根本不存在／已被刪除」還是「庫存不夠」，訊息才會準確
            Dessert dessert = dessertRepository.findByIdAndDeletedFalse(id)
                    .orElseThrow(() -> new EntityNotFoundException("找不到 id=" + id + " 的甜點品項"));

            throw new InsufficientStockException(
                    "「" + dessert.getName() + "」庫存不足，目前剩餘 " + dessert.getStock() + " 份，已無法下單");
        }

        // 扣庫存成功後，Redis 裡的舊庫存數字就過期了，清掉快取，下次查詢會回寫最新值
        evictCache(id);
        log.debug("扣庫存成功: dessertId={}, quantity={}", id, quantity);

        // 新增：扣庫存這個原子 UPDATE 不會回傳更新後的庫存數字，
        // 為了讓 dessert_inventory Gauge / dessert_low_stock_total 反映正確的即時庫存，
        // 這裡多查一次最新資料；查詢失敗（理論上不會，因為上面剛確認過存在）就略過指標更新，
        // 不影響扣庫存本身已經成功的結果。
        dessertRepository.findByIdAndDeletedFalse(id)
                .ifPresent(current -> businessMetrics.updateInventory(current.getId(), current.getName(), current.getStock()));
    }

    @Override
    public void purge(Long id) {
        // 管理用實體刪除：不檢查 deleted 狀態（軟刪除或未刪除的資料都能被實體清除），
        // 只確認 id 是否存在。
        if (!dessertRepository.existsById(id)) {
            throw new EntityNotFoundException("找不到 id=" + id + " 的甜點");
        }

        dessertRepository.deleteById(id);

        // 修正原本 purgeDessert() 的落差：實體刪除後同步清 Redis 快取，
        // 避免 TTL 到期前 GET /api/desserts/{id} 仍查到已刪除的舊資料。
        evictCache(id);

        // 同步從 Elasticsearch 搜尋索引移除，避免搜尋結果出現已被實體刪除的品項。
        dessertSearchIndexService.ifAvailable(s -> s.remove(id));
    }

    private String buildCacheKey(Long id) {
        return CACHE_KEY_PREFIX + id;
    }

    private void cacheDessert(String cacheKey, Dessert dessert) {
        try {
            String json = objectMapper.writeValueAsString(dessert);
            stringRedisTemplate.opsForValue().set(cacheKey, json, CACHE_TTL);
        } catch (JacksonException e) {
            log.warn("寫入 Redis 快取失敗，key={}", cacheKey, e);
        }
    }

    private Dessert deserialize(String json) {
        try {
            return objectMapper.readValue(json, Dessert.class);
        } catch (JacksonException e) {
            log.warn("Redis 快取內容反序列化失敗，將重新查詢資料庫", e);
            return null;
        }
    }

    private void evictCache(Long id) {
        String cacheKey = buildCacheKey(id);
        Boolean deleted = stringRedisTemplate.delete(cacheKey);
        log.debug("刪除快取 key={}, 結果={}", cacheKey, deleted);
    }
    @Override
    public Map<String, Object> purgeAll(List<Long> ids, boolean resetSequence) {
        List<Long> distinctIds;

        if (ids == null || ids.isEmpty()) {
            // 未指定 id 清單 → 視為「刪除全部」
            distinctIds = dessertRepository.findAll().stream()
                    .map(Dessert::getId)
                    .distinct()
                    .toList();
            log.info("[DessertServiceImpl] 批次實體刪除未指定 id 清單，視為刪除全部，共 {} 筆", distinctIds.size());
        } else {
            distinctIds = ids.stream().distinct().toList();
        }

        List<Long> succeededIds = new ArrayList<>();
        List<Map<String, Object>> failed = new ArrayList<>();

        for (Long id : distinctIds) {
            if (!dessertRepository.existsById(id)) {
                Map<String, Object> failure = new LinkedHashMap<>();
                failure.put("id", id);
                failure.put("reason", "找不到 id=" + id + " 的甜點，可能已被刪除或從未存在");
                failed.add(failure);
                log.warn("[DessertServiceImpl] 批次實體刪除跳過，找不到甜點 id={}", id);
                continue;
            }

            try {
                dessertRepository.deleteById(id);
                evictCache(id);
                succeededIds.add(id);
            } catch (Exception e) {
                Map<String, Object> failure = new LinkedHashMap<>();
                failure.put("id", id);
                failure.put("reason", "刪除失敗: " + e.getMessage());
                failed.add(failure);
                log.warn("[DessertServiceImpl] 批次實體刪除失敗，id={}", id, e);
            }
        }

        if (!succeededIds.isEmpty()) {
            dessertSearchIndexService.ifAvailable(s -> s.removeAll(succeededIds));
        }

        boolean sequenceReset = false;
        if (resetSequence) {
            try {
                dessertRepository.resetAutoIncrement();
                sequenceReset = true;
                log.warn("[DessertServiceImpl] 已重置 dessert 表 AUTO_INCREMENT 為 1，"
                        + "下一筆新增甜點的 id 將從 1 開始，請確認沒有歷史訂單快照引用被重用的 id");
            } catch (Exception e) {
                log.error("[DessertServiceImpl] 重置 AUTO_INCREMENT 失敗", e);
            }
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", failed.isEmpty());
        result.put("successCount", succeededIds.size());
        result.put("failedCount", failed.size());
        result.put("succeededIds", succeededIds);
        result.put("failed", failed);
        result.put("sequenceReset", sequenceReset);
        return result;
    }

}
