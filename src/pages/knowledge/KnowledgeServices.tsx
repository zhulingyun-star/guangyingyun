import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Copy,
  FileText,
  GitBranch,
  KeyRound,
  List,
  MessageSquare,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { del, friendlyError, post, request } from '../../api';
import { useWorkspace } from '../../components/UI';
import { Btn, Dialog } from '../../gy/ui';
import GySelect from '../../gy/Select';

export type KnowledgeServiceKey = 'documents' | 'graph' | 'api' | 'logs';

export interface RulePrefill {
  name: string;
  content: string;
  category?: 'ALGO' | 'BRAND' | 'OPS';
}

interface DocSummary {
  id: string;
  name: string;
  sizeBytes: number;
  excerpt?: string;
  by?: string;
  at: string;
}

interface DocDetail {
  id?: string;
  name: string;
  content: string;
  sizeBytes?: number;
  by?: string;
  at?: string;
}

type NodeKind = '规则' | '黑名单' | '热梗' | '原文档';

interface GraphNode {
  id: string;
  label: string;
  kind: NodeKind;
  summary?: string;
  meta?: string;
}

interface GraphEdge {
  from: string;
  to: string;
  label: string;
}

interface ApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt?: string | null;
}

interface QaLogItem {
  id?: string;
  question: string;
  answer: string;
  hits: number;
  elapsedMs?: number;
  by?: string;
  at: string;
}

const fmtDate = (iso?: string) => (iso ? String(iso).slice(0, 16).replace('T', ' ') : '');

const NODE_STYLE: Record<
  NodeKind,
  { fill: string; stroke: string; ink: string; cls: string; col: number }
> = {
  原文档: { fill: 'rgba(206, 232, 255, 0.82)', stroke: '#5fa3eb', ink: '#1e4e8c', cls: 'is-doc', col: 0 },
  规则: { fill: 'rgba(218, 212, 255, 0.82)', stroke: '#8c7ce8', ink: '#4638a8', cls: 'is-rule', col: 1 },
  黑名单: { fill: 'rgba(255, 214, 194, 0.82)', stroke: '#e88b5a', ink: '#9e3f16', cls: 'is-guard', col: 2 },
  热梗: { fill: 'rgba(196, 240, 224, 0.84)', stroke: '#48b88d', ink: '#14664a', cls: 'is-meme', col: 2 },
};

const NODE_KINDS: NodeKind[] = ['原文档', '规则', '黑名单', '热梗'];

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

export default function KnowledgeServices({
  service,
  canEdit,
  uploadSignal,
  createKeySignal,
  onPromoteRule,
  onAskPrefill,
}: {
  service: KnowledgeServiceKey;
  canEdit: boolean;
  uploadSignal: number;
  createKeySignal: number;
  onPromoteRule: (draft: RulePrefill) => void;
  onAskPrefill: (question: string) => void;
}) {
  if (service === 'documents') {
    return (
      <DocumentsPanel
        canEdit={canEdit}
        uploadSignal={uploadSignal}
        onPromoteRule={onPromoteRule}
      />
    );
  }
  if (service === 'graph') {
    return <GraphPanel onAskPrefill={onAskPrefill} />;
  }
  if (service === 'api') {
    return <ApiPanel canEdit={canEdit} createKeySignal={createKeySignal} />;
  }
  return (
    <QaLogsPanel
      canEdit={canEdit}
      onAskPrefill={onAskPrefill}
      onPromoteRule={onPromoteRule}
    />
  );
}

/* ==========================================================================
   1. 原文档（半透明玻璃分栏：左侧检索/上传列表 + 右侧全文阅读 & 一键转规则）
   ========================================================================== */
function DocumentsPanel({
  canEdit,
  uploadSignal,
  onPromoteRule,
}: {
  canEdit: boolean;
  uploadSignal: number;
  onPromoteRule: (draft: RulePrefill) => void;
}) {
  const { client, notify } = useWorkspace();
  const cache = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const lastSignal = useRef(uploadSignal);
  const [q, setQ] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);

  const docs = useQuery({
    queryKey: [client.id, 'kdocs'],
    queryFn: () => request<DocSummary[]>(`/clients/${client.id}/knowledge/documents`),
  });

  const filtered = useMemo(() => {
    const list = docs.data ?? [];
    const term = q.trim().toLowerCase();
    if (!term) return list;
    return list.filter(
      (d) =>
        d.name.toLowerCase().includes(term) ||
        (d.excerpt ?? '').toLowerCase().includes(term) ||
        (d.by ?? '').toLowerCase().includes(term),
    );
  }, [docs.data, q]);

  const activeId = useMemo(() => {
    if (selectedId && filtered.some((d) => d.id === selectedId)) return selectedId;
    return filtered[0]?.id ?? null;
  }, [filtered, selectedId]);

  const activeSummary = filtered.find((d) => d.id === activeId) ?? null;

  const detail = useQuery({
    queryKey: [client.id, 'kdoc-detail', activeId],
    queryFn: () => request<DocDetail>(`/clients/${client.id}/knowledge/documents/${activeId}`),
    enabled: !!activeId,
  });

  useEffect(() => {
    if (uploadSignal > lastSignal.current) {
      lastSignal.current = uploadSignal;
      fileRef.current?.click();
    }
  }, [uploadSignal]);

  const uploadFile = async (f: File | undefined) => {
    if (!f) return;
    if (!/\.(txt|md)$/i.test(f.name) && !f.type.startsWith('text/')) {
      notify('当前仅支持上传 .txt 或 .md 文本文档，请将 PDF/Word 内容复制为文本后再上传。');
      return;
    }
    const text = (await f.text()).trim();
    if (!text) return notify('文档内容为空，请检查后重试。');
    setUploading(true);
    try {
      const created = await post<{ id: string }>(`/clients/${client.id}/knowledge/documents`, {
        name: f.name.replace(/\.[^.]+$/, '').slice(0, 100),
        content: text.slice(0, 10000),
      });
      await Promise.all([
        cache.invalidateQueries({ queryKey: [client.id, 'kdocs'] }),
        cache.invalidateQueries({ queryKey: [client.id, 'kgraph'] }),
      ]);
      setSelectedId(created.id);
      notify(`「${f.name}」已入库，可在右侧预览或一键转为创作规则`);
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setUploading(false);
    }
  };

  const removeDoc = async (doc: DocSummary) => {
    try {
      await del(`/clients/${client.id}/knowledge/documents/${doc.id}`);
      await Promise.all([
        cache.invalidateQueries({ queryKey: [client.id, 'kdocs'] }),
        cache.invalidateQueries({ queryKey: [client.id, 'kgraph'] }),
      ]);
      if (selectedId === doc.id) setSelectedId(null);
      notify(`已删除原文档「${doc.name}」`);
    } catch (e) {
      notify(friendlyError(e));
    }
  };

  const totalChars = (docs.data ?? []).reduce((acc, d) => acc + Math.max(0, d.sizeBytes), 0);

  return (
    <section className="ks-shell" aria-label="原文档管理">
      <input
        ref={fileRef}
        type="file"
        hidden
        accept=".txt,.md,text/plain,text/markdown"
        onChange={(e) => {
          void uploadFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="ks-glass ks-bar">
        <div className="ks-bar-left">
          <label className="ks-search">
            <Search size={14} aria-hidden="true" />
            <input
              value={q}
              placeholder="搜索文档名称、正文摘要或上传人"
              aria-label="搜索原文档"
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
        </div>
        <div className="ks-bar-right">
          <span className="ks-meta">
            <b>{(docs.data ?? []).length}</b> 份原文档
            <span aria-hidden="true">·</span>
            累计 <b>{totalChars.toLocaleString()}</b> 字
          </span>
        </div>
      </div>

      {!docs.isPending && !(docs.data ?? []).length ? (
        <div className="ks-empty">
          <FileText size={26} strokeWidth={1.6} aria-hidden="true" />
          <b>还没有上传原文档</b>
          <p>上传品牌手册、商品参数表或平台审核规范（.txt / .md），可随时在线阅读并一键转为生效的创作规则。</p>
          {canEdit && (
            <button
              type="button"
              className="ks-btn is-primary"
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={13} aria-hidden="true" />
              上传第一份文档
            </button>
          )}
        </div>
      ) : (
        <div className="ks-docs-grid">
          <div className="ks-glass ks-doc-list-panel">
            {canEdit && (
              <div
                className={`ks-doc-drop${dragOver ? ' is-over' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => fileRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  void uploadFile(e.dataTransfer.files?.[0]);
                }}
              >
                <span>{uploading ? '正在入库…' : '拖入或点击上传 .txt / .md 文档'}</span>
                <Upload size={14} aria-hidden="true" />
              </div>
            )}

            <ul className="ks-doc-rows" aria-label="文档列表">
              {filtered.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    className={`ks-doc-row${d.id === activeId ? ' is-active' : ''}`}
                    aria-current={d.id === activeId ? 'true' : undefined}
                    onClick={() => setSelectedId(d.id)}
                  >
                    <span className="ks-doc-row-top">
                      <FileText size={14} aria-hidden="true" />
                      <span className="ks-doc-title" title={d.name}>
                        {d.name}
                      </span>
                    </span>
                    {d.excerpt && <span className="ks-doc-excerpt">{d.excerpt}</span>}
                    <span className="ks-meta">
                      <span>{Math.max(1, Math.round(d.sizeBytes))} 字</span>
                      {d.by && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{d.by}</span>
                        </>
                      )}
                      {d.at && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{fmtDate(d.at).slice(5, 10)}</span>
                        </>
                      )}
                    </span>
                  </button>
                </li>
              ))}
              {!docs.isPending && filtered.length === 0 && (
                <li style={{ padding: '24px 12px', textAlign: 'center', fontSize: 12.5, color: 'var(--design-text-muted)' }}>
                  没有找到包含「{q}」的原文档
                </li>
              )}
            </ul>
          </div>

          <div className="ks-glass ks-doc-reader">
            {activeSummary ? (
              <>
                <div className="ks-reader-head">
                  <div>
                    <h2>{detail.data?.name ?? activeSummary.name}</h2>
                    <div className="ks-meta">
                      <span>{Math.max(1, Math.round(activeSummary.sizeBytes))} 字</span>
                      {activeSummary.by && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>上传人 {activeSummary.by}</span>
                        </>
                      )}
                      {activeSummary.at && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{fmtDate(activeSummary.at)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="ks-reader-ops">
                    {canEdit && (
                      <button
                        type="button"
                        className="ks-btn is-primary"
                        disabled={!detail.data?.content}
                        onClick={() => {
                          if (!detail.data) return;
                          const name = detail.data.name.replace(/\.(md|txt)$/i, '');
                          const cat = /千川|审核|算法/.test(name)
                            ? 'ALGO'
                            : /品牌|手册|防串/.test(name)
                              ? 'BRAND'
                              : 'OPS';
                          onPromoteRule({ name, content: detail.data.content, category: cat });
                        }}
                      >
                        <Sparkles size={13} aria-hidden="true" />
                        一键转为创作规则
                      </button>
                    )}
                    <button
                      type="button"
                      className="ks-btn"
                      disabled={!detail.data?.content}
                      onClick={() => {
                        if (!detail.data?.content) return;
                        void navigator.clipboard
                          .writeText(detail.data.content)
                          .then(() => notify('已复制文档正文'))
                          .catch(() => notify('复制失败，请手动选中文本复制'));
                      }}
                    >
                      <Copy size={13} aria-hidden="true" />
                      复制正文
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        className="ks-btn is-danger ks-icon-btn"
                        aria-label={`删除 ${activeSummary.name}`}
                        title="删除文档"
                        onClick={() => void removeDoc(activeSummary)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
                <pre className="ks-reader-body">
                  {detail.isPending
                    ? '正在读取文档正文…'
                    : detail.isError
                      ? friendlyError(detail.error)
                      : detail.data?.content || '该文档暂无正文内容'}
                </pre>
              </>
            ) : (
              <div className="ks-empty" style={{ flex: 1, border: 0, background: 'transparent' }}>
                <b>选择左侧文档开始预览</b>
                <p>支持查看全文、复制内容或一键转化为创作规则。</p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/* ==========================================================================
   2. 知识图谱（可视化 SVG 关系画布 ⇄ 结构化关联列表双视图）
   ========================================================================== */
function GraphPanel({ onAskPrefill }: { onAskPrefill: (question: string) => void }) {
  const { client } = useWorkspace();
  const [viewMode, setViewMode] = useState<'canvas' | 'list'>('canvas');
  const [kindFilter, setKindFilter] = useState<NodeKind | 'all'>('all');
  const [q, setQ] = useState('');
  const [focusId, setFocusId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  const graph = useQuery({
    queryKey: [client.id, 'kgraph'],
    queryFn: () =>
      request<{ nodes: GraphNode[]; edges: GraphEdge[] }>(`/clients/${client.id}/knowledge/graph`),
  });

  const allNodes = graph.data?.nodes ?? [];
  const allEdges = graph.data?.edges ?? [];

  const visibleNodes = useMemo(() => {
    const term = q.trim().toLowerCase();
    return allNodes.filter((n) => {
      if (kindFilter !== 'all' && n.kind !== kindFilter) return false;
      if (term && !`${n.label} ${n.summary ?? ''} ${n.kind}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [allNodes, kindFilter, q]);

  const visibleIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const visibleEdges = useMemo(
    () => allEdges.filter((e) => visibleIds.has(e.from) && visibleIds.has(e.to)),
    [allEdges, visibleIds],
  );

  // 确定性三列分层布局：左列=原文档、中列=创作规则、右列=黑名单+热梗
  const layout = useMemo(() => {
    const columns: GraphNode[][] = [[], [], []];
    for (const n of visibleNodes) {
      const colIdx = NODE_STYLE[n.kind]?.col ?? 1;
      columns[colIdx].push(n);
    }
    const width = 820;
    const colX = [122, 410, 698];
    const maxRows = Math.max(1, ...columns.map((c) => c.length));
    const height = Math.max(420, maxRows * 74 + 68);
    const pos = new Map<string, { x: number; y: number }>();

    columns.forEach((colNodes, cIdx) => {
      const count = colNodes.length;
      if (!count) return;
      const step = (height - 76) / Math.max(1, count);
      colNodes.forEach((n, rIdx) => {
        const offsetX = count > 4 ? (rIdx % 2 === 0 ? -12 : 12) : 0;
        pos.set(n.id, {
          x: colX[cIdx] + offsetX,
          y: 44 + step * (rIdx + 0.5),
        });
      });
    });

    return { width, height, pos };
  }, [visibleNodes]);

  const activeFocusId = focusId && visibleIds.has(focusId) ? focusId : visibleNodes[0]?.id ?? null;
  const focusedNode = visibleNodes.find((n) => n.id === activeFocusId) ?? null;

  const neighborIds = useMemo(() => {
    const s = new Set<string>();
    if (!activeFocusId) return s;
    s.add(activeFocusId);
    for (const e of visibleEdges) {
      if (e.from === activeFocusId) s.add(e.to);
      if (e.to === activeFocusId) s.add(e.from);
    }
    return s;
  }, [activeFocusId, visibleEdges]);

  const focusedRelations = useMemo(() => {
    if (!activeFocusId) return [];
    const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
    return visibleEdges
      .filter((e) => e.from === activeFocusId || e.to === activeFocusId)
      .map((e) => {
        const outgoing = e.from === activeFocusId;
        const other = nodeMap.get(outgoing ? e.to : e.from);
        return {
          key: `${e.from}-${e.to}-${e.label}`,
          direction: outgoing ? `输出 · ${e.label}` : `来自 · ${e.label}`,
          other,
        };
      });
  }, [activeFocusId, allNodes, visibleEdges]);

  const nodeMap = useMemo(() => new Map(allNodes.map((n) => [n.id, n])), [allNodes]);

  return (
    <section className="ks-shell" aria-label="知识图谱">
      <div className="ks-glass ks-bar">
        <div className="ks-bar-left">
          <div className="ks-seg" role="tablist" aria-label="按节点类型筛选">
            <button
              type="button"
              role="tab"
              aria-selected={kindFilter === 'all'}
              className={kindFilter === 'all' ? 'is-active' : ''}
              onClick={() => setKindFilter('all')}
            >
              全部 ({allNodes.length})
            </button>
            {NODE_KINDS.map((k) => {
              const cnt = allNodes.filter((n) => n.kind === k).length;
              return (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={kindFilter === k}
                  className={kindFilter === k ? 'is-active' : ''}
                  onClick={() => setKindFilter(k)}
                >
                  {k} ({cnt})
                </button>
              );
            })}
          </div>
          <label className="ks-search">
            <Search size={14} aria-hidden="true" />
            <input
              value={q}
              placeholder="搜索节点或规则关键词"
              aria-label="搜索图谱节点"
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
        </div>

        <div className="ks-bar-right">
          <span className="ks-meta">
            <b>{visibleNodes.length}</b> 节点
            <span aria-hidden="true">·</span>
            <b>{visibleEdges.length}</b> 条关联
          </span>
          <div className="ks-seg" role="tablist" aria-label="图谱视图切换">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'canvas'}
              className={viewMode === 'canvas' ? 'is-active' : ''}
              onClick={() => setViewMode('canvas')}
            >
              <GitBranch size={13} aria-hidden="true" />
              关系图谱
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              className={viewMode === 'list' ? 'is-active' : ''}
              onClick={() => setViewMode('list')}
            >
              <List size={13} aria-hidden="true" />
              关联列表
            </button>
          </div>
        </div>
      </div>

      {graph.isPending ? (
        <div className="ks-empty">
          <b>正在构建知识关联图谱…</b>
        </div>
      ) : allNodes.length === 0 ? (
        <div className="ks-empty">
          <GitBranch size={26} strokeWidth={1.6} aria-hidden="true" />
          <b>还没有可关联的知识节点</b>
          <p>上传原文档或新增创作规则、防串牌黑名单与运营热梗后，系统会自动梳理它们之间的引用与约束关系。</p>
        </div>
      ) : viewMode === 'canvas' ? (
        <div className="ks-graph-wrap">
          <div className="ks-glass ks-graph-stage">
            <div className="ks-graph-legend">
              <div className="ks-legend-items">
                <span className="ks-legend-item">
                  <i className="ks-swatch is-doc" />
                  原文档（左）
                </span>
                <span className="ks-legend-item">
                  <i className="ks-swatch is-rule" />
                  创作规则（中）
                </span>
                <span className="ks-legend-item">
                  <i className="ks-swatch is-guard" />
                  防串牌黑名单（右）
                </span>
                <span className="ks-legend-item">
                  <i className="ks-swatch is-meme" />
                  运营热梗（右）
                </span>
              </div>
              <div className="ks-graph-zoom">
                <button
                  type="button"
                  className="ks-btn ks-icon-btn"
                  aria-label="缩小画布"
                  title="缩小"
                  onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.12).toFixed(2)))}
                >
                  <ZoomOut size={13} aria-hidden="true" />
                </button>
                <span className="ks-meta" style={{ minWidth: 42, justifyContent: 'center' }}>
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  className="ks-btn ks-icon-btn"
                  aria-label="放大画布"
                  title="放大"
                  onClick={() => setZoom((z) => Math.min(1.45, +(z + 0.12).toFixed(2)))}
                >
                  <ZoomIn size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="ks-btn ks-icon-btn"
                  aria-label="重置视图"
                  title="重置缩放"
                  onClick={() => setZoom(1)}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="ks-svg-box">
              {visibleNodes.length === 0 ? (
                <div className="ks-empty" style={{ border: 0, background: 'transparent', minHeight: 380 }}>
                  <b>当前筛选条件下没有匹配节点</b>
                  <button
                    type="button"
                    className="ks-btn"
                    onClick={() => {
                      setKindFilter('all');
                      setQ('');
                    }}
                  >
                    清空筛选
                  </button>
                </div>
              ) : (
                <svg
                  className="ks-svg"
                  viewBox={`0 0 ${layout.width} ${layout.height}`}
                  role="img"
                  aria-label="知识图谱节点关系画布"
                >
                  <g
                    transform={`translate(${(layout.width * (1 - zoom)) / 2}, ${(layout.height * (1 - zoom)) / 2}) scale(${zoom})`}
                  >
                    {visibleEdges.map((e, idx) => {
                      const p1 = layout.pos.get(e.from);
                      const p2 = layout.pos.get(e.to);
                      if (!p1 || !p2) return null;
                      const isFocus = e.from === activeFocusId || e.to === activeFocusId;
                      const isDim = !!activeFocusId && !isFocus;
                      const cx = (p1.x + p2.x) / 2;
                      const cy = (p1.y + p2.y) / 2 - (p1.y === p2.y ? 18 : 0);
                      const d = `M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}`;
                      return (
                        <g key={`${e.from}-${e.to}-${idx}`}>
                          <path
                            d={d}
                            className={`ks-edge-path${isFocus ? ' is-focus' : ''}${isDim ? ' is-dim' : ''}`}
                          />
                          {isFocus && (
                            <text
                              x={cx}
                              y={cy - 5}
                              textAnchor="middle"
                              className="ks-edge-lbl"
                            >
                              {e.label}
                            </text>
                          )}
                        </g>
                      );
                    })}

                    {visibleNodes.map((n) => {
                      const pt = layout.pos.get(n.id);
                      if (!pt) return null;
                      const st = NODE_STYLE[n.kind] ?? NODE_STYLE['规则'];
                      const isSelected = n.id === activeFocusId;
                      const isDim = !!activeFocusId && !neighborIds.has(n.id);
                      const w = 166;
                      const h = 44;
                      return (
                        <g
                          key={n.id}
                          transform={`translate(${pt.x - w / 2}, ${pt.y - h / 2})`}
                          className={`ks-node-g${isSelected ? ' is-selected' : ''}${isDim ? ' is-dim' : ''}`}
                          tabIndex={0}
                          role="button"
                          aria-label={`${n.kind}：${n.label}`}
                          onClick={() => setFocusId(n.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setFocusId(n.id);
                            }
                          }}
                        >
                          <rect
                            className="ks-node-rect"
                            width={w}
                            height={h}
                            rx={11}
                            fill={st.fill}
                            stroke={isSelected ? '#111827' : st.stroke}
                            strokeWidth={isSelected ? 2 : 1.15}
                          />
                          <text
                            x={12}
                            y={17}
                            fontSize={10}
                            fontWeight={600}
                            fill={st.ink}
                            opacity={0.85}
                          >
                            {n.kind}
                          </text>
                          <text x={12} y={33} fontSize={12} fontWeight={600} fill="#0f172a">
                            {clip(n.label, 12)}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                </svg>
              )}
            </div>
          </div>

          <aside className="ks-glass ks-inspector" aria-label="节点详情">
            {focusedNode ? (
              <>
                <span className={`ks-inspector-kicker ks-kind-text ${NODE_STYLE[focusedNode.kind].cls}`}>
                  {focusedNode.kind}
                  {focusedNode.meta ? ` · ${focusedNode.meta}` : ''}
                </span>
                <h3>{focusedNode.label}</h3>
                <p className="ks-inspector-desc">
                  {focusedNode.summary || '该节点已接入当前客户空间的知识检索链路。'}
                </p>
                <div>
                  <button
                    type="button"
                    className="ks-btn"
                    onClick={() => onAskPrefill(`请说明「${focusedNode.label}」在视频脚本和千川投放时的具体要求`)}
                  >
                    <MessageSquare size={13} aria-hidden="true" />
                    向 AI 追问此节点
                  </button>
                </div>
                <div className="ks-rel-list">
                  <span className="ks-meta">
                    直接关联 <b>{focusedRelations.length}</b> 条
                  </span>
                  {focusedRelations.length > 0 ? (
                    focusedRelations.map((rel) => (
                      <button
                        key={rel.key}
                        type="button"
                        className="ks-rel-item"
                        onClick={() => rel.other && setFocusId(rel.other.id)}
                      >
                        <small>{rel.direction}</small>
                        <b>{rel.other?.label ?? '未知节点'}</b>
                      </button>
                    ))
                  ) : (
                    <span className="ks-meta">暂无跨类别连线，新增关联规则后会自动建立链路。</span>
                  )}
                </div>
              </>
            ) : (
              <span className="ks-meta">点击画布中任意节点查看关联详情</span>
            )}
          </aside>
        </div>
      ) : (
        <div className="ks-glass ks-table-wrap">
          {visibleEdges.length === 0 ? (
            <div className="ks-empty" style={{ border: 0, background: 'transparent' }}>
              <b>当前筛选下暂无关联链路</b>
              <p>可切换为「全部」节点类型，或切回「关系图谱」查看全部独立知识节点。</p>
            </div>
          ) : (
            <table className="ks-table">
              <thead>
                <tr>
                  <th>源节点</th>
                  <th>源类型</th>
                  <th>关联关系</th>
                  <th>目标节点</th>
                  <th>目标类型</th>
                  <th style={{ textAlign: 'right' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {visibleEdges.map((e, idx) => {
                  const src = nodeMap.get(e.from);
                  const dst = nodeMap.get(e.to);
                  return (
                    <tr key={`${e.from}-${e.to}-${idx}`}>
                      <td>
                        <button
                          type="button"
                          className="ks-node-link"
                          onClick={() => {
                            setFocusId(e.from);
                            setViewMode('canvas');
                          }}
                        >
                          {src?.label ?? e.from}
                        </button>
                      </td>
                      <td>
                        <span className={`ks-kind-text ${src ? NODE_STYLE[src.kind].cls : ''}`}>
                          {src?.kind ?? '-'}
                        </span>
                      </td>
                      <td style={{ color: 'var(--ink-secondary)' }}>{e.label}</td>
                      <td>
                        <button
                          type="button"
                          className="ks-node-link"
                          onClick={() => {
                            setFocusId(e.to);
                            setViewMode('canvas');
                          }}
                        >
                          {dst?.label ?? e.to}
                        </button>
                      </td>
                      <td>
                        <span className={`ks-kind-text ${dst ? NODE_STYLE[dst.kind].cls : ''}`}>
                          {dst?.kind ?? '-'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="ks-btn"
                          onClick={() => {
                            setFocusId(e.from);
                            setViewMode('canvas');
                          }}
                        >
                          画布定位
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}

/* ==========================================================================
   3. 接口服务（密钥管理 + 快速接入代码片段 + 真实在线接口调试台）
   ========================================================================== */
type PlaygroundEndpoint = 'ask' | 'documents' | 'graph';

const PLAYGROUND_ENDPOINTS: Record<
  PlaygroundEndpoint,
  { label: string; method: 'GET' | 'POST'; path: (cid: string) => string; defaultBody: string }
> = {
  ask: {
    label: '知识库 AI 检索问答',
    method: 'POST',
    path: (cid) => `/api/clients/${cid}/knowledge/ask`,
    defaultBody: JSON.stringify({ question: 'Air Force 1 在千川投放里有哪些合规禁忌？' }, null, 2),
  },
  documents: {
    label: '获取原文档列表',
    method: 'GET',
    path: (cid) => `/api/clients/${cid}/knowledge/documents`,
    defaultBody: '',
  },
  graph: {
    label: '获取知识图谱结构',
    method: 'GET',
    path: (cid) => `/api/clients/${cid}/knowledge/graph`,
    defaultBody: '',
  },
};

function ApiPanel({
  canEdit,
  createKeySignal,
}: {
  canEdit: boolean;
  createKeySignal: number;
}) {
  const { client, notify } = useWorkspace();
  const cache = useQueryClient();
  const lastSignal = useRef(createKeySignal);
  const [keyStep, setKeyStep] = useState<null | 'name' | { key: string; note: string }>(null);
  const [lang, setLang] = useState<'curl' | 'js'>('curl');
  const [ep, setEp] = useState<PlaygroundEndpoint>('ask');
  const [selectedKeyPrefix, setSelectedKeyPrefix] = useState('');
  const [bodyText, setBodyText] = useState(PLAYGROUND_ENDPOINTS.ask.defaultBody);
  const [testing, setTesting] = useState(false);
  const [resp, setResp] = useState<{ ok: boolean; status: number; elapsedMs: number; text: string } | null>(null);

  const keys = useQuery({
    queryKey: [client.id, 'api-keys'],
    queryFn: () => request<ApiKeyItem[]>(`/clients/${client.id}/knowledge/api-keys`),
  });

  useEffect(() => {
    if (createKeySignal > lastSignal.current) {
      lastSignal.current = createKeySignal;
      setKeyStep('name');
    }
  }, [createKeySignal]);

  const activePrefix = selectedKeyPrefix || keys.data?.[0]?.prefix || 'gy_live_your_key';
  const currentEp = PLAYGROUND_ENDPOINTS[ep];
  const fullUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${currentEp.path(client.id)}`
      : currentEp.path(client.id);

  const snippet = useMemo(() => {
    if (lang === 'curl') {
      if (currentEp.method === 'GET') {
        return `curl -X GET "${fullUrl}" \\\n  -H "X-KB-API-Key: ${activePrefix}..."`;
      }
      const compactBody = bodyText.replace(/\s+/g, ' ').trim() || '{"question":"合规检查"}';
      return `curl -X POST "${fullUrl}" \\\n  -H "Content-Type: application/json" \\\n  -H "X-KB-API-Key: ${activePrefix}..." \\\n  -d '${compactBody}'`;
    }
    if (currentEp.method === 'GET') {
      return `const res = await fetch("${fullUrl}", {\n  headers: { "X-KB-API-Key": "${activePrefix}..." }\n});\nconst data = await res.json();`;
    }
    return `const res = await fetch("${fullUrl}", {\n  method: "POST",\n  headers: {\n    "Content-Type": "application/json",\n    "X-KB-API-Key": "${activePrefix}..."\n  },\n  body: JSON.stringify(${bodyText.trim() || '{ question: "合规检查" }'})\n});\nconst data = await res.json();`;
  }, [lang, currentEp.method, fullUrl, activePrefix, bodyText]);

  const runTest = async () => {
    setTesting(true);
    const t0 = performance.now();
    try {
      let parsedBody: unknown = undefined;
      if (currentEp.method === 'POST') {
        try {
          parsedBody = JSON.parse(bodyText);
        } catch {
          notify('请求体不是合法 JSON，请检查括号与引号格式后重试。');
          setTesting(false);
          return;
        }
      }
      const res = await fetch(currentEp.path(client.id), {
        method: currentEp.method,
        credentials: 'same-origin',
        headers: {
          ...(currentEp.method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
          ...(activePrefix ? { 'X-KB-API-Key': activePrefix } : {}),
        },
        body: currentEp.method === 'POST' ? JSON.stringify(parsedBody) : undefined,
      });
      const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
      const raw = await res.text();
      let formatted = raw;
      try {
        formatted = JSON.stringify(JSON.parse(raw), null, 2);
      } catch {
        /* 保持纯文本 */
      }
      setResp({ ok: res.ok, status: res.status, elapsedMs, text: formatted });
      if (ep === 'ask' && res.ok) {
        await Promise.all([
          cache.invalidateQueries({ queryKey: [client.id, 'qa-logs'] }),
          cache.invalidateQueries({ queryKey: [client.id, 'api-keys'] }),
        ]);
      }
    } catch (e) {
      setResp({
        ok: false,
        status: 0,
        elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
        text: friendlyError(e),
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <section className="ks-shell" aria-label="知识库接口服务">
      <div className="ks-api-grid">
        <div className="ks-api-col">
          <div className="ks-glass ks-panel-body">
            <div className="ks-sec-head">
              <h2>API 密钥</h2>
              <span className="ks-meta">
                <b>{(keys.data ?? []).length}</b> 个有效密钥
              </span>
            </div>

            {(keys.data ?? []).length > 0 ? (
              <ul className="ks-key-list">
                {(keys.data ?? []).map((k) => (
                  <li key={k.id} className="ks-key-row">
                    <div className="ks-key-info">
                      <b>{k.name}</b>
                      <span className="ks-meta">
                        <code>{k.prefix}…</code>
                        <span aria-hidden="true">·</span>
                        <span>创建于 {fmtDate(k.createdAt).slice(5, 10)}</span>
                        {k.lastUsedAt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>最近调用 {fmtDate(k.lastUsedAt).slice(5, 16)}</span>
                          </>
                        )}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="ks-btn"
                        onClick={() => {
                          setSelectedKeyPrefix(k.prefix);
                          notify(`已在右侧调试台选用「${k.name}」`);
                        }}
                      >
                        用于调试
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          className="ks-btn is-danger ks-icon-btn"
                          aria-label={`撤销密钥 ${k.name}`}
                          title="撤销密钥"
                          onClick={async () => {
                            try {
                              await del(`/clients/${client.id}/knowledge/api-keys/${k.id}`);
                              await cache.invalidateQueries({ queryKey: [client.id, 'api-keys'] });
                              notify(`已撤销密钥「${k.name}」`);
                            } catch (e) {
                              notify(friendlyError(e));
                            }
                          }}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="ks-empty" style={{ padding: '26px 14px' }}>
                <KeyRound size={22} strokeWidth={1.6} aria-hidden="true" />
                <b>还没有创建 API 密钥</b>
                <p>创建后可将品牌知识库接入飞书机器人、投放系统或内部脚本；完整密钥仅在签发瞬间显示一次。</p>
                {canEdit && (
                  <button
                    type="button"
                    className="ks-btn is-primary"
                    onClick={() => setKeyStep('name')}
                  >
                    <Plus size={13} aria-hidden="true" />
                    新建 API 密钥
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="ks-glass ks-panel-body">
            <div className="ks-sec-head">
              <h2>快速接入代码</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div className="ks-seg" role="tablist" aria-label="代码语言">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={lang === 'curl'}
                    className={lang === 'curl' ? 'is-active' : ''}
                    onClick={() => setLang('curl')}
                  >
                    cURL
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={lang === 'js'}
                    className={lang === 'js' ? 'is-active' : ''}
                    onClick={() => setLang('js')}
                  >
                    JavaScript
                  </button>
                </div>
                <button
                  type="button"
                  className="ks-btn"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(snippet)
                      .then(() => notify('已复制接入代码'))
                      .catch(() => notify('复制失败，请手动选中复制'))
                  }
                >
                  <Copy size={12} aria-hidden="true" />
                  复制
                </button>
              </div>
            </div>
            <pre className="ks-code">{snippet}</pre>
          </div>
        </div>

        <div className="ks-glass ks-panel-body">
          <div className="ks-sec-head">
            <h2>在线接口调试台</h2>
            <button
              type="button"
              className="ks-btn is-primary"
              disabled={testing}
              onClick={() => void runTest()}
            >
              <Play size={12} aria-hidden="true" />
              {testing ? '请求中…' : '发送测试请求'}
            </button>
          </div>

          <div className="ks-form-grid">
            <label className="ks-field">
              <span>选择调试接口</span>
              <GySelect
                className="gy-input"
                value={ep}
                onChange={(e) => {
                  const next = e.target.value as PlaygroundEndpoint;
                  setEp(next);
                  setBodyText(PLAYGROUND_ENDPOINTS[next].defaultBody);
                  setResp(null);
                }}
              >
                {(Object.keys(PLAYGROUND_ENDPOINTS) as PlaygroundEndpoint[]).map((k) => (
                  <option key={k} value={k}>
                    {PLAYGROUND_ENDPOINTS[k].label}
                  </option>
                ))}
              </GySelect>
            </label>

            <label className="ks-field">
              <span>鉴权密钥标识（X-KB-API-Key）</span>
              <input
                value={activePrefix}
                onChange={(e) => setSelectedKeyPrefix(e.target.value)}
                placeholder="输入或从左侧选用密钥前缀"
              />
            </label>
          </div>

          <div className="ks-endpoint-line">
            <span className={`ks-method ${currentEp.method === 'GET' ? 'is-get' : 'is-post'}`}>
              {currentEp.method}
            </span>
            <span>{currentEp.path(client.id)}</span>
          </div>

          {currentEp.method === 'POST' && (
            <label className="ks-field">
              <span>请求体（JSON）</span>
              <textarea
                rows={4}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
              />
            </label>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="ks-resp-head">
              <span>实时返回结果</span>
              {resp && (
                <span>
                  <span className={resp.ok ? 'ks-status-ok' : 'ks-status-err'}>
                    HTTP {resp.status || 'ERR'}
                  </span>
                  {' · '}
                  {resp.elapsedMs} ms
                </span>
              )}
            </div>
            <pre className="ks-code" style={{ maxHeight: 300 }}>
              {resp
                ? resp.text
                : '// 点击右上角「发送测试请求」，即可调用当前客户空间的真实知识库接口并查看返回 JSON。'}
            </pre>
          </div>
        </div>
      </div>

      {keyStep === 'name' && (
        <ApiKeyNameDialog
          onClose={() => setKeyStep(null)}
          onCreate={async (name) => {
            const r = await post<{ key: string; note: string }>(
              `/clients/${client.id}/knowledge/api-keys`,
              { name },
            );
            await cache.invalidateQueries({ queryKey: [client.id, 'api-keys'] });
            setKeyStep(r);
          }}
        />
      )}

      {keyStep && keyStep !== 'name' && (
        <Dialog
          title="新的 API 密钥"
          onClose={() => setKeyStep(null)}
          width={480}
          footer={
            <>
              <span style={{ flex: 1 }} />
              <Btn
                onClick={() =>
                  void navigator.clipboard
                    .writeText(keyStep.key)
                    .then(() => notify('已复制密钥'))
                    .catch(() => notify('复制失败，请手动选中复制'))
                }
              >
                复制
              </Btn>
              <Btn variant="primary" onClick={() => setKeyStep(null)}>
                我已保存
              </Btn>
            </>
          }
        >
          <p className="gy-muted">{keyStep.note}</p>
          <code
            className="gy-keyshow"
            onFocus={(e) => window.getSelection()?.selectAllChildren(e.currentTarget)}
            tabIndex={0}
          >
            {keyStep.key}
          </code>
        </Dialog>
      )}
    </section>
  );
}

/* ==========================================================================
   4. 问答记录（检索筛选 + 磨砂问答卡 + 再次追问 / 复制 / 沉淀为规则）
   ========================================================================== */
function QaLogsPanel({
  canEdit,
  onAskPrefill,
  onPromoteRule,
}: {
  canEdit: boolean;
  onAskPrefill: (question: string) => void;
  onPromoteRule: (draft: RulePrefill) => void;
}) {
  const { client, notify } = useWorkspace();
  const [q, setQ] = useState('');
  const [hitFilter, setHitFilter] = useState<'all' | 'high'>('all');

  const logs = useQuery({
    queryKey: [client.id, 'qa-logs'],
    queryFn: () => request<QaLogItem[]>(`/clients/${client.id}/knowledge/qa-logs`),
  });

  const filtered = useMemo(() => {
    const list = logs.data ?? [];
    const term = q.trim().toLowerCase();
    return list.filter((item) => {
      if (hitFilter === 'high' && item.hits < 2) return false;
      if (term && !`${item.question} ${item.answer} ${item.by ?? ''}`.toLowerCase().includes(term)) {
        return false;
      }
      return true;
    });
  }, [logs.data, q, hitFilter]);

  const totalHits = (logs.data ?? []).reduce((acc, l) => acc + (l.hits ?? 0), 0);

  return (
    <section className="ks-shell" aria-label="知识库问答记录">
      <div className="ks-glass ks-bar">
        <div className="ks-bar-left">
          <label className="ks-search">
            <Search size={14} aria-hidden="true" />
            <input
              value={q}
              placeholder="搜索历史提问、回复内容或提问人"
              aria-label="搜索问答记录"
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <div className="ks-seg" role="tablist" aria-label="按命中条数筛选">
            <button
              type="button"
              role="tab"
              aria-selected={hitFilter === 'all'}
              className={hitFilter === 'all' ? 'is-active' : ''}
              onClick={() => setHitFilter('all')}
            >
              全部 ({(logs.data ?? []).length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={hitFilter === 'high'}
              className={hitFilter === 'high' ? 'is-active' : ''}
              onClick={() => setHitFilter('high')}
            >
              高命中 ≥2 条
            </button>
          </div>
        </div>
        <div className="ks-bar-right">
          <span className="ks-meta">
            累计命中 <b>{totalHits}</b> 条知识引用
          </span>
        </div>
      </div>

      {!logs.isPending && (logs.data ?? []).length === 0 ? (
        <div className="ks-empty">
          <MessageSquare size={26} strokeWidth={1.6} aria-hidden="true" />
          <b>还没有问答记录</b>
          <p>点击右上角「AI 问答」咨询品牌禁词、平台规则或商品参数，每次检索结论都会沉淀在这里方便团队复用。</p>
          <button
            type="button"
            className="ks-btn is-primary"
            onClick={() => onAskPrefill('')}
          >
            <MessageSquare size={13} aria-hidden="true" />
            发起第一条提问
          </button>
        </div>
      ) : filtered.length === 0 && !logs.isPending ? (
        <div className="ks-empty">
          <b>当前筛选条件下没有匹配的问答记录</b>
          <button
            type="button"
            className="ks-btn"
            onClick={() => {
              setQ('');
              setHitFilter('all');
            }}
          >
            查看全部记录
          </button>
        </div>
      ) : (
        <div className="ks-qa-list">
          {filtered.map((item, idx) => (
            <article key={item.id ?? `${item.at}-${idx}`} className="ks-glass ks-qa-card">
              <div className="ks-qa-top">
                <h3 className="ks-qa-q">{item.question}</h3>
                <span className="ks-meta" style={{ flexShrink: 0 }}>
                  命中 <b>{item.hits}</b> 条
                  {typeof item.elapsedMs === 'number' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{item.elapsedMs} ms</span>
                    </>
                  )}
                </span>
              </div>
              <p className="ks-qa-a">{item.answer}</p>
              <div className="ks-qa-foot">
                <span className="ks-meta">
                  {item.by && (
                    <>
                      <span>{item.by}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>{fmtDate(item.at)}</span>
                </span>
                <div className="ks-qa-ops">
                  <button
                    type="button"
                    className="ks-btn"
                    onClick={() => onAskPrefill(item.question)}
                  >
                    <MessageSquare size={12} aria-hidden="true" />
                    再次追问
                  </button>
                  <button
                    type="button"
                    className="ks-btn"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(item.answer)
                        .then(() => notify('已复制回答内容'))
                        .catch(() => notify('复制失败，请手动选中复制'))
                    }
                  >
                    <Copy size={12} aria-hidden="true" />
                    复制回答
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      className="ks-btn is-primary"
                      onClick={() =>
                        onPromoteRule({
                          name: item.question.replace(/[？?]+$/, '').slice(0, 48),
                          content: `问题场景：${item.question}\n\n标准口径与规范：\n${item.answer}`,
                          category: 'OPS',
                        })
                      }
                    >
                      <Sparkles size={12} aria-hidden="true" />
                      沉淀为规则
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

/** 新建 API 密钥弹窗 */
function ApiKeyNameDialog({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async () => {
    if (!name.trim()) return;
    setBusy(true);
    setErr('');
    try {
      await onCreate(name.trim());
    } catch (e) {
      setErr(friendlyError(e));
      setBusy(false);
    }
  };
  return (
    <Dialog
      title="新建 API 密钥"
      onClose={onClose}
      width={420}
      footer={
        <>
          <span style={{ flex: 1 }} />
          <Btn onClick={onClose}>取消</Btn>
          <Btn variant="primary" busy={busy} disabled={!name.trim()} onClick={() => void submit()}>
            生成密钥
          </Btn>
        </>
      }
    >
      <label className="gy-field">
        <span>密钥名称</span>
        <input
          className="gy-input"
          autoFocus
          maxLength={60}
          placeholder="例如：投放系统对接 / 飞书机器人"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void submit()}
        />
      </label>
      {err && <p className="gy-err">{err}</p>}
    </Dialog>
  );
}
