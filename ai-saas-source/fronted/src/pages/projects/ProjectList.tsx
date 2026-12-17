import GySelect from '../../gy/Select';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, FolderKanban, Layers, Plus, Users } from 'lucide-react';
import { fileUrl, friendlyError, post, put } from '../../api';
import { useWorkspace } from '../../components/UI';
import { Btn, Dialog, Field, Notice } from '../../gy/ui';
import { DzFolderGroup, folderPath, InlineName, orderedFolders } from '../../gy/folders';
import { I } from '../../dz/Icon';
import { A, Pager } from '../../dz/Pager';
import { useListNavigation } from '../../gy/listNavigation';
import { useLibrary } from '../products/data';
import {
  CAMPAIGN_STATUS_LABEL,
  useCampaigns,
  useRefreshCampaigns,
  type CampaignStatus,
} from './campaignData';
import {
  inFolder,
  MODE_LABEL,
  projectPath,
  utc,
  useProjectLibrary,
  useRefreshProjects,
  deliveredThisWeek,
  projectStage,
  STAGE_LABEL,
  type Mode,
  type ProjectItem,
} from './data';
import './campaigns.css';

/** 流程进度（设计稿 .flow）：每种方式四步，按真实记录判断走到哪一步 */
function flowOf(p: ProjectItem): [string, boolean][] {
  const v = p.versions ?? { count: 0, usable: 0 };
  const shipped = !!v.usable;
  const picked = !!p.product;
  if (p.mode === 'REMAKE')
    return [
      ['选品', picked],
      ['参考片', !!p.reference],
      ['改编', p.storyboardConfirmed],
      ['出片', shipped],
    ];
  if (p.mode === 'STORY')
    return [
      ['选品', picked],
      ['设定', !!p.story?.scriptSaved],
      ['剧本', !!p.story?.scriptConfirmed && !!p.story?.boardConfirmed],
      ['出片', shipped],
    ];
  const x = p.plan;
  if (p.mode === 'ONE_CLICK')
    return [
      ['选品', picked],
      ['卖点', !!x?.directions],
      ['分镜', !!x?.selected && x.boardsConfirmed >= x.selected],
      ['出片', shipped],
    ];
  if (p.mode === 'FRAMEWORK')
    return [
      ['创意对话', !!x?.selected],
      ['分镜', !!x?.selected && x.boardsConfirmed >= x.selected],
      ['出片', shipped],
    ];
  return [
    ['选品', picked],
    ['出片', shipped],
  ];
}

function Flow({ p }: { p: ProjectItem }) {
  const steps = flowOf(p);
  const now = steps.findIndex(([, done]) => !done);
  return (
    <div className="flow" aria-label={`流程进度：${now < 0 ? '已交付' : '进行到' + steps[now][0]}`}>
      {steps.map(([label, done], i) => (
        <span key={label} style={{ display: 'contents' }}>
          {i > 0 && <span className={`flow-line${steps[i - 1][1] ? ' is-done' : ''}`} />}
          <span className={`flow-step${done ? ' is-done' : i === now ? ' is-now' : ''}`}>
            <i />
            {label}
          </span>
        </span>
      ))}
    </div>
  );
}

const md = (v?: string | null) => {
  const d = utc(v);
  return d
    ? `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    : '—';
};

const DURS: [string, string, (s: number) => boolean][] = [
  ['30', '≤30s', (s) => s > 0 && s <= 30],
  ['45', '30–45s', (s) => s > 30 && s <= 45],
  ['60', '45–60s', (s) => s > 45 && s <= 60],
  ['60+', '>60s', (s) => s > 60],
];

/**
 * 项目主视图：
 * 1) 默认「活动项目」视图：商家营销活动容器（如 Nike 男鞋双十二大促项目），支持多 SKU 引入、多模式视频创作、项目成片集中沉淀与一键归公共资产库；
 * 2) 切换「全部视频任务」保留原有的文件夹与单条视频任务列表，零破坏兼容既有流程。
 */
export default function ProjectList() {
  const { client, notify } = useWorkspace();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { folders, projects, isPending, error } = useProjectLibrary();
  const campQuery = useCampaigns();
  const refresh = useRefreshProjects();
  const refreshCampaigns = useRefreshCampaigns();

  const hasFolderParam = !!params.get('folder');
  const viewMode: 'campaigns' | 'tasks' =
    params.get('view') === 'tasks' || (hasFolderParam && params.get('view') !== 'campaigns')
      ? 'tasks'
      : 'campaigns';

  const [createCampOpen, setCreateCampOpen] = useState(false);
  const [teamFilter, setTeamFilter] = useState<string>(() => params.get('team') ?? 'all');
  const [campStatus, setCampStatus] = useState<CampaignStatus | 'all'>('all');
  const [campSearch, setCampSearch] = useState('');

  // ---- 任务视图状态 ----
  const query = params.get('q') ?? '';
  const setQuery = (value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set('q', value);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  const list = useListNavigation(!isPending);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [moving, setMoving] = useState<ProjectItem | null>(null);
  const [moveTo, setMoveTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const folder = params.get('folder') ?? 'all';
  const folderObj = folders.find((f) => f.id === folder);
  const inView = inFolder(projects, folders, folderObj ? folderObj.id : folder);
  const q = query.trim().toLowerCase();

  const setParam = (key: string, value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const switchView = (nextView: 'campaigns' | 'tasks') => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextView === 'campaigns') {
          next.delete('view');
          next.delete('folder');
        } else {
          next.set('view', 'tasks');
        }
        return next;
      },
      { replace: true },
    );
  };

  // ---- 活动项目筛选 ----
  const campaigns = campQuery.data?.campaigns ?? [];
  const subTeams = campQuery.data?.subTeams ?? [];
  const visibleSubTeams = subTeams.filter((t) => t.visible);
  const cq = campSearch.trim().toLowerCase();
  const filteredCampaigns = campaigns.filter((c) => {
    if (teamFilter !== 'all' && c.subTeamId !== teamFilter) return false;
    if (campStatus !== 'all' && c.status !== campStatus) return false;
    if (
      cq &&
      !`${c.name} ${c.subTeamName} ${c.description} ${c.products.map((p) => [p.name,p.sku].join(' ')).join(' ')}`
        .toLowerCase()
        .includes(cq)
    )
      return false;
    return true;
  });

  // ---- 任务列表筛选 ----
  const modes = (Object.keys(MODE_LABEL) as Mode[]).filter((m) => inView.some((p) => p.mode === m));
  const modeParam = params.get('mode') as Mode | null;
  const mode = modeParam && modes.includes(modeParam) ? modeParam : null;
  const creators = [
    ...new Map(
      inView.filter((p) => p.creator).map((p) => [p.creator!, p.creatorName || p.creator!]),
    ).entries(),
  ];
  const whoParam = params.get('who');
  const who = whoParam && creators.some(([u]) => u === whoParam) ? whoParam : null;
  const attention = (p: ProjectItem) => ['FAILED','BLOCKED'].includes(p.versions?.latestStatus ?? '');
  const stageParam = params.get('stage');
  const stage =
    stageParam === 'attention' || stageParam === 'running' || stageParam === 'week' || (stageParam && stageParam in STAGE_LABEL) ? stageParam : null;
  const taskStage = (p:ProjectItem) => p.versions?.running ? 'running' : attention(p) ? 'attention' : p.versions?.unreviewed ? 'review' : projectStage(p);
  const matchStage = (p: ProjectItem, st: string | null) =>
    !st || (st === 'week' ? deliveredThisWeek(p) : taskStage(p) === st);
  const durs = DURS.filter(([, , t]) => inView.some((p) => t(p.duration)));
  const durParam = params.get('dur');
  const dur = durs.some(([k]) => k === durParam) ? durParam : null;
  const pics = [...new Set(inView.flatMap((p) => [p.ratio, p.resolution].filter(Boolean)))].sort();
  const picParam = params.get('pic');
  const pic = picParam && pics.includes(picParam) ? picParam : null;
  const base = inView.filter(
    (p) =>
      (!mode || p.mode === mode) &&
      (!dur || DURS.find(([k]) => k === dur)![2](p.duration)) &&
      (!pic || p.ratio === pic || p.resolution === pic) &&
      (!who || p.creator === who) &&
      (!q ||
        `${p.name} ${p.campaignName ?? ''} ${p.product?.name ?? ''} ${p.reference?.name ?? ''} ${p.product?.sku ?? ''} ${p.creatorName ?? ''} ${MODE_LABEL[p.mode]}`
          .toLowerCase()
          .includes(q)),
  );
  const rows = base.filter((p) => matchStage(p, stage));
  const stageChips: [string, string, string][] = [
    ['doing', '创作中', 'doing'],
    ['running', '出片中', 'doing'],
    ['attention', '需处理', 'review'],
    ['review', '待审片', 'review'],
    ['done', STAGE_LABEL.done, 'done'],
    ['week', '本周新交付', 'week'],
  ];
  const title = folderObj
    ? folderPath(folders, folderObj.id)
    : folder === 'unfiled'
      ? '未分类'
      : '全部视频任务';
  const newLink = folderObj ? `/p/new?folder=${folderObj.id}` : '/p/new';
  const open = (p: ProjectItem) => {
    list.remember();
    navigate(projectPath(p), { state: list.state });
  };

  const share = async (p: ProjectItem) => {
    const url = `${window.location.origin}${projectPath(p)}`;
    try {
      await navigator.clipboard.writeText(url);
      notify(`已复制「${p.name}」的链接`);
    } catch {
      notify(url);
    }
  };
  const rename = async (p: ProjectItem, value: string | null) => {
    setRenaming(null);
    const name = value?.trim();
    if (!name || name === p.name) return;
    try {
      await put(`/clients/${client.id}/projects/${p.id}/name`, { name, revision: p.revision });
      await refresh();
      notify(`已改名为「${name}」`);
    } catch (e) {
      notify(friendlyError(e));
    }
  };
  const move = async () => {
    if (!moving) return;
    setBusy(true);
    setErr('');
    try {
      await put(`/clients/${client.id}/projects/${moving.id}/folder`, { folderId: moveTo || null });
      await refresh();
      notify(`已移到「${folderPath(folders, moveTo || null)}」`);
      setMoving(null);
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const board=params.get('layout')==='board';
  const lane=(p:ProjectItem)=>({running:'出片中',attention:'需处理',review:'待审片',done:'已交付',doing:'创作中'})[taskStage(p)];
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const goFolder = (f: string) => {
    setPage(1);
    navigate(f === 'all' ? '/?view=tasks' : `/?view=tasks&folder=${encodeURIComponent(f)}`);
  };
  const pick = (key: string, value: string | null) => {
    setPage(1);
    setParam(key, value);
  };
  const shown = rows
    .slice((Math.min(page, Math.max(1, Math.ceil(rows.length / size))) - 1) * size)
    .slice(0, size);
  const empty = error
    ? `项目加载失败：${(error as Error).message}`
    : isPending
      ? '正在加载视频任务…'
      : !projects.length
        ? '还没有视频创作任务'
        : q
          ? `没有找到“${query.trim()}”`
          : inView.length ? '暂无符合筛选条件的任务' : '这个文件夹还没有视频任务';

  return (
    <section className="dz-view view-projects">
      <div className="body-frame">
        <aside className="sidebar">
          <button
            type="button"
            className="side-new-btn"
            style={{ width: '100%', border: 'none', cursor: 'pointer' }}
            onClick={() => setCreateCampOpen(true)}
          >
            <I n="plus" />
            <span>新建活动项目</span>
          </button>
          <Link className="cmp-side-subbtn" to={newLink}>
            <Plus size={14} aria-hidden="true" />
            <span>快速发起单条创作</span>
          </Link>

          <div className="cmp-side-block" role="navigation" aria-label="项目视图切换">
            <div className="cmp-side-title">项目视图</div>
            <button
              type="button"
              className={`cmp-side-navbtn${viewMode === 'campaigns' ? ' is-active' : ''}`}
              onClick={() => switchView('campaigns')}
            >
              <FolderKanban size={15} aria-hidden="true" />
              <span className="lbl">活动项目</span>
              <span className="cnt">{campaigns.length}</span>
            </button>
            <button
              type="button"
              className={`cmp-side-navbtn${viewMode === 'tasks' ? ' is-active' : ''}`}
              onClick={() => switchView('tasks')}
            >
              <Layers size={15} aria-hidden="true" />
              <span className="lbl">全部视频任务</span>
              <span className="cnt">{projects.length}</span>
            </button>
          </div>

          {viewMode === 'campaigns' ? (
            <div className="cmp-side-block" role="navigation" aria-label="按分团队筛选活动">
              <div className="cmp-side-title">分团队范围</div>
              <button
                type="button"
                className={`cmp-side-navbtn${teamFilter === 'all' ? ' is-active' : ''}`}
                onClick={() => setTeamFilter('all')}
              >
                <Users size={15} aria-hidden="true" />
                <span className="lbl">全部可见分团队</span>
                <span className="cnt">{campaigns.length}</span>
              </button>
              {visibleSubTeams.map((t) => {
                const cnt = campaigns.filter((c) => c.subTeamId === t.id).length;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`cmp-side-navbtn${teamFilter === t.id ? ' is-active' : ''}`}
                    onClick={() => setTeamFilter(t.id)}
                  >
                    <span className="lbl">{t.name}</span>
                    {!t.isMember && !campQuery.data?.canManageTeams && (
                      <span className="cmp-side-tag">互见</span>
                    )}
                    <span className="cnt">{cnt}</span>
                  </button>
                );
              })}
              <Link
                to="/team/groups"
                style={{
                  marginTop: 8,
                  padding: '6px 10px',
                  fontSize: 12,
                  color: '#475569',
                  textDecoration: 'none',
                }}
              >
                管理分团队与互见权限 ›
              </Link>
            </div>
          ) : (
            <nav aria-label="项目文件夹" style={{ marginTop: 12 }}>
              <DzFolderGroup
                title="任务文件夹"
                folders={folders}
                current={folder}
                onSelect={goFolder}
                all={{ label: '全部视频任务', count: projects.length }}
                count={(id) => inFolder(projects, folders, id).length}
                unfiled={projects.filter((p) => !p.folderId).length}
                endpoint={`/clients/${client.id}/project-folders`}
                onChanged={refresh}
              />
            </nav>
          )}
        </aside>

        <main className="main">
          {viewMode === 'campaigns' ? (
            <>
              <div className="main-head">
                <div>
                  <h1 className="page-title">
                    {teamFilter === 'all'
                      ? '活动项目'
                      : `${visibleSubTeams.find((t) => t.id === teamFilter)?.name ?? '分团队'} · 活动项目`}{' '}
                    <span className="t-cnt num" aria-hidden="true">
                      {filteredCampaigns.length}
                    </span>
                  </h1>
                </div>
                <button type="button" className="btn-dark" onClick={() => setCreateCampOpen(true)}>
                  <I n="plus" size="sm" />
                  <span>新建活动项目</span>
                </button>
              </div>

              <div className="filter-bar">
                <div className="filter-rows">
                  <div className="filter-row" role="group" aria-label="按活动状态筛选">
                    <span className="filter-label">活动状态</span>
                    {(['all', 'ACTIVE', 'PLANNING', 'COMPLETED'] as const).map((st) => (
                      <A
                        key={st}
                        className={`fp${campStatus === st ? ' is-active' : ''}`}
                        pressed={campStatus === st}
                        onClick={() => setCampStatus(st)}
                      >
                        {st === 'all' ? '全部' : CAMPAIGN_STATUS_LABEL[st]}
                      </A>
                    ))}
                  </div>
                </div>
                <label className="search-box">
                  <I n="search" size="sm" />
                  <input
                    aria-label="搜索活动项目或 SKU"
                    placeholder="搜索活动名、分团队或 SKU"
                    value={campSearch}
                    onChange={(e) => setCampSearch(e.target.value)}
                  />
                </label>
              </div>

              {campQuery.isPending ? (
                <p className="muted">正在加载活动项目…</p>
              ) : campQuery.error ? (
                <Notice tone="error">{friendlyError(campQuery.error)}</Notice>
              ) : filteredCampaigns.length > 0 ? (
                <>
                  <div className="cmp-list-head" aria-hidden="true">
                    <span>项目封面与详情</span>
                    <span className="cmp-list-head-stats">
                      <i>SKU</i>
                      <i>任务</i>
                      <i>成片</i>
                      <i>公共库</i>
                    </span>
                    <span className="num">更新</span>
                    <span style={{ textAlign: 'right' }}>操作</span>
                  </div>
                  <section className="cmp-grid" aria-label="活动项目列表">
                    {filteredCampaigns.map((c) => {
                      const skuTitles = c.products.map((p) => `${p.name} (${p.sku})`).join(' / ');
                      const coverProducts = c.products.filter((p) => Boolean(p.coverId));
                      const frames = coverProducts.slice(0, 3);
                      const extraSku = Math.max(0, coverProducts.length - 3);
                      return (
                        <article
                          key={c.id}
                          className="cmp-card"
                          tabIndex={0}
                          onClick={() => navigate(`/campaigns/${c.id}`)}
                          onKeyDown={(e) => e.key === 'Enter' && navigate(`/campaigns/${c.id}`)}
                        >
                          <div className="cmp-row-lead">
                            <div
                              className="cmp-filmstrip"
                              title={skuTitles || '暂未引入 SKU'}
                              aria-hidden="true"
                            >
                              {frames.map((p, idx) => (
                                <span key={p.anchorId} className="cmp-frame">
                                  <img src={fileUrl(client.id, p.coverId!)} alt="" loading="lazy" />
                                  {idx === 2 && extraSku > 0 && (
                                    <em className="cmp-frame-more num">+{extraSku}</em>
                                  )}
                                </span>
                              ))}
                            </div>

                            <div className="cmp-row-main">
                              <div className="cmp-row-title-line">
                                <h2 className="cmp-card-title" title={c.name}>
                                  {c.name}
                                </h2>
                                <span
                                  className={`cmp-dot${c.status === 'PLANNING' ? ' is-planning' : c.status === 'COMPLETED' ? ' is-completed' : ''}`}
                                >
                                  <i />
                                  {CAMPAIGN_STATUS_LABEL[c.status]}
                                </span>
                                {!c.isOwnTeam && <span className="cmp-side-tag">互见</span>}
                              </div>

                              <div className="cmp-row-sub">
                                <span>{c.subTeamName}</span>
                                {c.period && (
                                  <>
                                    <span>·</span>
                                    <span className="num">{c.period}</span>
                                  </>
                                )}
                                {c.products.length > 0 && (
                                  <>
                                    <span>·</span>
                                    <span className="cmp-row-sku-inline" title={skuTitles}>
                                      {c.products[0].name}
                                      {c.products.length > 1 ? ` 等 ${c.products.length} 款` : ''}
                                    </span>
                                  </>
                                )}
                                {c.description && (
                                  <>
                                    <span>·</span>
                                    <span className="cmp-row-desc" title={c.description}>
                                      {c.description}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="cmp-stats" aria-label="活动指标">
                            <div className="cmp-stat" title="引入 SKU 数">
                              <b>{c.skuCount}</b>
                              <span>SKU</span>
                            </div>
                            <div className="cmp-stat" title="视频创作任务数">
                              <b>{c.taskCount}</b>
                              <span>任务</span>
                            </div>
                            <div className="cmp-stat" title="项目沉淀成片数">
                              <b>{c.videoCount}</b>
                              <span>成片</span>
                            </div>
                            <div className="cmp-stat" title="已归公共资产库成片数">
                              <b>{c.publishedCount}</b>
                              <span>公共库</span>
                            </div>
                          </div>

                          <span className="cmp-row-time num">{md(c.updatedAt)}</span>

                          <div className="cmp-card-foot" onClick={(e) => e.stopPropagation()}>
                            <div className="cmp-foot-actions">
                              {c.canEdit && (
                                <Link
                                  className="cmp-link-btn"
                                  to={`/create/simple?campaign=${c.id}${c.products[0] ? `&product=${c.products[0].anchorId}` : ''}`}
                                >
                                  创作
                                </Link>
                              )}
                              <Link className="cmp-link-btn is-primary" to={`/campaigns/${c.id}`}>
                                进入 ›
                              </Link>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </section>
                </>
              ) : (
                <div className="cmp-banner" style={{ justifyContent: 'center', padding: '32px 16px' }}>
                  <span>当前筛选下没有活动项目，点击右上角「新建活动项目」创建一个营销活动。</span>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="main-head">
                <h1 className="page-title">
                  {title}{' '}
                  <span className="t-cnt num" aria-hidden="true">
                    {inView.length}
                  </span>
                </h1>
                <Link className="btn-dark" to={newLink}>
                  <I n="plus" size="sm" />
                  <span>发起视频创作</span>
                </Link>
              </div>

              <div className="filter-bar">
                <div className="filter-rows">
                  <div className="filter-row" role="group" aria-label="按创作者筛选">
                    <span className="filter-label">创作者</span>
                    <A
                      className={`fp${!who ? ' is-active' : ''}`}
                      pressed={!who}
                      onClick={() => pick('who', null)}
                    >
                      全部 <em className="num">{inView.length}</em>
                    </A>
                    {creators.map(([u, label]) => (
                      <A
                        key={u}
                        className={`fp${who === u ? ' is-active' : ''}`}
                        pressed={who === u}
                        onClick={() => pick('who', u)}
                      >
                        {label} <em className="num">{inView.filter((p) => p.creator === u).length}</em>
                      </A>
                    ))}
                  </div>
                  <div className="filter-row" role="group" aria-label="按创作方式筛选">
                    <span className="filter-label">方式</span>
                    <A
                      className={`fp${!mode ? ' is-active' : ''}`}
                      pressed={!mode}
                      onClick={() => pick('mode', null)}
                    >
                      全部
                    </A>
                    {modes.map((m) => (
                      <A
                        key={m}
                        className={`fp${mode === m ? ' is-active' : ''}`}
                        pressed={mode === m}
                        onClick={() => pick('mode', m)}
                      >
                        {MODE_LABEL[m]}
                      </A>
                    ))}
                  </div>
                  <details className="more-filters" open={!!(dur || pic) || undefined}>
                    <summary>
                      <span>更多筛选</span>
                      <I n="chev-d" size="xs" />
                    </summary>
                    <div className="filter-rows is-extra">
                      <div className="filter-row" role="group" aria-label="按时长筛选">
                        <span className="filter-label">时长</span>
                        <A
                          className={`fp${!dur ? ' is-active' : ''}`}
                          pressed={!dur}
                          onClick={() => pick('dur', null)}
                        >
                          全部
                        </A>
                        {durs.map(([k, label]) => (
                          <A
                            key={k}
                            className={`fp${dur === k ? ' is-active' : ''}`}
                            pressed={dur === k}
                            onClick={() => pick('dur', k)}
                          >
                            {label}
                          </A>
                        ))}
                      </div>
                      <div className="filter-row" role="group" aria-label="按画面筛选">
                        <span className="filter-label">画面</span>
                        <A
                          className={`fp${!pic ? ' is-active' : ''}`}
                          pressed={!pic}
                          onClick={() => pick('pic', null)}
                        >
                          全部
                        </A>
                        {pics.map((x) => (
                          <A
                            key={x}
                            className={`fp${pic === x ? ' is-active' : ''}`}
                            pressed={pic === x}
                            onClick={() => pick('pic', x)}
                          >
                            {x}
                          </A>
                        ))}
                      </div>
                    </div>
                  </details>
                </div>
                {(mode || who || dur || pic || stage || q) && <button type="button" className="fp" onClick={()=>{
                  const next=new URLSearchParams(params);
                  for (const k of ['mode','who','dur','pic','stage','q']) next.delete(k);
                  setPage(1);setParams(next,{replace:true});
                }}>清除筛选</button>}
                <label className="search-box">
                  <I n="search" size="sm" />
                  <input
                    aria-label="搜索视频任务"
                    placeholder="搜索任务、活动、SKU 或创作者"
                    value={query}
                    onChange={(e) => {
                      setPage(1);
                      setQuery(e.target.value);
                    }}
                  />
                </label>
              </div>

              <div className="pipe-strip" role="group" aria-label="按进度筛选">
                {stageChips.map(([key, label, tone]) => (
                  <button
                    key={key}
                    type="button"
                    className={`pipe-chip${tone === 'doing' ? ' is-run' : tone === 'week' ? '' : ' is-' + tone}${stage === key ? ' is-on' : ''}`}
                    aria-pressed={stage === key}
                    onClick={() => pick('stage', stage === key ? null : key)}
                  >
                    <i />
                    {label} <b className="num">{base.filter((p) => matchStage(p, key)).length}</b>
                  </button>
                ))}
                <div className="ar-switch" style={{marginLeft:'auto'}}>
                  <button aria-pressed={!board} onClick={()=>pick('layout',null)}>列表</button>
                  <button aria-pressed={board} onClick={()=>pick('layout','board')}>看板</button>
                </div>
              </div>

              {board ? <div className="ar-board">
                {['创作中','出片中','待审片','需处理','已交付'].map((label,i)=>{
                  const items=rows.filter(p=>lane(p)===label);
                  return <section key={label}><h3><i style={{background:['#80849a','#7a72cc','#427ab7','#c36e38','#23986f'][i]}}/>{label} <span>{items.length}</span></h3>
                    {items.map(p=><button key={p.id} onClick={()=>open(p)}>
                      {p.product?.coverId && <img src={fileUrl(client.id,p.product.coverId)} alt=""/>}
                      <b>{p.name}</b>
                      <small>{MODE_LABEL[p.mode]} · {p.versions.count} 版 · {p.creatorName || p.creator || '未分配'}</small>
                    </button>)}
                    {!items.length && <small>暂无任务</small>}
                  </section>
                })}
              </div> : <section className="table-card">
                <div className="gy-table-scroll" tabIndex={0}><table className="proj-table">
                  <thead>
                    <tr>
                      <th>创作任务</th>
                      <th>所属活动 / 分团队</th>
                      <th>方式</th>
                      <th>流程进度</th>
                      <th>创作者</th>
                      <th className="num">成片</th>
                      <th className="num">更新</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((p) => (
                      <tr
                        key={p.id}
                        tabIndex={0}
                        aria-label={`打开项目 ${p.name}`}
                        onClick={() => renaming !== p.id && open(p)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && e.target === e.currentTarget) open(p);
                        }}
                      >
                        <td>
                          <div className="p-cell">
                            {p.product?.coverId ? (
                              <img
                                className="p-thumb"
                                src={fileUrl(client.id, p.product.coverId)}
                                alt=""
                                loading="lazy"
                              />
                            ) : (
                              <span className="p-thumb is-empty" />
                            )}
                            {renaming === p.id ? (
                              <span className="p-title" onClick={(e) => e.stopPropagation()}>
                                <InlineName
                                  label="项目名称"
                                  initial={p.name}
                                  maxLength={150}
                                  className="side-rename"
                                  onDone={(v) => void rename(p, v)}
                                />
                              </span>
                            ) : (
                              <div className="p-title">
                                <b title={p.name}>{p.name}</b>
                                <small>{folderPath(folders, p.folderId)}</small>
                              </div>
                            )}
                          </div>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          {p.campaignId ? (
                            <Link
                              to={`/campaigns/${p.campaignId}`}
                              style={{ color: '#0f172a', fontWeight: 500, textDecoration: 'none' }}
                            >
                              <div>{p.campaignName}</div>
                              {p.subTeamName && (
                                <small className="muted" style={{ fontSize: 11 }}>
                                  {p.subTeamName}
                                </small>
                              )}
                            </Link>
                          ) : (
                            <span className="muted">{p.subTeamName ?? '独立任务'}</span>
                          )}
                        </td>
                        <td>
                          <span className="mode-tag">{MODE_LABEL[p.mode]}</span>
                        </td>
                        <td>
                          {attention(p) ? <span style={{color:'#a34933'}}>最新版本{p.versions.latestStatus === 'BLOCKED' ? '待处理' : '生成失败'}</span>
                            : p.versions.running ? <span>出片中 · {p.versions.running} 条</span> : <Flow p={p} />}
                        </td>
                        <td>{p.creatorName ?? <span className="muted">—</span>}</td>
                        <td className="num">{p.versions?.count ?? 0}</td>
                        <td className="num muted p-upd">
                          {md(p.updatedAt)}
                          <span className="row-ops" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              aria-label={`重命名项目 ${p.name}`}
                              title="重命名"
                              onClick={() => setRenaming(p.id)}
                            >
                              <I n="edit" size="xs" />
                            </button>
                            <button
                              type="button"
                              aria-label={`移动项目 ${p.name}`}
                              title="移动到文件夹"
                              onClick={() => {
                                setMoveTo(p.folderId ?? '');
                                setErr('');
                                setMoving(p);
                              }}
                            >
                              <I n="folder" size="xs" />
                            </button>
                          </span>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <button type="button" className="share-link" onClick={() => void share(p)}>
                            分享 ›
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!shown.length && (
                      <tr className="is-empty">
                        <td colSpan={8}>{empty}</td>
                      </tr>
                    )}
                  </tbody>
                </table></div>
                <Pager
                  total={rows.length}
                  page={page}
                  size={size}
                  onPage={setPage}
                  onSize={(n) => {
                    setSize(n);
                    setPage(1);
                  }}
                />
              </section>}
            </>
          )}
        </main>
      </div>

      {createCampOpen && (
        <CreateCampaignModal
          subTeams={subTeams.filter((t) => campQuery.data?.canManageTeams || t.isMember)}
          onClose={() => setCreateCampOpen(false)}
          onCreated={async (id) => {
            await refreshCampaigns();
            setCreateCampOpen(false);
            navigate(`/campaigns/${id}`);
          }}
        />
      )}

      {moving && (
        <Dialog
          title="移动到文件夹"
          onClose={() => !busy && setMoving(null)}
          footer={
            <>
              <Btn variant="ghost" disabled={busy} onClick={() => setMoving(null)}>
                取消
              </Btn>
              <Btn variant="primary" busy={busy} onClick={() => void move()}>
                移动
              </Btn>
            </>
          }
        >
          <Field label={`把「${moving.name}」放进`} htmlFor="pj-move">
            <GySelect
              id="pj-move"
              className="gy-select"
              value={moveTo}
              onChange={(e) => setMoveTo(e.target.value)}
            >
              <option value="">未分类</option>
              {orderedFolders(folders).map((f) => (
                <option key={f.id} value={f.id}>
                  {folderPath(folders, f.id)}
                </option>
              ))}
            </GySelect>
          </Field>
          {err && <Notice tone="error">{err}</Notice>}
        </Dialog>
      )}
    </section>
  );
}

function CreateCampaignModal({
  subTeams,
  onClose,
  onCreated,
}: {
  subTeams: { id: string; name: string }[];
  onClose: () => void;
  onCreated: (campaignId: string) => Promise<void>;
}) {
  const { client, notify } = useWorkspace();
  const { products } = useLibrary();
  const [name, setName] = useState('');
  const [subTeamId, setSubTeamId] = useState(subTeams[0]?.id ?? '');
  const [period, setPeriod] = useState('2026.12.01 – 2026.12.15');
  const [description, setDescription] = useState('');
  const [selectedSkus, setSelectedSkus] = useState<string[]>(() =>
    products[0] ? [products[0].anchorId] : [],
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const toggleSku = (id: string) => {
    setSelectedSkus((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const submit = async () => {
    if (!name.trim()) return setErr('请输入活动项目名称，例如「Nike 男鞋双十二大促项目」');
    setBusy(true);
    setErr('');
    try {
      const created = await post<{ id: string; name: string }>(`/clients/${client.id}/campaigns`, {
        name: name.trim(),
        subTeamId: subTeamId || null,
        period: period.trim(),
        description: description.trim(),
        productAnchorIds: selectedSkus,
        status: 'ACTIVE',
      });
      notify(`活动项目「${created.name}」已创建`);
      await onCreated(created.id);
    } catch (e) {
      setErr(friendlyError(e));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="新建活动项目"
      width={560}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Btn variant="ghost" disabled={busy} onClick={onClose}>
            取消
          </Btn>
          <Btn variant="primary" busy={busy} onClick={() => void submit()}>
            创建并进入活动工作台
          </Btn>
        </>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
        <Field label="活动项目名称" htmlFor="new-camp-name">
          <input
            id="new-camp-name"
            className="gy-input"
            maxLength={100}
            placeholder="例如：Nike 男鞋双十二大促项目"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Field label="归属分团队" htmlFor="new-camp-team">
            <GySelect
              id="new-camp-team"
              className="gy-select"
              value={subTeamId}
              onChange={(e) => setSubTeamId(e.target.value)}
            >
              {subTeams.length ? (
                subTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))
              ) : (
                <option value="">默认品牌空间</option>
              )}
            </GySelect>
          </Field>
          <Field label="活动周期 / 档期" htmlFor="new-camp-period">
            <input
              id="new-camp-period"
              className="gy-input"
              maxLength={80}
              placeholder="例如：2026.12.01 – 2026.12.15"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            />
          </Field>
        </div>
        <Field label="活动简介（选填）" htmlFor="new-camp-desc">
          <textarea
            id="new-camp-desc"
            className="gy-textarea"
            rows={2}
            maxLength={500}
            placeholder="说明本次营销活动的核心目标、主推卖点与投放节奏"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <div>
          <span className="gy-label" style={{ display: 'block', marginBottom: 6 }}>
            首批引入商品 SKU（可多选，创建后可随时增减）
          </span>
          <div className="cmp-pick-list" style={{ maxHeight: 200 }}>
            {products.map((p) => {
              const on = selectedSkus.includes(p.anchorId);
              return (
                <div
                  key={p.anchorId}
                  className={`cmp-pick-row${on ? ' is-on' : ''}`}
                  role="checkbox"
                  aria-checked={on}
                  tabIndex={0}
                  onClick={() => toggleSku(p.anchorId)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && toggleSku(p.anchorId)}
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
                  {on && <Check size={14} color="#0f172a" />}
                </div>
              );
            })}
          </div>
        </div>
        {err && <Notice tone="error">{err}</Notice>}
      </div>
    </Dialog>
  );
}
