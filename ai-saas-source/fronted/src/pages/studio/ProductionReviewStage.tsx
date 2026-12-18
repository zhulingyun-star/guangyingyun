import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Flag,
  FolderCheck,
  Pause,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Scissors,
  Square,
  Trash2,
  UploadCloud,
  Wand2,
} from 'lucide-react';
import { fileUrl, jobUrl } from '../../api';
import type { Segment } from '../projects/data';
import type { VideoItem } from '../library/data';

export type QcStatus = 'USABLE' | 'NEEDS_FIX' | 'DISCARDED' | 'PENDING';

export interface ReviewBatchInfo {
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
    channel: string;
    brandExclusiveOnly?: boolean;
    voiceMode?: string;
  };
}

interface ParsedTimelineSeg {
  key: string;
  index: number;
  rawTitle: string;
  cleanTitle: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  revision: number;
  text: string;
  visualPart: string;
  spokenPart: string;
}

const ISSUE_TAGS = [
  '画面穿帮',
  '商品变形',
  '口播语速',
  '字幕遮挡',
  '动作生硬',
  '景别构图',
] as const;

function formatTimecode(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const whole = Math.floor(rem);
  const tenth = Math.floor((rem - whole) * 10);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenth}`;
}

function getQcStatus(v: VideoItem): QcStatus {
  if (v.verdict?.use === 'USABLE') return 'USABLE';
  if (v.verdict?.use === 'DISCARDED') return 'DISCARDED';
  if (v.verdict?.rating === 'BAD') return 'NEEDS_FIX';
  return 'PENDING';
}

function getQcLabel(st: QcStatus): string {
  if (st === 'USABLE') return '可投放';
  if (st === 'NEEDS_FIX') return '需修改';
  if (st === 'DISCARDED') return '废弃';
  return '待审';
}

function parseTimelineSegments(video: VideoItem): ParsedTimelineSeg[] {
  const total = Math.max(1, video.duration || 15);
  const rawSegs: Segment[] =
    video.segments && video.segments.length > 0
      ? video.segments
      : [{ key: 's1', title: `主镜头 · 0–${total}s`, text: video.note || video.projectName }];

  const avg = total / rawSegs.length;
  return rawSegs.map((s, idx) => {
    const revMatch = s.title.match(/\[v(\d+)\]$/);
    const revision = revMatch ? Number(revMatch[1]) : 1;
    const withoutRev = s.title.replace(/\s*\[v\d+\]$/, '');
    const timeMatch = withoutRev.match(/(\d+(?:\.\d+)?)\s*[–\-~]\s*(\d+(?:\.\d+)?)\s*s/i);
    const startSec = timeMatch ? Number(timeMatch[1]) : Math.round(idx * avg * 10) / 10;
    const endSec = timeMatch
      ? Math.min(total, Number(timeMatch[2]))
      : idx === rawSegs.length - 1
        ? total
        : Math.round((idx + 1) * avg * 10) / 10;
    const cleanTitle = withoutRev
      .replace(/[·•]\s*\d+(?:\.\d+)?\s*[–\-~]\s*\d+(?:\.\d+)?\s*s/i, '')
      .replace(/[（(]\d+(?:\.\d+)?\s*[–\-~]\s*\d+(?:\.\d+)?\s*s[）)]/i, '')
      .trim();
    const [visualPart, spokenPart] = s.text.split('｜口播：');

    return {
      key: s.key || `s${idx + 1}`,
      index: idx + 1,
      rawTitle: s.title,
      cleanTitle: cleanTitle || `第 ${idx + 1} 镜`,
      startSec,
      endSec: Math.max(startSec + 0.5, endSec),
      durationSec: Math.max(0.5, endSec - startSec),
      revision,
      text: s.text,
      visualPart: visualPart || s.text,
      spokenPart: spokenPart || '',
    };
  });
}

export default function ProductionReviewStage({
  clientId,
  batches,
  activeBatch,
  initialVideoId,
  onSelectBatch,
  onRemix,
  onBackToFeed,
  publishingId,
  qcBusyId,
  exportBusy,
  liveExportBusy = false,
  regenBusyKey,
  onTogglePublish,
  onBatchPublish,
  onQcTag,
  onExportJianying,
  onExportLive,
  onRegenerateSegment,
  onCopyPrompt,
  onLoadBackToReview,
  onOpenDetail,
}: {
  clientId: string;
  batches: ReviewBatchInfo[];
  activeBatch: ReviewBatchInfo;
  initialVideoId?: string;
  onSelectBatch: (batchId: string) => void;
  onRemix?:(video:VideoItem,at:number)=>void;
  onBackToFeed?: () => void;
  publishingId: string | null;
  qcBusyId: string | null;
  exportBusy: boolean;
  liveExportBusy?: boolean;
  regenBusyKey: string | null;
  onTogglePublish: (v: VideoItem, next: boolean) => Promise<void>;
  onBatchPublish: (ids: string[]) => Promise<void>;
  onQcTag: (ids: string[], status: QcStatus, reason?: string) => Promise<void>;
  onExportJianying: (ids: string[]) => Promise<void>;
  onExportLive?: (ids: string[]) => Promise<void>;
  onRegenerateSegment: (
    videoId: string,
    segmentKey: string,
    issueTags: string[],
    issueNote: string,
  ) => Promise<void>;
  onCopyPrompt: (text: string) => Promise<void>;
  onLoadBackToReview: (v: VideoItem) => void;
  onOpenDetail: (videoId: string) => void;
}) {
  const [activeVideoId, setActiveVideoId] = useState<string>(
    initialVideoId || activeBatch.videos[0]?.id || '',
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [markedSegKey, setMarkedSegKey] = useState<string | null>(null);
  const [issueTags, setIssueTags] = useState<string[]>([]);
  const [issueNote, setIssueNote] = useState('');
  const [qcReason, setQcReason] = useState('');
  const [promptOpen, setPromptOpen] = useState(false);

  // 外部聚焦指定成片时同步切换
  useEffect(() => {
    if (initialVideoId && activeBatch.videos.some((v) => v.id === initialVideoId)) {
      setActiveVideoId(initialVideoId);
    }
  }, [initialVideoId, activeBatch.videos]);

  // 播放器与时间轴双向同步状态
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSec, setPlaySec] = useState(0);
  const [mediaDur, setMediaDur] = useState(0);

  // 批次切换时同步激活第一条成片
  useEffect(() => {
    const exists = activeBatch.videos.some((v) => v.id === activeVideoId);
    if (!exists && activeBatch.videos[0]) {
      setActiveVideoId(activeBatch.videos[0].id);
    }
    setSelectedIds((prev) =>
      prev.filter((id) => activeBatch.videos.some((v) => v.id === id)),
    );
  }, [activeBatch, activeVideoId]);

  const activeVideo = useMemo(
    () => activeBatch.videos.find((v) => v.id === activeVideoId) ?? activeBatch.videos[0] ?? null,
    [activeBatch.videos, activeVideoId],
  );
  const activeIdx = activeVideo
    ? activeBatch.videos.findIndex((v) => v.id === activeVideo.id)
    : 0;
  const activeLetter = String.fromCharCode(65 + Math.max(0, activeIdx));

  const timelineSegs = useMemo(
    () => (activeVideo ? parseTimelineSegments(activeVideo) : []),
    [activeVideo],
  );

  // 切换成片时复位播放位置、备注与默认选中第一段
  useEffect(() => {
    setPlaySec(0);
    setIsPlaying(false);
    setMediaDur(activeVideo?.duration ?? 15);
    setQcReason(activeVideo?.verdict?.reason ?? '');
    setMarkedSegKey(null);
    setIssueTags([]);
    setIssueNote('');
  }, [activeVideo?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // 空格键快捷播放 / 暂停（输入备注或重绘指令时不拦截）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'BUTTON' ||
          el.isContentEditable)
      ) {
        return;
      }
      const vid = videoRef.current;
      if (!vid) return;
      e.preventDefault();
      if (vid.paused) {
        void vid.play().catch(() => {});
      } else {
        vid.pause();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!activeVideo) return null;

  const totalDur = Math.max(1, mediaDur > 0 ? mediaDur : activeVideo.duration || 15);
  const playPct = Math.min(100, Math.max(0, (playSec / totalDur) * 100));
  const activeQc = getQcStatus(activeVideo);
  const isPub = !!activeVideo.publishedToAssetLib;
  const isActiveLive3s = Math.round(activeVideo.duration) === 3;
  const selectedLiveIds = activeBatch.videos
    .filter((v) => selectedIds.includes(v.id) && Math.round(v.duration) === 3)
    .map((v) => v.id);
  const fullPrompt =
    activeVideo.compiledPrompt ||
    (activeVideo.segments ?? []).map((s) => `${s.title}：${s.text}`).join('\n');

  const markedSeg = timelineSegs.find((s) => s.key === markedSegKey) ?? null;

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const allSelected =
    activeBatch.videos.length > 0 && selectedIds.length === activeBatch.videos.length;

  const toggleSelectAll = () => {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(activeBatch.videos.map((v) => v.id));
  };

  const seekToSeconds = (sec: number) => {
    const clamped = Math.max(0, Math.min(totalDur, sec));
    setPlaySec(clamped);
    const el = videoRef.current;
    if (el && Number.isFinite(el.duration) && el.duration > 0) {
      el.currentTime = Math.min(el.duration, clamped);
    }
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const markSegmentAtCurrentTime = () => {
    const scaledSec = (playSec / totalDur) * (activeVideo.duration || totalDur);
    const hit =
      timelineSegs.find((s) => scaledSec >= s.startSec && scaledSec <= s.endSec) ??
      timelineSegs[0];
    if (hit) {
      setMarkedSegKey(hit.key);
    }
  };

  const toggleIssueTag = (tag: string) => {
    setIssueTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const triggerBatchDownload = () => {
    const targets = activeBatch.videos.filter((v) => selectedIds.includes(v.id));
    targets.forEach((v, idx) => {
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

  const handleSubmitRepair = async () => {
    if (!markedSeg) return;
    await onRegenerateSegment(activeVideo.id, markedSeg.key, issueTags, issueNote);
    setIssueTags([]);
    setIssueNote('');
  };

  return (
    <div className="ds-review-stage">
      {/* 顶部：返回创作流 + 轮次切换 + 成片切换带 + 批量勾选交付条 */}
      <div className="ds-rev-top">
        {(onBackToFeed || batches.length > 1) && (
          <div className="ds-rev-nav-row">
            {onBackToFeed && (
              <button
                type="button"
                className="ds-back-feed-btn"
                onClick={onBackToFeed}
              >
                <ChevronLeft size={14} aria-hidden="true" />
                <span>返回创作流</span>
              </button>
            )}
            {onRemix&&<button className="fine-remix-btn" onClick={()=>{videoRef.current?.pause();onRemix(activeVideo,playSec)}}>从这里再创作 ↗</button>}
            {batches.length > 1 && (
              <div className="ds-rev-rounds" role="tablist" aria-label="历史生成批次">
                {batches.map((b) => (
                  <button
                    key={b.batchId}
                    type="button"
                    role="tab"
                    aria-selected={b.batchId === activeBatch.batchId}
                    className={`ss-batch-tab${b.batchId === activeBatch.batchId ? ' is-active' : ''}`}
                    onClick={() => onSelectBatch(b.batchId)}
                  >
                    {b.roundNo > 0 ? `第 ${b.roundNo} 轮` : '历史成片'} · {b.videos.length} 条 ·{' '}
                    {b.createdAt}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="ds-filmstrip-bar">
          <div className="ds-filmstrip-list" role="tablist" aria-label="成片切换列表">
            {activeBatch.videos.map((v, idx) => {
              const letter = String.fromCharCode(65 + idx);
              const isAct = v.id === activeVideo.id;
              const checked = selectedIds.includes(v.id);
              const qc = getQcStatus(v);
              const is3s = Math.round(v.duration) === 3;
              return (
                <div
                  key={v.id}
                  className={`ds-clip-tab${isAct ? ' is-active' : ''}${checked ? ' is-checked' : ''}`}
                >
                  <button
                    type="button"
                    className="ds-clip-check"
                    aria-label={checked ? `取消勾选方案 ${letter}` : `勾选方案 ${letter}`}
                    aria-pressed={checked}
                    onClick={() => toggleSelectId(v.id)}
                  >
                    {checked ? <CheckSquare size={14} /> : <Square size={14} />}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isAct}
                    className="ds-clip-pick"
                    onClick={() => setActiveVideoId(v.id)}
                  >
                    <span className="ds-clip-name">方案 {letter}</span>
                    <span className={`ds-qc-dot is-${qc.toLowerCase()}`} />
                    <span className="ds-clip-qc">{getQcLabel(qc)}</span>
                    {is3s && (
                      <span className="ds-clip-live-flag" title="3s 视频已解锁 Live 实况图导出">
                        · Live 3s
                      </span>
                    )}
                    {v.publishedToAssetLib && (
                      <span className="ds-clip-flag" title="已导入资产库">
                        · 已入库
                      </span>
                    )}
                    {v.exportState === 'EXPORTED' && (
                      <span className="ds-clip-flag" title="已导出">
                        · 已导出
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            className="ds-undo-btn"
            onClick={toggleSelectAll}
          >
            {allSelected ? '取消全选' : `全选 (${activeBatch.videos.length})`}
          </button>
        </div>

        {/* 批量勾选操作栏（勾选 >=1 条时亮出） */}
        {selectedIds.length > 0 && (
          <div className="ds-batch-bar" role="region" aria-label="成片批量操作">
            <span className="ds-batch-count num">
              已选 {selectedIds.length} 条成片
              {selectedLiveIds.length > 0 ? ` · ${selectedLiveIds.length} 条支持 Live 3s` : ''}
            </span>
            <div className="ds-batch-acts">
              {onExportLive && selectedLiveIds.length > 0 && (
                <button
                  type="button"
                  className="ss-act-btn is-live-primary"
                  disabled={liveExportBusy}
                  onClick={() => void onExportLive(selectedLiveIds)}
                >
                  <Radio size={13} aria-hidden="true" />
                  <span>
                    {liveExportBusy
                      ? '打包 Live 中…'
                      : `批量导出 Live (${selectedLiveIds.length})`}
                  </span>
                </button>
              )}
              <button
                type="button"
                className="ss-act-btn"
                disabled={qcBusyId === 'BATCH'}
                onClick={() => void onQcTag(selectedIds, 'USABLE', '批量质检通过，可投放')}
              >
                <CheckCircle2 size={13} aria-hidden="true" />
                <span>批量标可投放</span>
              </button>
              <button
                type="button"
                className="ss-act-btn"
                disabled={publishingId === 'BATCH'}
                onClick={() => void onBatchPublish(selectedIds)}
              >
                <UploadCloud size={13} aria-hidden="true" />
                <span>批量入资产库</span>
              </button>
              <button
                type="button"
                className="ss-act-btn"
                onClick={triggerBatchDownload}
              >
                <Download size={13} aria-hidden="true" />
                <span>批量下载 MP4</span>
              </button>
              <button
                type="button"
                className="ss-act-btn is-primary"
                disabled={exportBusy}
                onClick={() => void onExportJianying(selectedIds)}
              >
                <Scissors size={13} aria-hidden="true" />
                <span>{exportBusy ? '打包中…' : '批量导剪映草稿'}</span>
              </button>
              <button
                type="button"
                className="ds-undo-btn"
                onClick={() => setSelectedIds([])}
              >
                清空
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 中部主审片区：左大播放器 + 右去框质检交付与提示词面板 */}
      <div className="ds-rev-main">
        {/* 左侧主播放器 */}
        <div className="ds-player-pane">
          <div className="ds-player-stage">
            <video
              ref={videoRef}
              key={`${activeVideo.id}-${activeVideo.updatedAt}`}
              className="ds-player-video"
              src={jobUrl(clientId, activeVideo.id)}
              poster={
                activeVideo.product?.coverId
                  ? fileUrl(clientId, activeVideo.product.coverId)
                  : undefined
              }
              playsInline
              preload="metadata"
              onLoadedMetadata={(e) => {
                const d = e.currentTarget.duration;
                if (Number.isFinite(d) && d > 0) setMediaDur(d);
              }}
              onTimeUpdate={(e) => setPlaySec(e.currentTarget.currentTime)}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
              onClick={togglePlay}
            />
          </div>

          <div className="ds-player-controls">
            <button
              type="button"
              className="ds-play-btn"
              onClick={togglePlay}
              aria-label={isPlaying ? '暂停播放' : '开始播放'}
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              <span>{isPlaying ? '暂停' : '播放'}</span>
            </button>

            <span className="ds-timecode num">
              {formatTimecode(playSec)} / {formatTimecode(totalDur)}
            </span>

            {onRemix?<input className="fine-seek" type="range" aria-label="播放位置" min={0} max={totalDur} step={0.1} value={playSec} onChange={e=>seekToSeconds(Number(e.target.value))}/>: <button
              type="button"
              className="ds-mark-now-btn"
              onClick={markSegmentAtCurrentTime}
            >
              <Flag size={12} aria-hidden="true" />
              <span>标记当前片段重绘</span>
            </button>}
          </div>
        </div>

        {/* 右侧极简无框审片与交付面板 */}
        <aside className="ds-inspector-pane" aria-label="成片质检打标与交付导出">
          <div className="ds-insp-sec">
            <div className="ds-insp-head">
              <b>
                方案 {activeLetter} · {activeVideo.note || activeVideo.projectName}
              </b>
              <span className="ds-insp-specs num">
                {activeVideo.ratio} · {activeVideo.duration}s · {activeVideo.resolution} ·{' '}
                {activeBatch.meta.channel}
              </span>
            </div>
            <div className="ds-insp-links">
              <button
                type="button"
                className="ds-link-inline"
                onClick={() => onLoadBackToReview(activeVideo)}
              >
                <RotateCcw size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                载入分镜微调再出
              </button>
              <button
                type="button"
                className="ds-link-inline"
                onClick={() => onOpenDetail(activeVideo.id)}
              >
                成片详情页
                <ExternalLink size={11} style={{ verticalAlign: '-1px', marginLeft: 3 }} />
              </button>
              {activeBatch.campaignId && (
                <Link className="ds-tiny-link" to={`/campaigns/${activeBatch.campaignId}`}>
                  查看活动项目 ↗
                </Link>
              )}
            </div>
          </div>

          {/* 人工质检打标 */}
          <div className="ds-insp-sec">
            <div className="ds-insp-label-row">
              <span className="ss-label">人工质检打标</span>
              <span className={`ds-qc-text is-${activeQc.toLowerCase()}`}>
                当前：{getQcLabel(activeQc)}
                {activeVideo.verdict?.by ? ` · ${activeVideo.verdict.by}` : ''}
              </span>
            </div>
            <div className="ds-qc-btn-row" role="group" aria-label="人工打标选项">
              <button
                type="button"
                className={`ds-qc-btn is-usable${activeQc === 'USABLE' ? ' is-active' : ''}`}
                disabled={qcBusyId === activeVideo.id}
                onClick={() => void onQcTag([activeVideo.id], 'USABLE', qcReason)}
              >
                <CheckCircle2 size={13} aria-hidden="true" />
                <span>可投放</span>
              </button>
              <button
                type="button"
                className={`ds-qc-btn is-fix${activeQc === 'NEEDS_FIX' ? ' is-active' : ''}`}
                disabled={qcBusyId === activeVideo.id}
                onClick={() => void onQcTag([activeVideo.id], 'NEEDS_FIX', qcReason)}
              >
                <AlertTriangle size={13} aria-hidden="true" />
                <span>需修改</span>
              </button>
              <button
                type="button"
                className={`ds-qc-btn is-discard${activeQc === 'DISCARDED' ? ' is-active' : ''}`}
                disabled={qcBusyId === activeVideo.id}
                onClick={() => void onQcTag([activeVideo.id], 'DISCARDED', qcReason)}
              >
                <Trash2 size={13} aria-hidden="true" />
                <span>废弃</span>
              </button>
            </div>
            <div className="ds-qc-note-row">
              <input
                className="ss-text-input ds-qc-input"
                placeholder="填写审片打标备注（可选），回车保存…"
                value={qcReason}
                maxLength={180}
                onChange={(e) => setQcReason(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void onQcTag(
                      [activeVideo.id],
                      activeQc === 'PENDING' ? 'USABLE' : activeQc,
                      qcReason,
                    );
                  }
                }}
              />
              <button
                type="button"
                className="ss-mini-btn"
                disabled={qcBusyId === activeVideo.id}
                onClick={() =>
                  void onQcTag(
                    [activeVideo.id],
                    activeQc === 'PENDING' ? 'USABLE' : activeQc,
                    qcReason,
                  )
                }
              >
                保存
              </button>
            </div>
          </div>

          {/* 入库 · 下载 · 导出剪映 · 3s Live 实况图导出 */}
          <div className="ds-insp-sec">
            <div className="ds-insp-label-row">
              <span className="ss-label">项目库与导出交付</span>
              <span className="ss-hint-inline">
                {isActiveLive3s
                  ? '3s 已解锁 Live 实况图导出'
                  : activeVideo.campaignName
                    ? `已归活动：${activeVideo.campaignName}`
                    : '项目内已归档'}
              </span>
            </div>

            {onExportLive && isActiveLive3s && (
              <button
                type="button"
                className="ss-act-btn is-live-primary ds-live-full-btn"
                disabled={liveExportBusy}
                onClick={() => void onExportLive([activeVideo.id])}
              >
                <Radio size={13} aria-hidden="true" />
                <span>
                  {liveExportBusy
                    ? '正在打包 3s Live 实况图…'
                    : '导出 Live 实况图（封面静帧 + 3s 动态流）'}
                </span>
              </button>
            )}

            <div className="ds-deliver-grid">
              <button
                type="button"
                className={`ss-act-btn${isPub ? ' is-done' : ' is-primary'}`}
                disabled={publishingId === activeVideo.id}
                onClick={() => void onTogglePublish(activeVideo, !isPub)}
              >
                {isPub ? (
                  <FolderCheck size={13} aria-hidden="true" />
                ) : (
                  <UploadCloud size={13} aria-hidden="true" />
                )}
                <span>
                  {publishingId === activeVideo.id
                    ? '同步中…'
                    : isPub
                      ? '已入公共资产库'
                      : '导入项目/资产库'}
                </span>
              </button>

              <button
                type="button"
                className="ss-act-btn"
                disabled={exportBusy}
                onClick={() => void onExportJianying([activeVideo.id])}
              >
                <Scissors size={13} aria-hidden="true" />
                <span>
                  {activeVideo.exportState === 'EXPORTED' ? '已导剪映 · 再导出' : '导出剪映草稿'}
                </span>
              </button>

              <a
                className="ss-act-btn"
                href={jobUrl(clientId, activeVideo.id, 'mp4', true)}
                download={`${activeVideo.code || activeVideo.id}.mp4`}
              >
                <Download size={13} aria-hidden="true" />
                <span>下载成片 MP4</span>
              </a>

              <a
                className="ss-act-btn"
                href={jobUrl(clientId, activeVideo.id, 'srt', true)}
                download={`${activeVideo.code || activeVideo.id}.srt`}
              >
                <FileText size={13} aria-hidden="true" />
                <span>下载字幕 SRT</span>
              </a>
            </div>
          </div>

          {/* 本次视频生成提示词 */}
          <div className="ds-insp-sec ds-insp-prompt-sec">
            <div className="ds-prompt-drawer-head">
              <button
                type="button"
                className="ds-prompt-toggle"
                aria-expanded={promptOpen}
                onClick={() => setPromptOpen((v) => !v)}
              >
                {promptOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <span>{onRemix?'查看本版提示词':'本次生成提示词'}</span>
              </button>
              <button
                type="button"
                className="ds-link-inline"
                onClick={() => void onCopyPrompt(fullPrompt)}
              >
                <Copy size={11} style={{ verticalAlign: '-1px', marginRight: 2 }} />
                复制
              </button>
            </div>
            {promptOpen && <div className="ds-prompt-content">{fullPrompt}</div>}
          </div>
        </aside>
      </div>

      {/* 底部全宽：交互式可标记审片时间轴（局部片段重生成） */}
      {!onRemix&&<section className="ds-rev-timeline" aria-label="审片交互时间轴与局部重绘">
        <div className="ds-rev-tl-head">
          <div className="ds-rev-tl-title">
            <b>审片时间轴（点击问题片段标记并局部重绘）</b>
            <span className="ss-hint-inline num">
              共 {timelineSegs.length} 个分镜片段 · 总长 {activeVideo.duration}s
            </span>
          </div>
          {markedSeg && (
            <button
              type="button"
              className="ds-undo-btn"
              onClick={() => {
                setMarkedSegKey(null);
                setIssueTags([]);
                setIssueNote('');
              }}
            >
              收起标记面板
            </button>
          )}
        </div>

        {/* 播放进度拖动条 + 实时指针 */}
        <div
          className="ds-rev-track-shell"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratioX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            seekToSeconds(ratioX * totalDur);
          }}
        >
          <div className="ds-rev-playhead" style={{ left: `${playPct}%` }} aria-hidden="true" />
          <div className="ds-rev-segs">
            {timelineSegs.map((seg) => {
              const isMarked = markedSegKey === seg.key;
              const isRepaired = seg.revision > 1;
              return (
                <button
                  key={seg.key}
                  type="button"
                  style={{ flexGrow: seg.durationSec }}
                  className={`ds-rev-seg${isMarked ? ' is-marked' : ''}${isRepaired ? ' is-repaired' : ''}`}
                  title={`点击标记「${seg.cleanTitle}」并跳转至 ${seg.startSec}s`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMarkedSegKey(seg.key);
                    seekToSeconds((seg.startSec / Math.max(1, activeVideo.duration)) * totalDur);
                  }}
                >
                  <div className="ds-rev-seg-top">
                    <span className="ds-rev-seg-name">{seg.cleanTitle}</span>
                    {isRepaired && <span className="ds-rev-ver num">v{seg.revision}</span>}
                  </div>
                  <span className="ds-rev-seg-time num">
                    {seg.startSec}–{seg.endSec}s
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 内联局部重绘标记条 */}
        {markedSeg ? (
          <div className="ds-repair-bar" role="region" aria-label="局部片段重绘设置">
            <div className="ds-repair-info">
              <span className="ds-repair-seg-title">
                <Flag size={12} aria-hidden="true" />
                <b>
                  已标记：{markedSeg.cleanTitle}（{markedSeg.startSec}–{markedSeg.endSec}s）
                </b>
                {markedSeg.revision > 1 && (
                  <span className="ds-rev-ver num">当前 v{markedSeg.revision}</span>
                )}
              </span>
              <p className="ds-repair-desc" title={markedSeg.text}>
                {markedSeg.visualPart}
              </p>
            </div>

            <div className="ds-repair-controls">
              <div className="ds-issue-tags" role="group" aria-label="快捷问题标签">
                {ISSUE_TAGS.map((tag) => {
                  const active = issueTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      className={`ds-issue-tag${active ? ' is-on' : ''}`}
                      aria-pressed={active}
                      onClick={() => toggleIssueTag(tag)}
                    >
                      {active && <Check size={11} aria-hidden="true" />}
                      <span>{tag}</span>
                    </button>
                  );
                })}
              </div>

              <div className="ds-repair-submit-row">
                <input
                  className="ss-text-input ds-repair-input"
                  placeholder="补充重绘指令（如：修复手部穿帮，拉近特写展示材质纹理）…"
                  value={issueNote}
                  maxLength={220}
                  onChange={(e) => setIssueNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (issueTags.length > 0 || issueNote.trim())) {
                      e.preventDefault();
                      void handleSubmitRepair();
                    }
                  }}
                />
                <button
                  type="button"
                  className="ds-confirm-btn ds-repair-go"
                  disabled={
                    regenBusyKey === `${activeVideo.id}:${markedSeg.key}` ||
                    (issueTags.length === 0 && !issueNote.trim())
                  }
                  onClick={() => void handleSubmitRepair()}
                >
                  {regenBusyKey === `${activeVideo.id}:${markedSeg.key}` ? (
                    <RefreshCw size={13} className="ds-spin" aria-hidden="true" />
                  ) : (
                    <Wand2 size={13} aria-hidden="true" />
                  )}
                  <span>
                    {regenBusyKey === `${activeVideo.id}:${markedSeg.key}`
                      ? '局部重绘中…'
                      : '重生成该片段'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="ds-repair-hint">
            <span>
              播放查看成片，发现任意镜头有瑕疵时，直接点击上方对应时间轴片段或点击「标记当前片段重绘」，即可只重绘该局部片段并保留其余镜头一致。
            </span>
          </div>
        )}
      </section>}
    </div>
  );
}
