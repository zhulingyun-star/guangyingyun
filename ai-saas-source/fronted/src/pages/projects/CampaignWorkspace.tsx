import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Film,
  Globe,
  Lock,
  PackagePlus,
  Plus,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { del, fileUrl, friendlyError, jobUrl, post, put } from '../../api';
import { useWorkspace } from '../../components/UI';
import { Btn, Dialog, Field, Notice } from '../../gy/ui';
import GySelect from '../../gy/Select';
import { useLibrary } from '../products/data';
import { reviewState, videoName, type VideoItem } from '../library/data';
import {
  CAMPAIGN_STATUS_LABEL,
  useCampaignDetail,
  useRefreshCampaigns,
  useSubTeams,
  type CampaignStatus,
} from './campaignData';
import { MODE_LABEL, projectPath, utc } from './data';
import './campaigns.css';

const clock = (s: number) => {
  const n = Math.max(0, Math.round(s));
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
};

const day = (iso?: string | null) => {
  const d = utc(iso);
  return d ? `${d.getMonth() + 1}月${d.getDate()}日` : '—';
};

const QUICK_MODES = [
  { key: 'remake', label: '复刻创作', flow: '选品 › 参考片 › 改编审词 › 出片', Icon: Film },
  { key: 'oneclick', label: '简易创作', flow: '选品 › 参数 › 可选审词 › 直出', Icon: Sparkles },
  { key: 'pro', label: '专业创作', flow: '选品 › 知识 › 提示词/出镜图 › 出片', Icon: SlidersHorizontal },
  { key: 'story', label: '短剧创作', flow: '选品 › 人设反转 › 出镜图 › 出片', Icon: Users },
] as const;

export default function CampaignWorkspace() {
  const { id } = useParams();
  const { client, notify } = useWorkspace();
  const navigate = useNavigate();
  const campQuery = useCampaignDetail(id);
  const subTeamsQuery = useSubTeams();
  const { products: allProducts } = useLibrary();
  const refresh = useRefreshCampaigns();

  const [tab, setTab] = useState<'videos' | 'tasks' | 'skus'>('videos');
  const [videoFilter, setVideoFilter] = useState<'all' | 'private' | 'public'>('all');
  const [videoSku, setVideoSku] = useState<string>('all');
  const [skuDialog, setSkuDialog] = useState(false);
  const [editDialog, setEditDialog] = useState(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);

  const camp = campQuery.data;

  const filteredVideos = useMemo(() => {
    if (!camp) return [];
    return camp.videos.filter((v) => {
      if (videoFilter === 'public' && !v.publishedToAssetLib) return false;
      if (videoFilter === 'private' && v.publishedToAssetLib) return false;
      if (videoSku !== 'all' && v.product?.anchorId !== videoSku) return false;
      return true;
    });
  }, [camp, videoFilter, videoSku]);

  const togglePublish = async (v: VideoItem, next: boolean) => {
    if (!camp) return;
    setPublishingId(v.id);
    try {
      await post(`/clients/${client.id}/campaigns/${camp.id}/videos/${v.id}/publish-asset`, {
        published: next,
      });
      await refresh();
      notify(
        next
          ? `已将「${v.standardName || videoName(v)}」归入品牌公共资产库`
          : `已将「${v.standardName || videoName(v)}」从公共资产库移出（仍保留在本活动内）`,
      );
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setPublishingId(null);
    }
  };

  const removeSku = async (anchorId: string, name: string) => {
    if (!camp || !camp.canEdit) return;
    const nextIds = camp.products.map((p) => p.anchorId).filter((x) => x !== anchorId);
    try {
      await put(`/clients/${client.id}/campaigns/${camp.id}/products`, { productAnchorIds: nextIds });
      await refresh();
      notify(`已将「${name}」移出本活动商品池`);
    } catch (e) {
      notify(friendlyError(e));
    }
  };

  if (campQuery.isPending) {
    return (
      <section className="dz-view">
        <div className="cmp-workspace">
          <p className="muted">正在加载活动项目工作台…</p>
        </div>
      </section>
    );
  }

  if (campQuery.error || !camp) {
    return (
      <section className="dz-view">
        <div className="cmp-workspace">
          <button type="button" className="cmp-back" onClick={() => navigate('/')}>
            <ArrowLeft size={14} /> 返回活动项目
          </button>
          <Notice tone="error">
            {campQuery.error ? friendlyError(campQuery.error) : '未找到该活动项目，请返回列表重新选择。'}
          </Notice>
        </div>
      </section>
    );
  }

  const firstAnchor = camp.products[0]?.anchorId;
  const launchUrl = (mode?: string, productId?: string) => {
    const qs = new URLSearchParams({ campaign: camp.id });
    if (productId) qs.set('product', productId);
    const directMap: Record<string, string> = {
      oneclick: '/create/simple',
      pro: '/create/pro',
      remake: '/create/remake',
      story: '/create/story',
    };
    if (mode && directMap[mode]) {
      return `${directMap[mode]}?${qs.toString()}`;
    }
    if (mode) qs.set('mode', mode);
    return `/create/simple?${qs.toString()}`;
  };

  return (
    <section className="dz-view">
      <div className="cmp-workspace">
        <header className="cmp-ws-head">
          <div className="cmp-ws-head-left">
            <button type="button" className="cmp-back" onClick={() => navigate('/')}>
              <ArrowLeft size={13} aria-hidden="true" />
              返回活动项目列表
            </button>
            <div className="cmp-ws-title-row">
              <h1>{camp.name}</h1>
              <span
                className={`cmp-dot${camp.status === 'PLANNING' ? ' is-planning' : camp.status === 'COMPLETED' ? ' is-completed' : ''}`}
              >
                <i />
                {CAMPAIGN_STATUS_LABEL[camp.status]}
              </span>
            </div>
            <div className="cmp-card-meta">
              <span>归属分团队：{camp.subTeamName}</span>
              {!camp.isOwnTeam && <span className="cmp-side-tag">跨团队互见</span>}
              {camp.period && (
                <>
                  <span>·</span>
                  <span className="num">档期 {camp.period}</span>
                </>
              )}
              <span>·</span>
              <span>创建人 {camp.createdByName}</span>
            </div>
            {camp.description && <p className="cmp-card-desc" style={{ WebkitLineClamp: 3 }}>{camp.description}</p>}
          </div>

          <div className="cmp-ws-actions">
            {camp.canEdit && (
              <>
                <button type="button" className="cmp-link-btn" onClick={() => setSkuDialog(true)}>
                  <PackagePlus size={14} aria-hidden="true" />
                  <span>引入 / 管理 SKU</span>
                </button>
                <button type="button" className="cmp-link-btn" onClick={() => setEditDialog(true)}>
                  <Settings2 size={14} aria-hidden="true" />
                  <span>活动设置</span>
                </button>
                <button
                  type="button"
                  className="cmp-link-btn is-primary"
                  onClick={() => navigate(launchUrl(undefined, firstAnchor))}
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>发起视频创作</span>
                </button>
              </>
            )}
          </div>
        </header>

        {!camp.canEdit && (
          <div className="cmp-banner is-readonly">
            <span>
              当前为<strong>跨团队互见只读视图</strong>：您可以浏览「{camp.subTeamName}」在本活动下生成的全部成片与任务，无法修改其 SKU、发起新任务或变更公共资产库归属。
            </span>
          </div>
        )}

        <section className="cmp-kpi-strip" aria-label="活动指标概览">
          <div className="cmp-kpi-box">
            <span>已引入 SKU</span>
            <b>{camp.skuCount}</b>
            <small>支持多商品并行创作</small>
          </div>
          <div className="cmp-kpi-box">
            <span>视频创作任务</span>
            <b>{camp.taskCount}</b>
            <small>覆盖复刻 / 简易 / 专业 / 短剧</small>
          </div>
          <div className="cmp-kpi-box">
            <span>项目沉淀成片</span>
            <b>{camp.videoCount}</b>
            <small>默认归属本活动及所属分团队</small>
          </div>
          <div className="cmp-kpi-box">
            <span>已归公共资产库</span>
            <b>{camp.publishedCount}</b>
            <small>
              <Link to="/asset-library?library=production" style={{ color: '#0f172a', textDecoration: 'underline' }}>
                前往公共资产库查看
              </Link>
            </small>
          </div>
        </section>

        <div className="cmp-tabs">
          <div className="cmp-tab-list" role="tablist" aria-label="活动工作台板块">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'videos'}
              className={`cmp-tab${tab === 'videos' ? ' is-active' : ''}`}
              onClick={() => setTab('videos')}
            >
              <span>项目成片</span>
              <span className="num">{camp.videoCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'tasks'}
              className={`cmp-tab${tab === 'tasks' ? ' is-active' : ''}`}
              onClick={() => setTab('tasks')}
            >
              <span>视频创作任务</span>
              <span className="num">{camp.taskCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'skus'}
              className={`cmp-tab${tab === 'skus' ? ' is-active' : ''}`}
              onClick={() => setTab('skus')}
            >
              <span>关联商品池（SKU）</span>
              <span className="num">{camp.skuCount}</span>
            </button>
          </div>

          {tab === 'videos' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              {(['all', 'private', 'public'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`cmp-link-btn${videoFilter === f ? ' is-primary' : ''}`}
                  onClick={() => setVideoFilter(f)}
                >
                  {f === 'all' ? '全部成片' : f === 'private' ? '仅活动内私有' : '已归公共资产库'}
                </button>
              ))}
              {camp.products.length > 1 && (
                <GySelect
                  aria-label="按 SKU 筛选成片"
                  value={videoSku}
                  onChange={(e) => setVideoSku(e.target.value)}
                  style={{ minWidth: 160 }}
                >
                  <option value="all">全部关联 SKU</option>
                  {camp.products.map((p) => (
                    <option key={p.anchorId} value={p.anchorId}>
                      {p.name}
                    </option>
                  ))}
                </GySelect>
              )}
            </div>
          )}
        </div>

        {tab === 'videos' && (
          <>
            <div className="cmp-banner">
              <span>
                本活动下所有创作任务产出的成片都会集中沉淀于此；精选成片可点击<strong>「一键归入公共资产库」</strong>供全品牌复用，其余默认仅限「{camp.subTeamName}」及授权互见分团队查看。
              </span>
              <Link className="cmp-link-btn" to="/asset-library?library=production">
                <Globe size={13} aria-hidden="true" />
                <span>打开公共资产库</span>
              </Link>
            </div>

            {filteredVideos.length > 0 ? (
              <section className="cmp-video-grid" aria-label="活动项目成片列表">
                {filteredVideos.map((v) => {
                  const title = v.standardName || videoName(v);
                  const [stateLabel] = reviewState(v);
                  const isPub = !!v.publishedToAssetLib;
                  const busy = publishingId === v.id;
                  return (
                    <article key={v.id} className="cmp-video-card">
                      <div
                        className="cmp-video-cover"
                        onClick={() => navigate(`/library/${v.id}`)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === 'Enter' && navigate(`/library/${v.id}`)}
                      >
                        {v.product?.coverId ? (
                          <img src={fileUrl(client.id, v.product.coverId)} alt={title} loading="lazy" />
                        ) : v.hasOutput ? (
                          <video src={`${jobUrl(client.id, v.id)}#t=0.5`} preload="metadata" muted playsInline />
                        ) : null}
                        <span className={`cmp-video-flag ${isPub ? 'is-public' : 'is-private'}`}>
                          {isPub ? '已归公共资产库' : '项目内沉淀'}
                        </span>
                        {v.duration > 0 && <span className="cmp-video-dur">{clock(v.duration)}</span>}
                      </div>
                      <div className="cmp-video-body">
                        <div className="cmp-video-title" title={title}>
                          {title}
                        </div>
                        <div className="cmp-video-meta">
                          <span>{MODE_LABEL[v.mode] ?? v.mode}</span>
                          <span>·</span>
                          <span>{v.product?.name || '未绑定商品'}</span>
                          <span>·</span>
                          <span>{stateLabel}</span>
                          <span>·</span>
                          <span>{day(v.createdAt)}</span>
                        </div>
                        <div className="cmp-video-actions">
                          {camp.canEdit ? (
                            isPub ? (
                              <button
                                type="button"
                                className="cmp-link-btn"
                                disabled={busy}
                                onClick={() => void togglePublish(v, false)}
                              >
                                <Lock size={12} aria-hidden="true" />
                                <span>{busy ? '处理中…' : '移出公共库'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="cmp-link-btn is-primary"
                                disabled={busy}
                                onClick={() => void togglePublish(v, true)}
                              >
                                <Globe size={12} aria-hidden="true" />
                                <span>{busy ? '归库中…' : '一键归入公共资产库'}</span>
                              </button>
                            )
                          ) : (
                            <span className="muted" style={{ fontSize: 12 }}>
                              {isPub ? '已公开至公共库' : '跨团队可见'}
                            </span>
                          )}
                          <div style={{ display: 'flex', gap: 6 }}>
                            <Link className="cmp-link-btn" to={`/library/${v.id}`}>
                              详情
                            </Link>
                            <Link className="cmp-link-btn" to={v.projectPath}>
                              原任务
                            </Link>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </section>
            ) : (
              <div className="cmp-banner" style={{ justifyContent: 'center', padding: '28px 16px' }}>
                <span>
                  {camp.videoCount === 0
                    ? '该活动下还没有生成的成片。您可以点击右上角「发起视频创作」或切换到「视频创作任务」开始出片。'
                    : '当前筛选条件下暂无成片，可切换筛选条件查看。'}
                </span>
              </div>
            )}
          </>
        )}

        {tab === 'tasks' && (
          <>
            <section className="cmp-mode-launch" aria-label="按创作模式快速发起任务">
              {QUICK_MODES.map(({ key, label, flow, Icon }) => (
                <button
                  key={key}
                  type="button"
                  className="cmp-mode-btn"
                  disabled={!camp.canEdit}
                  onClick={() => navigate(launchUrl(key, firstAnchor))}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Icon size={14} aria-hidden="true" />
                    <b>{label}</b>
                  </span>
                  <small>{flow}</small>
                </button>
              ))}
            </section>

            <section className="table-card">
              <table className="proj-table">
                <thead>
                  <tr>
                    <th>创作任务</th>
                    <th>关联 SKU</th>
                    <th>模式</th>
                    <th>创作者</th>
                    <th className="num">沉淀成片</th>
                    <th className="num">已归公共库</th>
                    <th className="num">更新时间</th>
                  </tr>
                </thead>
                <tbody>
                  {camp.tasks.map((t) => (
                    <tr
                      key={t.id}
                      tabIndex={0}
                      onClick={() => navigate(projectPath(t))}
                      onKeyDown={(e) => e.key === 'Enter' && navigate(projectPath(t))}
                    >
                      <td>
                        <div className="p-cell">
                          {t.product?.coverId ? (
                            <img className="p-thumb" src={fileUrl(client.id, t.product.coverId)} alt="" loading="lazy" />
                          ) : (
                            <span className="p-thumb is-empty" />
                          )}
                          <div className="p-title">
                            <b>{t.name}</b>
                            <small>
                              {t.ratio} · {t.resolution} · {t.duration}s
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>{t.product?.name ?? '—'}</td>
                      <td>
                        <span className="mode-tag">{MODE_LABEL[t.mode] ?? t.mode}</span>
                      </td>
                      <td>{t.creatorName ?? '—'}</td>
                      <td className="num">{t.versions?.count ?? 0}</td>
                      <td className="num">{t.versions?.published ?? 0}</td>
                      <td className="num muted">{day(t.updatedAt)}</td>
                    </tr>
                  ))}
                  {!camp.tasks.length && (
                    <tr className="is-empty">
                      <td colSpan={7}>本活动还没有视频创作任务，点击上方任一创作模式即可开始。</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </section>
          </>
        )}

        {tab === 'skus' && (
          <>
            <div className="cmp-banner">
              <span>
                一个活动项目可同时引入多个商品（SKU）；在活动内发起视频创作时可直接从本商品池快速切换目标商品。
              </span>
              {camp.canEdit && (
                <button type="button" className="cmp-link-btn is-primary" onClick={() => setSkuDialog(true)}>
                  <PackagePlus size={13} aria-hidden="true" />
                  <span>引入更多 SKU</span>
                </button>
              )}
            </div>

            {camp.products.length > 0 ? (
              <section className="cmp-sku-grid" aria-label="活动关联商品池">
                {camp.products.map((p) => {
                  const taskCnt = camp.tasks.filter((t) => t.product?.anchorId === p.anchorId).length;
                  const vidCnt = camp.videos.filter((v) => v.product?.anchorId === p.anchorId).length;
                  return (
                    <article key={p.anchorId} className="cmp-sku-card">
                      <div className="cmp-sku-card-head">
                        {p.coverId ? (
                          <img src={fileUrl(client.id, p.coverId)} alt={p.name} loading="lazy" />
                        ) : (
                          <span className="p-thumb is-empty" />
                        )}
                        <div className="cmp-sku-card-info">
                          <b title={p.name}>{p.name}</b>
                          <small>SKU {p.sku || '—'}</small>
                          <small className="num">
                            {taskCnt} 条任务 · {vidCnt} 条成片
                          </small>
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        {camp.canEdit ? (
                          <>
                            <button
                              type="button"
                              className="cmp-link-btn is-primary"
                              onClick={() => navigate(launchUrl(undefined, p.anchorId))}
                            >
                              <Plus size={12} aria-hidden="true" />
                              <span>用此商品创作</span>
                            </button>
                            <button
                              type="button"
                              className="cmp-link-btn"
                              onClick={() => void removeSku(p.anchorId, p.name)}
                            >
                              移出活动
                            </button>
                          </>
                        ) : (
                          <Link className="cmp-link-btn" to={`/products/${p.anchorId}`}>
                            查看商品详情
                          </Link>
                        )}
                      </div>
                    </article>
                  );
                })}
              </section>
            ) : (
              <div className="cmp-banner" style={{ justifyContent: 'center', padding: '28px 16px' }}>
                <span>当前活动尚未引入 SKU，点击「引入更多 SKU」从商品库勾选本次活动主推商品。</span>
              </div>
            )}
          </>
        )}
      </div>

      {skuDialog && (
        <CampaignSkuModal
          initialIds={camp.products.map((p) => p.anchorId)}
          allProducts={allProducts}
          onClose={() => setSkuDialog(false)}
          onSave={async (ids) => {
            await put(`/clients/${client.id}/campaigns/${camp.id}/products`, { productAnchorIds: ids });
            await refresh();
            notify(`已更新活动商品池（共 ${ids.length} 个 SKU）`);
            setSkuDialog(false);
          }}
        />
      )}

      {editDialog && (
        <CampaignEditModal
          camp={camp}
          canChangeTeam={!!subTeamsQuery.data?.canManage}
          subTeams={subTeamsQuery.data?.subTeams ?? []}
          onClose={() => setEditDialog(false)}
          onSaved={async () => {
            await refresh();
            setEditDialog(false);
          }}
          onDeleted={async () => {
            await refresh();
            navigate('/');
          }}
        />
      )}
    </section>
  );
}

function CampaignSkuModal({
  initialIds,
  allProducts,
  onClose,
  onSave,
}: {
  initialIds: string[];
  allProducts: ReturnType<typeof useLibrary>['products'];
  onClose: () => void;
  onSave: (ids: string[]) => Promise<void>;
}) {
  const { client } = useWorkspace();
  const [selected, setSelected] = useState<string[]>(initialIds);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const filtered = allProducts.filter((p) => {
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return `${p.group.productName} ${p.group.sku}`.toLowerCase().includes(s);
  });

  const toggle = (anchorId: string) => {
    setSelected((prev) =>
      prev.includes(anchorId) ? prev.filter((x) => x !== anchorId) : [...prev, anchorId],
    );
  };

  const submit = async () => {
    setBusy(true);
    setErr('');
    try {
      await onSave(selected);
    } catch (e) {
      setErr(friendlyError(e));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="引入 / 管理活动 SKU 商品池"
      width={560}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Btn variant="ghost" disabled={busy} onClick={onClose}>
            取消
          </Btn>
          <Btn variant="primary" busy={busy} onClick={() => void submit()}>
            保存已选（{selected.length} 个 SKU）
          </Btn>
        </>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
        <input
          className="gy-input"
          placeholder="搜索商品名称或 SKU 编码"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="cmp-pick-list">
          {filtered.map((p) => {
            const on = selected.includes(p.anchorId);
            return (
              <div
                key={p.anchorId}
                className={`cmp-pick-row${on ? ' is-on' : ''}`}
                role="checkbox"
                aria-checked={on}
                tabIndex={0}
                onClick={() => toggle(p.anchorId)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && toggle(p.anchorId)}
              >
                <input type="checkbox" checked={on} readOnly tabIndex={-1} />
                {p.group.cover?.id ? (
                  <img src={fileUrl(client.id, p.group.cover.id)} alt="" />
                ) : (
                  <span className="p-thumb is-empty" />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                    {p.group.productName}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>SKU {p.group.sku || '—'}</div>
                </div>
                {on && <Check size={15} color="#0f172a" />}
              </div>
            );
          })}
          {!filtered.length && <p className="gy-muted">商品库中没有匹配的商品。</p>}
        </div>
        {err && <Notice tone="error">{err}</Notice>}
      </div>
    </Dialog>
  );
}

function CampaignEditModal({
  camp,
  canChangeTeam,
  subTeams,
  onClose,
  onSaved,
  onDeleted,
}: {
  camp: NonNullable<ReturnType<typeof useCampaignDetail>['data']>;
  canChangeTeam: boolean;
  subTeams: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onDeleted: () => Promise<void>;
}) {
  const { client, notify } = useWorkspace();
  const [name, setName] = useState(camp.name);
  const [status, setStatus] = useState<CampaignStatus>(camp.status);
  const [period, setPeriod] = useState(camp.period);
  const [description, setDescription] = useState(camp.description);
  const [subTeamId, setSubTeamId] = useState(camp.subTeamId ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = async () => {
    if (!name.trim()) return setErr('活动项目名称不能为空');
    setBusy(true);
    setErr('');
    try {
      await put(`/clients/${client.id}/campaigns/${camp.id}`, {
        name: name.trim(),
        status,
        period: period.trim(),
        description: description.trim(),
        ...(canChangeTeam ? { subTeamId: subTeamId || null } : {}),
      });
      notify(`已更新活动「${name.trim()}」`);
      await onSaved();
    } catch (e) {
      setErr(friendlyError(e));
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setErr('');
    try {
      await del(`/clients/${client.id}/campaigns/${camp.id}?force=true`);
      notify(`已移除活动项目「${camp.name}」（原有创作任务已保留）`);
      await onDeleted();
    } catch (e) {
      setErr(friendlyError(e));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="编辑活动项目"
      width={520}
      onClose={() => !busy && onClose()}
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 8 }}>
          {!confirmDelete ? (
            <Btn variant="ghost" danger disabled={busy} onClick={() => setConfirmDelete(true)}>
              <Trash2 size={13} /> 移除活动
            </Btn>
          ) : (
            <Btn variant="primary" danger busy={busy} onClick={() => void remove()}>
              确认移除（保留任务）
            </Btn>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn variant="ghost" disabled={busy} onClick={onClose}>
              取消
            </Btn>
            <Btn variant="primary" busy={busy} onClick={() => void save()}>
              保存设置
            </Btn>
          </div>
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
        <Field label="活动项目名称" htmlFor="cmp-e-name">
          <input
            id="cmp-e-name"
            className="gy-input"
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Field label="活动状态" htmlFor="cmp-e-st">
            <GySelect
              id="cmp-e-st"
              className="gy-select"
              value={status}
              onChange={(e) => setStatus(e.target.value as CampaignStatus)}
            >
              <option value="PLANNING">筹备中</option>
              <option value="ACTIVE">进行中</option>
              <option value="COMPLETED">已结案</option>
            </GySelect>
          </Field>
          <Field label="活动周期 / 档期" htmlFor="cmp-e-period">
            <input
              id="cmp-e-period"
              className="gy-input"
              maxLength={80}
              placeholder="例如：2026.12.01 – 2026.12.15"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            />
          </Field>
        </div>
        {canChangeTeam && (
          <Field label="归属分团队（仅管理员可调整）" htmlFor="cmp-e-team">
            <GySelect
              id="cmp-e-team"
              className="gy-select"
              value={subTeamId}
              onChange={(e) => setSubTeamId(e.target.value)}
            >
              {subTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </GySelect>
          </Field>
        )}
        <Field label="活动说明" htmlFor="cmp-e-desc">
          <textarea
            id="cmp-e-desc"
            className="gy-textarea"
            rows={3}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        {err && <Notice tone="error">{err}</Notice>}
      </div>
    </Dialog>
  );
}
