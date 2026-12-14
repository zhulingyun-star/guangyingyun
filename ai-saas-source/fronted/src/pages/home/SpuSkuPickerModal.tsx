import { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Folder,
  Minus,
  Search,
  X,
} from 'lucide-react';
import { fileUrl } from '../../api';
import { useWorkspace } from '../../components/UI';
import { folderScope } from '../../gy/folders';
import { Btn, Dialog } from '../../gy/ui';
import { useLibrary, type ProductItem } from '../products/data';
import './spuSkuPicker.css';

export interface PickedCatalogItem {
  id: string;
  level: 'SPU' | 'SKU';
  anchorId: string;
  productName: string;
  spuCode: string;
  skuCode?: string;
  specLabel?: string;
  coverId?: string;
}

interface NormalizedSku {
  key: string;
  skuCode: string;
  specLabel: string;
  imageId: string;
  price: string;
  promoPrice: string;
  stock: string;
  note: string;
}

interface SpuEntry {
  product: ProductItem;
  spuCode: string;
  skus: NormalizedSku[];
}

interface FlatSkuRow {
  product: ProductItem;
  spuCode: string;
  sku: NormalizedSku;
  allSkus: NormalizedSku[];
}

const PAGE_SIZES = [10, 20, 50] as const;

function getSkusFor(p: ProductItem): NormalizedSku[] {
  const raw = p.info?.spec?.skus;
  if (raw && raw.length > 0) {
    return raw.map((s, idx) => ({
      key: `${p.anchorId}::sku::${s.sku || idx}`,
      skuCode: s.sku || `${p.info?.spec?.spuCode || p.group.sku || 'SKU'}-${idx + 1}`,
      specLabel: s.spec || [s.color, s.size].filter(Boolean).join(' · ') || `规格 ${idx + 1}`,
      imageId: s.imageId || p.group.cover?.id || '',
      price: s.price || '',
      promoPrice: s.promoPrice || '',
      stock: s.stock || '现货',
      note: s.note || s.sellingPoint || '',
    }));
  }
  return [
    {
      key: `${p.anchorId}::sku::default`,
      skuCode: p.group.sku || p.info?.spec?.spuCode || '默认规格',
      specLabel: '默认主推规格',
      imageId: p.group.cover?.id || '',
      price: '',
      promoPrice: '',
      stock: '现货',
      note: '同款默认 SKU',
    },
  ];
}

function buildPageNumbers(current: number, total: number): (number | 'gap')[] {
  if (total <= 1) return [1];
  if (total === 2) return [1, 2];
  if (total === 3) return current === 3 ? [1, 2, 3] : [1, 2, 'gap'];
  if (current <= 2) return [1, 2, 'gap'];
  if (current === 3) return [1, 2, 3, 'gap'];
  if (current === total) return [1, 2, 'gap', total];
  return [1, 2, 'gap', current, 'gap'];
}

/**
 * 商品库 SPU / SKU 双层级多选弹窗（极光浅色宽屏工作台 + 大容量分页）：
 * - SPU（标准产品单元）：同款商品大类（含该款下所有颜色/尺码）；
 * - SKU（单品规格）：具体到某颜色/某尺码的单个货号；
 * - 支持数百上千 SKU 高性能分页、页码跳转、本页全选与「仅看已选」复核。
 */
export default function SpuSkuPickerModal({
  initial,
  onClose,
  onConfirm,
}: {
  initial: PickedCatalogItem[];
  onClose: () => void;
  onConfirm: (items: PickedCatalogItem[]) => void;
}) {
  const { client } = useWorkspace();
  const { folders, products, isPending } = useLibrary();

  const [folder, setFolder] = useState('all');
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'both' | 'spu' | 'sku'>('both');
  const [onlySelected, setOnlySelected] = useState(false);
  const [collapsedSpus, setCollapsedSpus] = useState<Record<string, boolean>>({});
  const [picked, setPicked] = useState<PickedCatalogItem[]>(initial);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(20);

  const pickedIds = useMemo(() => new Set(picked.map((x) => x.id)), [picked]);
  const spuItemId = (anchorId: string) => `${anchorId}::spu`;

  const scoped = useMemo(() => {
    if (folder === 'all') return products;
    if (folder === 'unfiled') return products.filter((p) => !p.folderId);
    const scope = folderScope(folders, folder);
    return products.filter((p) => !!p.folderId && scope.has(p.folderId));
  }, [products, folders, folder]);

  const kw = query.trim().toLowerCase();
  const visibleProducts = useMemo<SpuEntry[]>(() => {
    return scoped
      .map((p) => {
        const spuCode = p.info?.spec?.spuCode || p.group.sku || 'SPU';
        const allSkus = getSkusFor(p);
        let skus = allSkus;
        if (kw) {
          const spuHit = `${p.group.productName} ${spuCode} ${p.info?.spec?.category || ''}`
            .toLowerCase()
            .includes(kw);
          const matchedSkus = allSkus.filter((s) =>
            `${s.specLabel} ${s.skuCode} ${s.note}`.toLowerCase().includes(kw),
          );
          if (!spuHit) {
            if (!matchedSkus.length) return null;
            skus = matchedSkus;
          }
        }
        if (onlySelected) {
          const wholeOn = pickedIds.has(spuItemId(p.anchorId));
          if (!wholeOn) {
            const pickedSkus = skus.filter((s) => pickedIds.has(s.key));
            if (!pickedSkus.length) return null;
            skus = pickedSkus;
          }
        }
        return { product: p, spuCode, skus };
      })
      .filter((x): x is SpuEntry => Boolean(x));
  }, [scoped, kw, onlySelected, pickedIds]);

  const flatSkuRows = useMemo<FlatSkuRow[]>(() => {
    if (viewMode !== 'sku') return [];
    const list: FlatSkuRow[] = [];
    for (const entry of visibleProducts) {
      const allSkus = getSkusFor(entry.product);
      for (const sku of entry.skus) {
        list.push({ product: entry.product, spuCode: entry.spuCode, sku, allSkus });
      }
    }
    return list;
  }, [visibleProducts, viewMode]);

  const totalSkuInScope = useMemo(
    () => visibleProducts.reduce((sum, x) => sum + x.skus.length, 0),
    [visibleProducts],
  );

  const totalItems = viewMode === 'sku' ? flatSkuRows.length : visibleProducts.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [folder, kw, viewMode, onlySelected, pageSize]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const startIdx = (safePage - 1) * pageSize;
  const pagedSpus = useMemo(
    () => (viewMode === 'sku' ? [] : visibleProducts.slice(startIdx, startIdx + pageSize)),
    [visibleProducts, viewMode, startIdx, pageSize],
  );
  const pagedFlatSkus = useMemo(
    () => (viewMode === 'sku' ? flatSkuRows.slice(startIdx, startIdx + pageSize) : []),
    [flatSkuRows, viewMode, startIdx, pageSize],
  );

  const toggleSpu = (p: ProductItem, spuCode: string) => {
    const id = spuItemId(p.anchorId);
    setPicked((prev) => {
      if (prev.some((x) => x.id === id)) {
        return prev.filter((x) => x.id !== id);
      }
      const withoutChildren = prev.filter((x) => x.anchorId !== p.anchorId);
      return [
        ...withoutChildren,
        {
          id,
          level: 'SPU',
          anchorId: p.anchorId,
          productName: p.group.productName,
          spuCode,
          coverId: p.group.cover?.id,
        },
      ];
    });
  };

  const toggleSku = (
    p: ProductItem,
    spuCode: string,
    sku: NormalizedSku,
    allSkus: NormalizedSku[],
  ) => {
    const parentId = spuItemId(p.anchorId);
    setPicked((prev) => {
      if (prev.some((x) => x.id === parentId)) {
        const rest = prev.filter((x) => x.id !== parentId);
        const remainingSkus: PickedCatalogItem[] = allSkus
          .filter((s) => s.key !== sku.key)
          .map((s) => ({
            id: s.key,
            level: 'SKU',
            anchorId: p.anchorId,
            productName: p.group.productName,
            spuCode,
            skuCode: s.skuCode,
            specLabel: s.specLabel,
            coverId: s.imageId,
          }));
        return [...rest, ...remainingSkus];
      }
      if (prev.some((x) => x.id === sku.key)) {
        return prev.filter((x) => x.id !== sku.key);
      }
      return [
        ...prev,
        {
          id: sku.key,
          level: 'SKU',
          anchorId: p.anchorId,
          productName: p.group.productName,
          spuCode,
          skuCode: sku.skuCode,
          specLabel: sku.specLabel,
          coverId: sku.imageId,
        },
      ];
    });
  };

  const pageAllChecked = useMemo(() => {
    if (viewMode === 'sku') {
      return (
        pagedFlatSkus.length > 0 &&
        pagedFlatSkus.every(
          (r) => pickedIds.has(spuItemId(r.product.anchorId)) || pickedIds.has(r.sku.key),
        )
      );
    }
    return pagedSpus.length > 0 && pagedSpus.every((e) => pickedIds.has(spuItemId(e.product.anchorId)));
  }, [viewMode, pagedFlatSkus, pagedSpus, pickedIds]);

  const toggleSelectPage = () => {
    if (viewMode === 'sku') {
      if (pageAllChecked) {
        const pageSkuKeys = new Set(pagedFlatSkus.map((r) => r.sku.key));
        const pageAnchors = new Set(pagedFlatSkus.map((r) => r.product.anchorId));
        setPicked((prev) => {
          let next = prev.filter((x) => !pageSkuKeys.has(x.id));
          // 若某条是整款 SPU 被选，且本页含其 SKU，取消本页时退回剩余未在本页的 SKU
          for (const anchorId of pageAnchors) {
            const pId = spuItemId(anchorId);
            if (next.some((x) => x.id === pId)) {
              const sample = pagedFlatSkus.find((r) => r.product.anchorId === anchorId);
              if (sample) {
                next = next.filter((x) => x.id !== pId);
                for (const s of sample.allSkus) {
                  if (!pageSkuKeys.has(s.key)) {
                    next.push({
                      id: s.key,
                      level: 'SKU',
                      anchorId,
                      productName: sample.product.group.productName,
                      spuCode: sample.spuCode,
                      skuCode: s.skuCode,
                      specLabel: s.specLabel,
                      coverId: s.imageId,
                    });
                  }
                }
              }
            }
          }
          return next;
        });
      } else {
        setPicked((prev) => {
          const existing = new Set(prev.map((x) => x.id));
          const additions: PickedCatalogItem[] = [];
          for (const r of pagedFlatSkus) {
            if (existing.has(spuItemId(r.product.anchorId)) || existing.has(r.sku.key)) continue;
            existing.add(r.sku.key);
            additions.push({
              id: r.sku.key,
              level: 'SKU',
              anchorId: r.product.anchorId,
              productName: r.product.group.productName,
              spuCode: r.spuCode,
              skuCode: r.sku.skuCode,
              specLabel: r.sku.specLabel,
              coverId: r.sku.imageId,
            });
          }
          return [...prev, ...additions];
        });
      }
      return;
    }

    if (pageAllChecked) {
      const pageSpuIds = new Set(pagedSpus.map((e) => spuItemId(e.product.anchorId)));
      setPicked((prev) => prev.filter((x) => !pageSpuIds.has(x.id)));
    } else {
      setPicked((prev) => {
        const pageAnchors = new Set(pagedSpus.map((e) => e.product.anchorId));
        const cleaned = prev.filter((x) => !pageAnchors.has(x.anchorId));
        const additions: PickedCatalogItem[] = pagedSpus.map((e) => ({
          id: spuItemId(e.product.anchorId),
          level: 'SPU',
          anchorId: e.product.anchorId,
          productName: e.product.group.productName,
          spuCode: e.spuCode,
          coverId: e.product.group.cover?.id,
        }));
        return [...cleaned, ...additions];
      });
    }
  };

  const spuCount = picked.filter((x) => x.level === 'SPU').length;
  const skuCount = picked.filter((x) => x.level === 'SKU').length;
  const pageNumbers = buildPageNumbers(safePage, totalPages);
  const rangeStart = totalItems === 0 ? 0 : startIdx + 1;
  const rangeEnd = Math.min(totalItems, startIdx + pageSize);
  const pageOptions = useMemo(
    () => Array.from({ length: totalPages }, (_, i) => i + 1),
    [totalPages],
  );

  return (
    <Dialog
      title="从商品库选择 SPU / SKU（支持多选）"
      width={1140}
      onClose={onClose}
      footer={
        <div className="spu-pk-foot">
          <div className="spu-pk-stat num">
            <span>
              已选 <b>{spuCount}</b> 个 SPU 整款 · <b>{skuCount}</b> 个 SKU 单品规格
            </span>
            {picked.length > 0 && (
              <>
                <button
                  type="button"
                  className={`spu-pk-filter-picked${onlySelected ? ' is-on' : ''}`}
                  onClick={() => setOnlySelected((v) => !v)}
                >
                  {onlySelected ? '显示全部商品' : '仅看已选'}
                </button>
                <button
                  type="button"
                  className="spu-pk-clear"
                  onClick={() => {
                    setPicked([]);
                    setOnlySelected(false);
                  }}
                >
                  清空已选
                </button>
              </>
            )}
          </div>
          <div className="spu-pk-foot-actions">
            <Btn variant="ghost" onClick={onClose}>
              取消
            </Btn>
            <Btn variant="primary" onClick={() => onConfirm(picked)}>
              确认选择（{picked.length} 项）
            </Btn>
          </div>
        </div>
      }
    >
      <div className="spu-pk-wrap">
        <div className="spu-pk-tip">
          <span>
            <b>SPU</b> = 同款商品大类（含该款不同颜色/尺码）；<b>SKU</b> = 具体某个颜色或尺码规格。支持跨页自由混合多选。
          </span>
          <span className="spu-pk-scope-stat num">
            当前筛选：共 <b>{visibleProducts.length}</b> 款 SPU · <b>{totalSkuInScope}</b> 个 SKU
          </span>
        </div>

        <div className="spu-pk-controls">
          <div className="spu-pk-search">
            <Search size={14} aria-hidden="true" />
            <input
              aria-label="搜索商品名、SPU 编号或 SKU 颜色尺码"
              placeholder="搜索商品名称、SPU 编码、颜色或 SKU 货号…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="spu-pk-search-clear"
                aria-label="清空搜索"
                onClick={() => setQuery('')}
              >
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="spu-pk-seg" role="tablist" aria-label="展开粒度切换">
            {(
              [
                ['both', 'SPU + SKU'],
                ['spu', '仅看 SPU 整款'],
                ['sku', 'SKU 平铺明细'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={viewMode === k}
                className={viewMode === k ? 'is-active' : ''}
                onClick={() => {
                  setViewMode(k);
                  if (k === 'both') setCollapsedSpus({});
                }}
              >
                {lbl}
              </button>
            ))}
          </div>
          {totalItems > 0 && (
            <button type="button" className="spu-pk-page-select" onClick={toggleSelectPage}>
              {pageAllChecked ? '取消本页' : '全选本页'}
            </button>
          )}
        </div>

        <div className="spu-pk-body">
          <nav className="spu-pk-tree" aria-label="商品库分类文件夹">
            <div className="spu-pk-tree-head">商品分类</div>
            <button
              type="button"
              className={`spu-pk-folder${folder === 'all' ? ' is-active' : ''}`}
              aria-current={folder === 'all' ? 'true' : undefined}
              onClick={() => setFolder('all')}
            >
              <Box size={14} aria-hidden="true" />
              <span className="lbl">全部商品</span>
              <span className="cnt num">{products.length}</span>
            </button>
            {folders.map((f) => {
              const cnt = products.filter(
                (p) => !!p.folderId && folderScope(folders, f.id).has(p.folderId),
              ).length;
              return (
                <button
                  key={f.id}
                  type="button"
                  className={`spu-pk-folder${folder === f.id ? ' is-active' : ''}`}
                  aria-current={folder === f.id ? 'true' : undefined}
                  onClick={() => setFolder(f.id)}
                >
                  <Folder size={14} aria-hidden="true" />
                  <span className="lbl">{f.name}</span>
                  <span className="cnt num">{cnt}</span>
                </button>
              );
            })}
            <button
              type="button"
              className={`spu-pk-folder${folder === 'unfiled' ? ' is-active' : ''}`}
              aria-current={folder === 'unfiled' ? 'true' : undefined}
              onClick={() => setFolder('unfiled')}
            >
              <Folder size={14} aria-hidden="true" />
              <span className="lbl">未分类</span>
              <span className="cnt num">{products.filter((p) => !p.folderId).length}</span>
            </button>
          </nav>

          <div className="spu-pk-right">
            <div className="spu-pk-list" aria-label="SPU 与 SKU 列表">
              {isPending ? (
                <div className="spu-pk-empty">正在加载商品库…</div>
              ) : totalItems === 0 ? (
                <div className="spu-pk-empty">
                  {onlySelected
                    ? '当前筛选条件下暂无已选商品'
                    : kw
                      ? `没有找到与「${query.trim()}」匹配的 SPU 或 SKU`
                      : '当前分类下还没有商品'}
                </div>
              ) : viewMode === 'sku' ? (
                <div className="spu-flat-list">
                  {pagedFlatSkus.map(({ product: p, spuCode, sku, allSkus }) => {
                    const wholeOn = pickedIds.has(spuItemId(p.anchorId));
                    const on = wholeOn || pickedIds.has(sku.key);
                    return (
                      <div
                        key={sku.key}
                        className={`spu-flat-row${on ? ' is-on' : ''}`}
                        role="checkbox"
                        aria-checked={on}
                        tabIndex={0}
                        onClick={() => toggleSku(p, spuCode, sku, allSkus)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleSku(p, spuCode, sku, allSkus);
                          }
                        }}
                      >
                        <span className={`spu-box${on ? ' is-checked' : ''}`} aria-hidden="true">
                          {on && <Check size={12} />}
                        </span>
                        {sku.imageId ? (
                          <img
                            className="spu-sku-thumb"
                            src={fileUrl(client.id, sku.imageId)}
                            alt=""
                            loading="lazy"
                          />
                        ) : (
                          <span className="spu-sku-thumb" />
                        )}
                        <div className="spu-sku-main">
                          <div className="spu-flat-title">
                            <b>{sku.specLabel}</b>
                            <span className="spu-flat-parent">{p.group.productName}</span>
                            {wholeOn && <span className="spu-level-tag is-on">含于整款 SPU</span>}
                          </div>
                          <small className="num">
                            {sku.skuCode} · {spuCode} · {sku.stock}
                            {sku.note ? ` · ${sku.note}` : ''}
                          </small>
                        </div>
                        {(sku.promoPrice || sku.price) && (
                          <span className="spu-sku-price num">¥{sku.promoPrice || sku.price}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                pagedSpus.map(({ product: p, spuCode, skus }) => {
                  const wholeOn = pickedIds.has(spuItemId(p.anchorId));
                  const pickedChildCount = wholeOn
                    ? skus.length
                    : skus.filter((s) => pickedIds.has(s.key)).length;
                  const partial = !wholeOn && pickedChildCount > 0;
                  const showSkus = viewMode !== 'spu' && !collapsedSpus[p.anchorId];

                  return (
                    <div
                      key={p.key}
                      className={`spu-group${wholeOn || partial ? ' is-selected' : ''}`}
                    >
                      <div
                        className="spu-head"
                        role="checkbox"
                        aria-checked={wholeOn ? true : partial ? 'mixed' : false}
                        tabIndex={0}
                        onClick={() => toggleSpu(p, spuCode)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleSpu(p, spuCode);
                          }
                        }}
                      >
                        <span
                          className={`spu-box${wholeOn ? ' is-checked' : partial ? ' is-partial' : ''}`}
                          aria-hidden="true"
                        >
                          {wholeOn ? <Check size={12} /> : partial ? <Minus size={12} /> : null}
                        </span>
                        {p.group.cover?.id ? (
                          <img
                            className="spu-thumb"
                            src={fileUrl(client.id, p.group.cover.id)}
                            alt={p.group.productName}
                            loading="lazy"
                          />
                        ) : (
                          <span className="spu-thumb" />
                        )}
                        <div className="spu-info">
                          <div className="spu-title-row">
                            <b title={p.group.productName}>{p.group.productName}</b>
                            <span className={`spu-level-tag${wholeOn ? ' is-on' : ''}`}>
                              {wholeOn ? '已选 SPU 整款' : 'SPU'}
                            </span>
                          </div>
                          <div className="spu-meta num">
                            {spuCode}
                            {p.info?.spec?.category ? ` · ${p.info.spec.category}` : ''}
                            {' · '}共 {skus.length} 个 SKU
                            {partial ? `（已选 ${pickedChildCount} 个 SKU）` : ''}
                          </div>
                        </div>
                        {viewMode !== 'spu' && (
                          <button
                            type="button"
                            className="spu-expand-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCollapsedSpus((prev) => ({
                                ...prev,
                                [p.anchorId]: !prev[p.anchorId],
                              }));
                            }}
                          >
                            {showSkus ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                            <span>{showSkus ? '收起 SKU' : `展开 ${skus.length} 个 SKU`}</span>
                          </button>
                        )}
                      </div>

                      {showSkus && (
                        <div className="spu-sku-list">
                          {skus.map((s) => {
                            const on = wholeOn || pickedIds.has(s.key);
                            return (
                              <div
                                key={s.key}
                                className={`spu-sku-row${on ? ' is-on' : ''}`}
                                role="checkbox"
                                aria-checked={on}
                                tabIndex={0}
                                onClick={() => toggleSku(p, spuCode, s, skus)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    toggleSku(p, spuCode, s, skus);
                                  }
                                }}
                              >
                                <span
                                  className={`spu-box${on ? ' is-checked' : ''}`}
                                  aria-hidden="true"
                                >
                                  {on && <Check size={12} />}
                                </span>
                                {s.imageId ? (
                                  <img
                                    className="spu-sku-thumb"
                                    src={fileUrl(client.id, s.imageId)}
                                    alt=""
                                    loading="lazy"
                                  />
                                ) : (
                                  <span className="spu-sku-thumb" />
                                )}
                                <div className="spu-sku-main">
                                  <b>SKU · {s.specLabel}</b>
                                  <small className="num">
                                    {s.skuCode} · {s.stock}
                                    {s.note ? ` · ${s.note}` : ''}
                                  </small>
                                </div>
                                {(s.promoPrice || s.price) && (
                                  <span className="spu-sku-price num">
                                    ¥{s.promoPrice || s.price}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="spu-pk-pager" role="navigation" aria-label="商品列表分页">
              <div className="spu-pk-pager-info num">
                <span>
                  共 {totalItems} {viewMode === 'sku' ? '条 SKU' : '款 SPU'} · 第 {rangeStart}–{rangeEnd}
                </span>
                <div className="spu-pk-sizes" role="group" aria-label="每页显示条数">
                  {PAGE_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      className={pageSize === sz ? 'is-active' : ''}
                      onClick={() => setPageSize(sz)}
                    >
                      {sz}/页
                    </button>
                  ))}
                </div>
              </div>

              <div className="spu-pk-pager-nav">
                <button
                  type="button"
                  className="spu-pg-btn"
                  disabled={safePage <= 1}
                  aria-label="上一页"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                </button>
                {pageNumbers.map((item, idx) =>
                  item === 'gap' ? (
                    <span key={`gap-${idx}`} className="spu-pg-gap">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      className={`spu-pg-btn num${item === safePage ? ' is-active' : ''}`}
                      aria-current={item === safePage ? 'page' : undefined}
                      onClick={() => setPage(item)}
                    >
                      {item}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  className="spu-pg-btn"
                  disabled={safePage >= totalPages}
                  aria-label="下一页"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
                <div className="spu-pg-select-box">
                  <select
                    className="spu-pg-select num"
                    aria-label="选择页码"
                    value={safePage}
                    onChange={(e) => setPage(Number(e.target.value))}
                  >
                    {pageOptions.map((n) => (
                      <option key={n} value={n}>
                        第 {n} 页
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} className="spu-pg-select-ic" aria-hidden="true" />
                </div>
                <span className="spu-pg-total num">/ 共 {totalPages} 页</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
