import {Star} from 'lucide-react';
import {useWorkspace} from '../../components/UI';
import Compare from './Compare';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FolderCheck,
  Loader2,
  Radio,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { fileUrl, jobUrl } from '../../api';
import type { VideoItem } from '../library/data';
import type { AspectRatio } from './DirectStudio';

export interface StudioGenerationTask {
  previewImage?:string;variantNames?:string[];
  mode?: 'ONE_CLICK'|'FRAMEWORK'|'REMAKE'|'STORY';
  taskId: string;
  roundNo: number;
  createdAt: string;
  startedAt: number;
  count: number;
  duration: number;
  ratio: AspectRatio;
  resolution: string;
  modelName: string;
  productName: string;
  isLive3s: boolean;
  status: 'running' | 'failed';
  progress: number;
  stageLabel: string;
  etaSec: number;
  errorMessage?: string;
}

export interface StudioBatchGroup {
  variantNames?:string[];
  batchId: string;
  roundNo: number;
  createdAt: string;
  projectId: string;
  campaignId?: string | null;
  videos: VideoItem[];
  meta: {
    family: string;
    duration: number;
    ratio: string;
    resolution: string;
    count: number;
    channel: string;
    brandExclusiveOnly?: boolean;
    voiceMode?: string;
  };
}

type FeedFilter = 'favorites' | 'all' | 'live3s' | 'session';

function isLiveEligible(v: Pick<VideoItem, 'duration'>): boolean {
  return Math.round(v.duration) === 3;
}

function getQcMeta(v: VideoItem): { label: string; cls: string } {
  if (v.verdict?.use === 'USABLE') return { label: '可投放', cls: 'is-usable' };
  if (v.verdict?.use === 'DISCARDED') return { label: '废弃', cls: 'is-discarded' };
  if (v.verdict?.rating === 'BAD') return { label: '需修改', cls: 'is-fix' };
  return { label: '待审', cls: 'is-pending' };
}

/**
 * 即梦 / TapNow 电影级纯净画廊作品砖：
 * - 静息态零中心遮挡：无居中大播放圆钮，完整呈现商品与光影画面
 * - 悬停态丝滑推镜 + 自动静音循环预览；3s Live 卡片触发苹果实况级同心圆微脉冲
 * - 底部浮现深色磨砂操作坞（精修 / 导出 Live / 下载 / 剪映 / 入库）
 */
function GalleryMediaTile({
  star,
  clientId,
  video,
  checked,
  anySelected,
  isNewSession,
  publishing,
  exportBusy,
  liveExportBusy,
  onToggleCheck,
  onInspect,
  onExportLive,
  onExportJianying,
  onTogglePublish,
}: {
  clientId: string;
  star?:{saved:boolean;toggle:()=>void};
  video: VideoItem;
  checked: boolean;
  anySelected: boolean;
  isNewSession: boolean;
  publishing: boolean;
  exportBusy: boolean;
  liveExportBusy: boolean;
  onToggleCheck: () => void;
  onInspect: () => void;
  onExportLive: () => void;
  onExportJianying: () => void;
  onTogglePublish: () => void;
}) {
  const vidRef = useRef<HTMLVideoElement>(null);
  const [hoverPlaying, setHoverPlaying] = useState(false);
  const canLive = isLiveEligible(video);
  const qc = getQcMeta(video);
  const isPub = !!video.publishedToAssetLib;

  const startHoverPlay = () => {
    const el = vidRef.current;
    if (!el) return;
    el.muted = true;
    void el
      .play()
      .then(() => setHoverPlaying(true))
      .catch(() => {});
  };

  const stopHoverPlay = () => {
    const el = vidRef.current;
    if (!el) return;
    el.pause();
    el.currentTime = 0;
    setHoverPlaying(false);
  };

  const title = video.product?.name || video.note || video.projectName || '视频成片';
  const metaLine = [video.ratio, video.resolution, qc.label, isPub ? '已入库' : '']
    .filter(Boolean)
    .join(' · ');

  return (
    <article
      className={`ds-tile${checked ? ' is-checked' : ''}${anySelected ? ' is-selecting' : ''}${isNewSession ? ' is-fresh' : ''}${hoverPlaying ? ' is-playing' : ''}`}
    >
      <div
        className="ds-tile-stage"
        style={star?{aspectRatio:(video.ratio||'9:16').replace(':','/')}:undefined}
        onMouseEnter={startHoverPlay}
        onMouseLeave={stopHoverPlay}
        onClick={onInspect}
        role="button"
        tabIndex={0}
        aria-label={`进入 ${title} 审片与局部重绘`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onInspect();
          }
        }}
      >
        <video
          ref={vidRef}
          className="ds-tile-video"
          src={jobUrl(clientId, video.id)}
          poster={video.product?.coverId ? fileUrl(clientId, video.product.coverId) : undefined}
          muted
          loop
          playsInline
          preload="metadata"
        />
        <div className="ds-tile-scrim" aria-hidden="true" />
        {star&&<button className="fine-star" aria-pressed={star.saved} aria-label={star.saved?'取消收藏':'收藏作品'} onKeyDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();star.toggle()}}><Star size={16} fill={star.saved?'currentColor':'none'}/></button>}

        {/* 左上角柔和圆形多选点（静息隐藏，悬停或多选态浮现） */}
        <button
          type="button"
          className={`ds-tile-check${checked ? ' is-checked' : ''}`}
          aria-label={checked ? `取消勾选 ${title}` : `勾选 ${title}`}
          aria-pressed={checked}
          onClick={(e) => {
            e.stopPropagation();
            onToggleCheck();
          }}
        >
          {checked && <Check size={12} strokeWidth={2.6} aria-hidden="true" />}
        </button>

        {/* 右上角轻玻璃时长 / 暖金极光 LIVE 徽章 */}
        <div className="ds-tile-badge num">
          {canLive ? (
            <span
              className={`ds-tile-live${hoverPlaying ? ' is-pulsing' : ''}`}
              title="3 秒视频已自动解锁 Live 实况图导出，悬停即预览实况动态"
            >
              <Radio size={10} aria-hidden="true" />
              <span>LIVE · 3s</span>
            </span>
          ) : (
            <span className="ds-tile-dur">{video.duration}s</span>
          )}
        </div>

        {/* 悬停浮现：底部磨砂玻璃操作坞 */}
        <div className="ds-tile-dock" onClick={(e) => e.stopPropagation()}>
          {canLive ? (
            <button
              type="button"
              className="ds-dock-pill is-live"
              disabled={liveExportBusy}
              title="按 3 秒实况图规范打包导出（封面静帧 + 3s 动态流）"
              onClick={onExportLive}
            >
              <Radio size={11} aria-hidden="true" />
              <span>{liveExportBusy ? '打包中…' : '导出 Live'}</span>
            </button>
          ) : (
            <button type="button" className="ds-dock-pill" onClick={onInspect}>
              <SlidersHorizontal size={11} aria-hidden="true" />
              <span>精修</span>
            </button>
          )}

          <div className="ds-dock-icons">
            {canLive && (
              <button
                type="button"
                className="ds-dock-ico"
                title="审片与局部重绘"
                aria-label="审片与局部重绘"
                onClick={onInspect}
              >
                <SlidersHorizontal size={12} aria-hidden="true" />
              </button>
            )}
            <a
              className="ds-dock-ico"
              href={jobUrl(clientId, video.id, 'mp4', true)}
              download={`${video.code || video.id}.mp4`}
              title="下载 MP4"
              aria-label="下载 MP4"
            >
              <Download size={12} aria-hidden="true" />
            </a>
            <button
              type="button"
              className="ds-dock-ico"
              disabled={exportBusy}
              title="导出剪映草稿"
              aria-label="导出剪映草稿"
              onClick={onExportJianying}
            >
              <Scissors size={12} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`ds-dock-ico${isPub ? ' is-done' : ''}`}
              disabled={publishing}
              title={isPub ? '已入库（点击移出）' : '导入资产库'}
              aria-label={isPub ? '移出资产库' : '导入资产库'}
              onClick={onTogglePublish}
            >
              {isPub ? (
                <FolderCheck size={12} aria-hidden="true" />
              ) : (
                <UploadCloud size={12} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* 下方极简双行文字（无边框、无胶囊堆叠） */}
      <div className="ds-tile-caption">
        <div className="ds-tile-title-row">
          <b title={title}>{title}</b>
          <span className={`ds-qc-dot ${qc.cls}`} title={`质检：${qc.label}`} />
        </div>
        <span className="ds-tile-meta num" title={metaLine}>
          {metaLine}
        </span>
      </div>
    </article>
  );
}

/**
 * 阶段二：同位生长（In-Place Morph）4:5 极光呼吸占位砖
 * 与最终成片完全同尺寸同网格，渲染完成瞬间无缝替换为成品，零跳变
 */
function MorphingTaskTile({
  task,
  slotIndex,
  onCancel,
}: {
  task: StudioGenerationTask;
  slotIndex: number;
  onCancel: () => void;
}) {
  const pct = Math.min(98, Math.max(8, Math.round(task.progress)));
  return (
    <article className={`ds-tile ds-morph-tile${task.isLive3s ? ' is-live' : ''}`}>
      <div className="ds-morph-stage">
        <div className="ds-morph-aurora" aria-hidden="true" />
        <div className="ds-morph-grain" aria-hidden="true" />

        <div className="ds-tile-badge num">
          {task.isLive3s ? (
            <span className="ds-tile-live is-pulsing">
              <Radio size={10} aria-hidden="true" />
              <span>LIVE · 3s</span>
            </span>
          ) : (
            <span className="ds-tile-dur">{task.duration}s</span>
          )}
        </div>

        <button
          type="button"
          className="ds-morph-cancel"
          title="取消该轮任务"
          aria-label="取消该轮任务"
          onClick={onCancel}
        >
          <X size={12} aria-hidden="true" />
        </button>

        <div className="ds-morph-center">
          <span className="ds-morph-orb" aria-hidden="true">
            <Loader2 size={16} className="ds-spin" />
          </span>
          <b className="ds-morph-stage-txt">{task.stageLabel}</b>
          <span className="ds-morph-pct num">
            {pct}%{task.etaSec > 0 ? ` · 约 ${task.etaSec}s` : ''}
          </span>
        </div>

        <div className="ds-morph-bar-track" aria-hidden="true">
          <div className="ds-morph-bar-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="ds-tile-caption">
        <div className="ds-tile-title-row">
          <b title={task.productName}>
            {task.productName}
            {task.count > 1 ? ` #${slotIndex + 1}` : ''}
          </b>
          <span className="ds-morph-round num">第 {task.roundNo} 轮</span>
        </div>
        <span className="ds-tile-meta num">
          {task.ratio} · {task.resolution} · {task.modelName}
        </span>
      </div>
    </article>
  );
}

export default function StudioCanvasFeed({
  clientId,
  ratio,
  duration,
  resolution,
  count,
  liveMode,
  effectiveCompiledPrompt,
  isCustomPrompt,
  promptOutOfSync = false,
  onChangeCompiledPrompt,
  onResetAutoPrompt,
  onCopyCompiledPrompt,
  tasks,
  onCancelTask,
  onDismissTask,
  hasPendingDraft,
  draftShotCount,
  onOpenDraftReview,
  onDiscardDraft,
  batches,
  historyVideos,
  historyPending,
  selectedCampaignName,
  publishingId,
  exportBusy,
  liveExportBusy,
  canLaunchNow,
  currentOnly,
  onReuseRound,
  onQuickGenerate,
  onEnableLiveMode,
  onInspectVideo,
  onTogglePublish,
  onBatchPublish,
  onExportJianying,
  onExportLive,
}: {
  clientId: string;
  ratio: AspectRatio;
  duration: number;
  resolution: string;
  count: number;
  liveMode: boolean;
  effectiveCompiledPrompt: string;
  isCustomPrompt: boolean;
  promptOutOfSync?: boolean;
  onChangeCompiledPrompt: (next: string) => void;
  onResetAutoPrompt: () => void;
  onCopyCompiledPrompt: () => void;
  tasks: StudioGenerationTask[];
  onCancelTask: (taskId: string) => void;
  onDismissTask: (taskId: string) => void;
  hasPendingDraft: boolean;
  draftShotCount: number;
  onOpenDraftReview: () => void;
  onDiscardDraft: () => void;
  batches: StudioBatchGroup[];
  historyVideos: VideoItem[];
  historyPending: boolean;
  selectedCampaignName: string | null;
  publishingId: string | null;
  exportBusy: boolean;
  liveExportBusy: boolean;
  canLaunchNow: boolean;
  currentOnly?:boolean;
  onReuseRound?:(batchId:string,variation?:string)=>void;
  onQuickGenerate: () => void;
  onEnableLiveMode: () => void;
  onInspectVideo: (video: VideoItem, batchId?: string) => void;
  onTogglePublish: (video: VideoItem, next: boolean) => Promise<void>;
  onBatchPublish: (ids: string[]) => Promise<void>;
  onExportJianying: (ids: string[]) => Promise<void>;
  onExportLive: (ids: string[]) => Promise<void>;
}) {
  // 默认完全收敛实时指令浮层，把首屏 100% 让给纯粹画廊；按需点击右上角展开微调
  const [comparing,setComparing]=useState(false);
  const [density,setDensity] = useState(()=>{try{return localStorage.getItem('gy-gallery-size') || '中'}catch{return '中'}});
  const [promptOpen, setPromptOpen] = useState(false);
  const [tasksHidden, setTasksHidden] = useState(false);
  const [filter, setFilter] = useState<FeedFilter>(currentOnly?'session':'all');
  const {username}=useWorkspace();
  const favKey=JSON.stringify(['gy:simple-favs',clientId,username]);
  const [favorites,setFavorites]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem(favKey)||'[]')}catch{return []}});
  function star(id:string){
    const saved=favorites.includes(id);
    return onReuseRound?{saved,toggle:()=>{
      const next=saved?favorites.filter(x=>x!==id):[...favorites,id];
      setFavorites(next);try{localStorage.setItem(favKey,JSON.stringify(next))}catch{}
    }}:undefined;
  }
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Esc 退出多选态或收起指令浮层
  useEffect(() => {
    if (selectedIds.length === 0 && !promptOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT') {
        if (promptOpen) setPromptOpen(false);
        return;
      }
      if (promptOpen) {
        setPromptOpen(false);
      } else if (selectedIds.length > 0) {
        setSelectedIds([]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedIds.length, promptOpen]);

  const sessionVideoIds = useMemo(() => {
    const s = new Set<string>();
    for (const b of batches) {
      for (const v of b.videos) s.add(v.id);
    }
    return s;
  }, [batches]);

  const dedupedHistory = useMemo(
    () => historyVideos.filter((v) => v.hasOutput && !sessionVideoIds.has(v.id)),
    [historyVideos, sessionVideoIds],
  );

  const allVideos = useMemo(() => {
    const list: VideoItem[] = [];
    for (const b of batches) list.push(...b.videos);
    list.push(...dedupedHistory);
    return list;
  }, [batches, dedupedHistory]);

  const live3sCount = useMemo(() => allVideos.filter(isLiveEligible).length, [allVideos]);
  const sessionTotalCount = useMemo(
    () => batches.reduce((sum, b) => sum + b.videos.length, 0),
    [batches],
  );

  const filteredBatches = useMemo(() => {
    return batches
      .map((b) => ({
        ...b,
        videos: b.videos.filter((v) => (filter==='favorites'?favorites.includes(v.id):filter === 'live3s' ? isLiveEligible(v) : true)),
      }))
      .filter((b) => b.videos.length > 0);
  }, [batches, filter,favorites]);

  const filteredHistory = useMemo(() => {
    if(filter==='favorites')return dedupedHistory.filter(v=>favorites.includes(v.id));
    if (filter === 'session') return [];
    if (filter === 'live3s') return dedupedHistory.filter(isLiveEligible);
    return dedupedHistory;
  }, [dedupedHistory, filter,favorites]);

  const visibleVideoIds = useMemo(() => {
    const ids: string[] = [];
    for (const b of filteredBatches) {
      for (const v of b.videos) ids.push(v.id);
    }
    for (const v of filteredHistory) ids.push(v.id);
    return ids;
  }, [filteredBatches, filteredHistory]);

  const videoMap = useMemo(() => {
    const m = new Map<string, VideoItem>();
    for (const v of allVideos) m.set(v.id, v);
    return m;
  }, [allVideos]);

  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => videoMap.has(id)),
    [selectedIds, videoMap],
  );

  const selectedLiveIds = useMemo(
    () =>
      validSelectedIds.filter((id) => {
        const v = videoMap.get(id);
        return v ? isLiveEligible(v) : false;
      }),
    [validSelectedIds, videoMap],
  );

  useEffect(()=>{if(onReuseRound)setSelectedIds([])},[filter]);
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAllVisible = () => {
    const allIn =
      visibleVideoIds.length > 0 && visibleVideoIds.every((id) => validSelectedIds.includes(id));
    if (allIn) {
      setSelectedIds((prev) => prev.filter((id) => !visibleVideoIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleVideoIds])));
    }
  };

  const selectAllLive3s = () => {
    const liveIds = allVideos.filter(isLiveEligible).map((v) => v.id);
    setSelectedIds(liveIds);
  };

  const triggerBatchDownload = () => {
    validSelectedIds.forEach((id, idx) => {
      const v = videoMap.get(id);
      if (!v) return;
      window.setTimeout(() => {
        const a = document.createElement('a');
        a.href = jobUrl(clientId, v.id, 'mp4', true);
        a.download = `${v.code || v.id}.mp4`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }, idx * 180);
    });
  };

  const runningTasks = useMemo(() => tasks.filter((t) => t.status === 'running'), [tasks]);
  const failedTasks = useMemo(() => tasks.filter((t) => t.status === 'failed'), [tasks]);
  const runningSlotCount = useMemo(
    () => runningTasks.reduce((sum, t) => sum + t.count, 0),
    [runningTasks],
  );

  const allVisibleSelected =
    visibleVideoIds.length > 0 && visibleVideoIds.every((id) => validSelectedIds.includes(id));

  return (
    <div data-density={density} className="ds-gallery-stage" aria-label="极简创作画布与成片画廊">
      {/* 单行极简画廊头：纯排版下划线 Tab + 右侧按需指令入口与轻操作 */}
      {comparing && allVideos.length>=2 && <Compare videos={allVideos} initial={validSelectedIds} close={()=>setComparing(false)}/>}
      <header className="ds-gallery-head">
        <div className="ds-gallery-tabs" role="tablist" aria-label="成片视图筛选">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`ds-gal-tab${filter === 'all' ? ' is-active' : ''}`}
            onClick={() => setFilter('all')}
          >
            <span>全部作品</span>
            <small className="num">{allVideos.length}</small>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'live3s'}
            className={`ds-gal-tab${filter === 'live3s' ? ' is-active' : ''}`}
            onClick={() => setFilter('live3s')}
          >
            <Radio size={11} aria-hidden="true" />
            <span>3s Live</span>
            <small className="num">{live3sCount}</small>
          </button>
          {onReuseRound&&<button role="tab" aria-selected={filter==='favorites'} className={'ds-gal-tab'+(filter==='favorites'?' is-active':'')} onClick={()=>setFilter('favorites')}>收藏</button>}
          {sessionTotalCount > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'session'}
              className={`ds-gal-tab${filter === 'session' ? ' is-active' : ''}`}
              onClick={() => setFilter('session')}
            >
              <span>本次创作</span>
              <small className="num">{sessionTotalCount}</small>
            </button>
          )}
        </div>

        <div className="ds-gallery-head-right">
          {allVideos.length>=2 && <button className="ds-text-act" onClick={()=>setComparing(true)}>对照审片</button>}
          <div className="ar-switch" aria-label="作品尺寸">{['小','中','大'].map(d=><button key={d} aria-label={'作品尺寸'+d} aria-pressed={d===density} onClick={()=>{setDensity(d);try{localStorage.setItem('gy-gallery-size',d)}catch{}}}>{d}</button>)}</div>
          {runningTasks.length > 0 && tasksHidden && (
            <button
              type="button"
              className="ds-running-chip num"
              onClick={() => setTasksHidden(false)}
            >
              <Loader2 size={11} className="ds-spin" aria-hidden="true" />
              <span>{runningSlotCount} 条后台生成中 · 展开</span>
            </button>
          )}

          {live3sCount > 0 && (
            <button
              type="button"
              className="ds-text-act is-live"
              title="一键全选所有 3 秒成片用于批量导出 Live 实况图"
              onClick={selectAllLive3s}
            >
              <Radio size={12} aria-hidden="true" />
              <span>批量选 Live ({live3sCount})</span>
            </button>
          )}

          {visibleVideoIds.length > 0 && (
            <button
              type="button"
              className="ds-text-act"
              onClick={toggleSelectAllVisible}
            >
              {allVisibleSelected ? '取消全选' : '全选'}
            </button>
          )}

          <button
            type="button"
            className={`ds-text-act ds-prompt-trigger${promptOpen ? ' is-open' : ''}${promptOutOfSync ? ' is-drift' : ''}`}
            aria-expanded={promptOpen}
            title={
              promptOutOfSync
                ? '左侧商品或参数已变更，点击核对或重新同步生成指令'
                : '查看或微调发送给模型的实时生成指令'
            }
            onClick={() => setPromptOpen((v) => !v)}
          >
            <Sparkles size={12} aria-hidden="true" />
            <span>生成指令</span>
            {(isCustomPrompt || promptOutOfSync) && (
              <span
                className={`ds-trigger-dot${promptOutOfSync ? ' is-warn' : ''}`}
                aria-hidden="true"
              />
            )}
          </button>
        </div>
      </header>

      {/* 按需唤醒的实时生成指令浮层（默认隐藏，把 100% 视觉焦点让给作品画廊；带参数脱钩保护） */}
      {promptOpen && (
        <section className="ds-prompt-popover" aria-label="实时视频生成指令">
          <div className="ds-prompt-pop-head">
            <div className="ds-prompt-pop-title">
              <b>实时生成指令</b>
              <span className={`ds-prompt-pop-tag${promptOutOfSync ? ' is-warn' : isCustomPrompt ? ' is-custom' : ''}`}>
                {promptOutOfSync
                  ? '左侧参数已变更 · 建议同步'
                  : isCustomPrompt
                    ? '手动微调中'
                    : '随左侧自动同步'}
              </span>
            </div>
            <div className="ds-prompt-pop-acts">
              {(isCustomPrompt || promptOutOfSync) && (
                <button
                  type="button"
                  className={`ds-ghost-mini-btn${promptOutOfSync ? ' is-warn-act' : ''}`}
                  onClick={onResetAutoPrompt}
                >
                  <RotateCcw size={11} aria-hidden="true" />
                  <span>重新同步</span>
                </button>
              )}
              <button
                type="button"
                className="ds-ghost-mini-btn"
                onClick={onCopyCompiledPrompt}
              >
                <Copy size={11} aria-hidden="true" />
                <span>复制</span>
              </button>
              <button
                type="button"
                className="ds-ghost-mini-btn"
                aria-label="收起生成指令"
                onClick={() => setPromptOpen(false)}
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          </div>

          <textarea
            id="ds-live-compiled-prompt"
            className="ds-ribbon-textarea"
            rows={5}
            value={effectiveCompiledPrompt}
            onChange={(e) => onChangeCompiledPrompt(e.target.value)}
            placeholder="在左侧选好商品与创意后自动拼装视频生成指令，可直接编辑微调…"
            spellCheck={false}
          />
          <div className="ds-ribbon-spec-note num">
            生效规格：{ratio} · {duration}s{liveMode || duration === 3 ? ' Live 实况图' : ''} · {resolution} · {count} 条
          </div>
        </section>
      )}

      {/* 画廊主体滚动区：待审脚本 → 失败提示 → 同位生长渲染网格 → 本次创作 → 历史作品 → 骨架/空态 */}
      <div className="ds-gallery-scroll">
        {hasPendingDraft && (
          <div className="ds-subtle-banner" role="status">
            <span>
              有待审核的分镜草稿（<strong className="num">{draftShotCount} 镜</strong>），确认后即可直接出片
            </span>
            <div className="ds-subtle-banner-acts">
              <button type="button" className="ds-batch-btn is-dark" onClick={onOpenDraftReview}>
                进入分镜审核
              </button>
              <button type="button" className="ds-ghost-mini-btn" onClick={onDiscardDraft}>
                放弃
              </button>
            </div>
          </div>
        )}

        {/* 失败任务提示 */}
        {failedTasks.length > 0 && (
          <div className="ds-fail-stack">
            {failedTasks.map((task) => (
              <div key={task.taskId} className="ds-fail-banner" role="alert">
                <span className="ds-fail-msg">
                  <AlertCircle size={14} aria-hidden="true" />
                  <b>{task.productName}</b>
                  <span>{task.errorMessage || '本次生成失败，请检查配置后重试。'}</span>
                </span>
                <button
                  type="button"
                  className="ds-ghost-mini-btn"
                  onClick={() => onDismissTask(task.taskId)}
                >
                  移除
                </button>
              </div>
            ))}
          </div>
        )}

        {/* 阶段二：画廊同位生长（In-Place Morph）—— 与成品完全同宽同高 4:5 极光流光卡，支持一键隐藏去处理其他项目 */}
        {runningTasks.length > 0 && !tasksHidden && (
          <section className="ds-gal-group ds-morph-group" aria-label="正在生成的作品">
            <header className="ds-gal-group-head">
              <div className="ds-gal-group-title">
                <b>正在创作</b>
                <span className="num">
                  {runningSlotCount} 条渲染中 · 可离开处理其他项目，完成后右上角 5 秒提醒
                </span>
              </div>
              <button
                type="button"
                className="ds-text-act"
                onClick={() => setTasksHidden(true)}
              >
                隐藏生成状态
              </button>
            </header>

            <div className="ds-tile-grid">
              {runningTasks.flatMap((task) =>
                Array.from({ length: task.count }).map((_, idx) => (
                  <MorphingTaskTile
                    key={`${task.taskId}-${idx}`}
                    task={task}
                    slotIndex={idx}
                    onCancel={() => onCancelTask(task.taskId)}
                  />
                )),
              )}
            </div>
          </section>
        )}

        {/* 阶段三：本次会话已完成批次（新生成瞬间带柔光出现） */}
        {filteredBatches.map((batch) => {
          const batchLiveIds = batch.videos.filter(isLiveEligible).map((v) => v.id);
          return (
            <section key={batch.batchId} className="ds-gal-group">
              <header className="ds-gal-group-head">
                <div className="ds-gal-group-title">
                  <b>第 {batch.roundNo} 轮创作</b>
                  <span className="num">
                    {batch.createdAt} · {batch.videos.length} 条 · {batch.meta.duration}s
                    {batch.meta.duration === 3 ? ' Live' : ''} · {batch.meta.ratio}
                  </span>
                </div>
                {onReuseRound&&<button className="ds-text-act" onClick={()=>onReuseRound(batch.batchId)}>复用本轮参数</button>}
                {batchLiveIds.length > 0 && (
                  <button
                    type="button"
                    className="ds-text-act is-live"
                    disabled={liveExportBusy}
                    onClick={() => void onExportLive(batchLiveIds)}
                  >
                    <Radio size={12} aria-hidden="true" />
                    <span>
                      {batchLiveIds.length > 1
                        ? `一键导出本批 Live (${batchLiveIds.length})`
                        : '导出 Live 实况图'}
                    </span>
                  </button>
                )}
              </header>

              <div className="ds-tile-grid">
                {batch.videos.map((v,i) => (
                  <div key={v.id} className={onReuseRound?"sx-result":"sx-plain"}>
                  <GalleryMediaTile star={star(v.id)}
                    key={v.id}
                    clientId={clientId}
                    video={v}
                    checked={validSelectedIds.includes(v.id)}
                    anySelected={validSelectedIds.length > 0}
                    isNewSession
                    publishing={publishingId === v.id}
                    exportBusy={exportBusy}
                    liveExportBusy={liveExportBusy}
                    onToggleCheck={() => toggleSelect(v.id)}
                    onInspect={() => onInspectVideo(v, batch.batchId)}
                    onExportLive={() => void onExportLive([v.id])}
                    onExportJianying={() => void onExportJianying([v.id])}
                    onTogglePublish={() => void onTogglePublish(v, !v.publishedToAssetLib)}
                  />
                  {onReuseRound && <button className="sx-remix" onClick={()=>onReuseRound(batch.batchId,batch.variantNames?.[i])}><b>{String.fromCharCode(65+i)} · {batch.variantNames?.[i] || "原始创意"}</b><span>再创作 ↗</span></button>}
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {/* 历史沉淀作品画廊 */}
        {filteredHistory.length > 0 && (
          <section className="ds-gal-group">
            <header className="ds-gal-group-head">
              <div className="ds-gal-group-title">
                <b>{selectedCampaignName ? `${selectedCampaignName} · 历史作品` : '近期作品'}</b>
                <span className="num">共 {filteredHistory.length} 条</span>
              </div>
            </header>

            <div className="ds-tile-grid">
              {filteredHistory.map((v) => (
                <GalleryMediaTile star={star(v.id)}
                  key={v.id}
                  clientId={clientId}
                  video={v}
                  checked={validSelectedIds.includes(v.id)}
                  anySelected={validSelectedIds.length > 0}
                  isNewSession={false}
                  publishing={publishingId === v.id}
                  exportBusy={exportBusy}
                  liveExportBusy={liveExportBusy}
                  onToggleCheck={() => toggleSelect(v.id)}
                  onInspect={() => onInspectVideo(v)}
                  onExportLive={() => void onExportLive([v.id])}
                  onExportJianying={() => void onExportJianying([v.id])}
                  onTogglePublish={() => void onTogglePublish(v, !v.publishedToAssetLib)}
                />
              ))}
            </div>
          </section>
        )}

        {/* 初次加载骨架屏（零空白闪动） */}
        {historyPending && visibleVideoIds.length === 0 && runningTasks.length === 0 && (
          <div className="ds-tile-grid" aria-label="正在加载作品画廊">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="ds-tile ds-skeleton-tile" aria-hidden="true">
                <div className="ds-skeleton-stage" />
                <div className="ds-skeleton-line is-title" />
                <div className="ds-skeleton-line is-meta" />
              </div>
            ))}
          </div>
        )}

        {filter==='favorites'&&!visibleVideoIds.length&&<p className="fine-no">还没有收藏，点击作品上的星标即可收藏。</p>}
        {!historyPending && filter!=="favorites" && tasks.length === 0 && visibleVideoIds.length === 0 && (
          <div className="ds-gal-empty">
            <div className="ds-gal-empty-mark" aria-hidden="true">
              {filter === 'live3s' ? <Radio size={20} /> : <Sparkles size={20} />}
            </div>
            <h3>{filter === 'live3s' ? '还没有 3 秒 Live 实况图' : '你的光影创作画布'}</h3>
            <p>
              {filter === 'live3s'
                ? '在左侧切换到「Live 实况图 · 3s」即可直接生成，完成后自动解锁单条与批量实况图导出。'
                : '在左侧选好商品并描述一句创意，按 ⌘↵ 或点击生成，成片将直接在此画廊原位呈现。'}
            </p>
            <div className="ds-gal-empty-acts">
              {filter === 'live3s' && !liveMode ? (
                <button
                  type="button"
                  className="ds-batch-btn is-live"
                  onClick={onEnableLiveMode}
                >
                  <Radio size={12} aria-hidden="true" />
                  <span>切换至 3s Live 实况图</span>
                </button>
              ) : null}
              <button
                type="button"
                className="ds-batch-btn is-dark"
                disabled={!canLaunchNow}
                onClick={onQuickGenerate}
              >
                <Sparkles size={12} aria-hidden="true" />
                <span>
                  立即生成 {count} 条{liveMode || duration === 3 ? ' Live 实况图' : '视频成片'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 底部居中悬浮深色玻璃批量交付坞（Figma / Linear 风格，零布局跳动） */}
      {validSelectedIds.length > 0 && (
        <div className="ds-float-dock-wrap">
          <div className="ds-float-batch" role="region" aria-label="批量导出与管理">
            <span className="ds-float-batch-count num">
              已选 <b>{validSelectedIds.length}</b> 条
              {selectedLiveIds.length > 0 ? ` · ${selectedLiveIds.length} 条可导 Live` : ''}
            </span>
            <span className="ds-float-sep" aria-hidden="true" />
            <div className="ds-float-batch-acts">
              {onReuseRound&&validSelectedIds.length===2&&<button className="ds-fbar-btn" onClick={()=>setComparing(true)}>对照审片</button>}
              <button
                type="button"
                className="ds-fbar-btn is-live"
                disabled={liveExportBusy || selectedLiveIds.length === 0}
                title={
                  selectedLiveIds.length > 0
                    ? `批量导出 ${selectedLiveIds.length} 条 3 秒 Live 实况图`
                    : '仅时长为 3s 的成片支持导出 Live 实况图'
                }
                onClick={() => void onExportLive(selectedLiveIds)}
              >
                <Radio size={12} aria-hidden="true" />
                <span>
                  {liveExportBusy
                    ? '打包 Live 中…'
                    : selectedLiveIds.length > 0
                      ? `批量导出 Live (${selectedLiveIds.length})`
                      : '导出 Live（需 3s）'}
                </span>
              </button>
              <button
                type="button"
                className="ds-fbar-btn"
                disabled={publishingId === 'BATCH'}
                onClick={() => void onBatchPublish(validSelectedIds)}
              >
                <UploadCloud size={12} aria-hidden="true" />
                <span>入库</span>
              </button>
              <button
                type="button"
                className="ds-fbar-btn"
                onClick={triggerBatchDownload}
              >
                <Download size={12} aria-hidden="true" />
                <span>下载</span>
              </button>
              <button
                type="button"
                className="ds-fbar-btn"
                disabled={exportBusy}
                onClick={() => void onExportJianying(validSelectedIds)}
              >
                <Scissors size={12} aria-hidden="true" />
                <span>{exportBusy ? '打包中…' : '剪映'}</span>
              </button>
              <button
                type="button"
                className="ds-fbar-close"
                title="取消多选 (Esc)"
                aria-label="取消多选"
                onClick={() => setSelectedIds([])}
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
