import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type Context,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Radio, X } from 'lucide-react';
import { friendlyError, post } from '../../api';
import { useWorkspace } from '../../components/UI';
import type { VideoItem } from '../library/data';
import type { ProjectItem } from '../projects/data';
import type { AspectRatio, StudioMode } from './DirectStudio';
import type { StudioGenerationTask } from './StudioCanvasFeed';

export interface GlobalDirectBatch {
  simpleSnapshot?:unknown;
  batchId: string;
  clientId: string;
  mode: StudioMode;
  roundNo: number;
  createdAt: string;
  project: ProjectItem;
  videos: VideoItem[];
  chargedPoints: number;
  relayChannel: string;
  meta: {
    mode: string;
    family: string;
    duration: number;
    ratio: string;
    resolution: string;
    count: number;
    channel: string;
    styleTone: string;
    shootStyle?: string;
    voiceMode?: string;
    subtitleStyle?: string;
    brandExclusiveOnly?: boolean;
    reviewedPrompt?: boolean;
    modelName: string | null;
    sceneName?: string | null;
    bgmLabel?: string | null;
    voiceLabel: string | null;
    campaignName: string | null;
    appliedKnowledgeNames?: string[];
    guardWarnings?: string[];
  };
}

export interface LaunchGenerationParams {
  clientId: string;
  mode: StudioMode;
  taskTitle: string;
  productName: string;
  count: number;
  duration: number;
  ratio: AspectRatio;
  resolution: string;
  modelName: string;
  payload: Record<string, unknown>;
}

interface CompletionPopup {
  id: string;
  clientId: string;
  mode: StudioMode;
  batchId: string;
  taskTitle: string;
  count: number;
  duration: number;
  ratio: string;
  isLive3s: boolean;
  createdAt: number;
}

interface StudioTasksContextValue {
  tasks: StudioGenerationTask[];
  batches: GlobalDirectBatch[];
  launchGeneration: (params: LaunchGenerationParams) => string;
  cancelTask: (taskId: string) => void;
  dismissTask: (taskId: string) => void;
  updateVideosInBatches: (updated: VideoItem[]) => void;
  patchVideoPublishState: (videoIds: string[], published: boolean) => void;
}

interface StoreSnapshot {
  tasksByClient: Record<string, StudioGenerationTask[]>;
  batchesByClient: Record<string, GlobalDirectBatch[]>;
  popups: CompletionPopup[];
}

interface GlobalStudioTasksStore {
  snapshot: StoreSnapshot;
  listeners: Set<() => void>;
  roundCounter: Record<string, number>;
  cancelled: Set<string>;
  progressTimers: Map<string, number>;
  popupTimers: Map<string, number>;
  providerMountedCount: number;
  emit: () => void;
  subscribe: (fn: () => void) => () => void;
  getSnapshot: () => StoreSnapshot;
  stopProgressTimer: (taskId: string) => void;
  dismissPopup: (popupId: string) => void;
  pausePopup: (popupId: string) => void;
  resumePopup: (popupId: string) => void;
  pushPopup: (popup: CompletionPopup) => void;
  cancelTask: (taskId: string, notify?: (msg: string) => void) => void;
  dismissTask: (taskId: string) => void;
  updateVideosInBatches: (updated: VideoItem[]) => void;
  patchVideoPublishState: (videoIds: string[], published: boolean) => void;
  launchGeneration: (
    params: LaunchGenerationParams,
    deps: { cache: QueryClient; notify?: (msg: string) => void },
  ) => string;
}

const MODE_ROUTE: Record<StudioMode, string> = {
  ONE_CLICK: '/create/simple',
  FRAMEWORK: '/create/pro',
  REMAKE: '/create/remake',
  STORY: '/create/story',
};

const POPUP_DURATION_MS = 5000;

const GLOBAL_KEYS = globalThis as typeof globalThis & {
  __GY_STUDIO_TASKS_CTX__?: Context<StudioTasksContextValue | null>;
  __GY_STUDIO_TASKS_STORE__?: GlobalStudioTasksStore;
};

/** 降级 DOM 弹窗：仅在旧版未刷新外壳页（尚未挂载 StudioTasksProvider）下触发，保证 5 秒右上角提醒不丢失 */
function mountFallbackDomPopup(popup: CompletionPopup) {
  if (typeof document === 'undefined') return;
  let stack = document.getElementById('gy-task-popup-fallback-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'gy-task-popup-fallback-stack';
    stack.className = 'gy-task-popup-stack gy-new';
    document.body.appendChild(stack);
  }
  const el = document.createElement('div');
  el.className = 'gy-task-popup';
  el.setAttribute('role', 'status');

  const ico = document.createElement('div');
  ico.className = 'gy-task-popup-ico';
  ico.textContent = popup.isLive3s ? 'LIVE' : '✓';
  ico.style.fontSize = '11px';
  ico.style.fontWeight = '700';

  const body = document.createElement('div');
  body.className = 'gy-task-popup-body';

  const head = document.createElement('div');
  head.className = 'gy-task-popup-head';
  const title = document.createElement('b');
  title.textContent = `${popup.taskTitle} 已完成`;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'gy-task-popup-close';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', '关闭通知');
  head.append(title, closeBtn);

  const desc = document.createElement('p');
  desc.className = 'gy-task-popup-desc num';
  desc.textContent = `已生成 ${popup.count} 条成片 · ${popup.duration}s${popup.isLive3s ? ' Live 实况图' : ''} · ${popup.ratio}`;

  const foot = document.createElement('div');
  foot.className = 'gy-task-popup-foot';
  const hint = document.createElement('span');
  hint.className = 'gy-task-popup-hint';
  hint.textContent = '5 秒后自动收起';
  const goBtn = document.createElement('button');
  goBtn.type = 'button';
  goBtn.className = 'gy-task-popup-go';
  goBtn.textContent = '立即查看 →';
  foot.append(hint, goBtn);

  body.append(head, desc, foot);
  const bar = document.createElement('div');
  bar.className = 'gy-task-popup-bar';
  el.append(ico, body, bar);
  stack.prepend(el);

  let remainingMs = POPUP_DURATION_MS;
  let startedAt = Date.now();
  const cleanup = () => {
    window.clearTimeout(timer);
    el.remove();
    if (stack && stack.childElementCount === 0) stack.remove();
  };
  let timer = window.setTimeout(cleanup, remainingMs);
  el.onmouseenter = () => {
    window.clearTimeout(timer);
    remainingMs = Math.max(400, remainingMs - (Date.now() - startedAt));
    el.classList.add('is-paused');
  };
  el.onmouseleave = () => {
    startedAt = Date.now();
    el.classList.remove('is-paused');
    timer = window.setTimeout(cleanup, remainingMs);
  };
  closeBtn.onclick = cleanup;
  goBtn.onclick = () => {
    cleanup();
    const target = `${MODE_ROUTE[popup.mode]}?focusBatch=${encodeURIComponent(popup.batchId)}`;
    window.history.pushState({}, '', target);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };
}

function getGlobalStore(): GlobalStudioTasksStore {
  if (GLOBAL_KEYS.__GY_STUDIO_TASKS_STORE__) {
    return GLOBAL_KEYS.__GY_STUDIO_TASKS_STORE__;
  }

  const popupMeta = new Map<string, { startedAt: number; remainingMs: number }>();

  const store: GlobalStudioTasksStore = {
    snapshot: {
      tasksByClient: {},
      batchesByClient: {},
      popups: [],
    },
    listeners: new Set(),
    roundCounter: {},
    cancelled: new Set(),
    progressTimers: new Map(),
    popupTimers: new Map(),
    providerMountedCount: 0,

    emit() {
      for (const fn of store.listeners) fn();
    },

    subscribe(fn) {
      store.listeners.add(fn);
      return () => {
        store.listeners.delete(fn);
      };
    },

    getSnapshot() {
      return store.snapshot;
    },

    stopProgressTimer(taskId) {
      const t = store.progressTimers.get(taskId);
      if (t !== undefined) {
        window.clearInterval(t);
        store.progressTimers.delete(taskId);
      }
    },

    dismissPopup(popupId) {
      const t = store.popupTimers.get(popupId);
      if (t !== undefined) {
        window.clearTimeout(t);
        store.popupTimers.delete(popupId);
      }
      popupMeta.delete(popupId);
      store.snapshot = {
        ...store.snapshot,
        popups: store.snapshot.popups.filter((p) => p.id !== popupId),
      };
      store.emit();
    },

    pausePopup(popupId) {
      const t = store.popupTimers.get(popupId);
      if (t !== undefined) {
        window.clearTimeout(t);
        store.popupTimers.delete(popupId);
      }
      const meta = popupMeta.get(popupId);
      if (meta) {
        meta.remainingMs = Math.max(400, meta.remainingMs - (Date.now() - meta.startedAt));
      }
    },

    resumePopup(popupId) {
      const meta = popupMeta.get(popupId);
      if (!meta || store.popupTimers.has(popupId)) return;
      meta.startedAt = Date.now();
      const timer = window.setTimeout(() => {
        store.popupTimers.delete(popupId);
        popupMeta.delete(popupId);
        store.snapshot = {
          ...store.snapshot,
          popups: store.snapshot.popups.filter((p) => p.id !== popupId),
        };
        store.emit();
      }, meta.remainingMs);
      store.popupTimers.set(popupId, timer);
    },

    pushPopup(popup) {
      if (store.providerMountedCount <= 0) {
        mountFallbackDomPopup(popup);
        return;
      }
      store.snapshot = {
        ...store.snapshot,
        popups: [popup, ...store.snapshot.popups].slice(0, 4),
      };
      store.emit();
      popupMeta.set(popup.id, { startedAt: Date.now(), remainingMs: POPUP_DURATION_MS });
      const timer = window.setTimeout(() => {
        store.popupTimers.delete(popup.id);
        popupMeta.delete(popup.id);
        store.snapshot = {
          ...store.snapshot,
          popups: store.snapshot.popups.filter((p) => p.id !== popup.id),
        };
        store.emit();
      }, POPUP_DURATION_MS);
      store.popupTimers.set(popup.id, timer);
    },

    cancelTask(taskId, notify) {
      store.cancelled.add(taskId);
      store.stopProgressTimer(taskId);
      const nextTasks: Record<string, StudioGenerationTask[]> = {};
      for (const [cid, list] of Object.entries(store.snapshot.tasksByClient)) {
        nextTasks[cid] = list.filter((t) => t.taskId !== taskId);
      }
      store.snapshot = { ...store.snapshot, tasksByClient: nextTasks };
      store.emit();
      notify?.('已取消该轮生成任务');
    },

    dismissTask(taskId) {
      store.stopProgressTimer(taskId);
      const nextTasks: Record<string, StudioGenerationTask[]> = {};
      for (const [cid, list] of Object.entries(store.snapshot.tasksByClient)) {
        nextTasks[cid] = list.filter((t) => t.taskId !== taskId);
      }
      store.snapshot = { ...store.snapshot, tasksByClient: nextTasks };
      store.emit();
    },

    updateVideosInBatches(updated) {
      if (!updated.length) return;
      const map = new Map(updated.map((v) => [v.id, v]));
      const nextBatches: Record<string, GlobalDirectBatch[]> = {};
      for (const [cid, list] of Object.entries(store.snapshot.batchesByClient)) {
        nextBatches[cid] = list.map((b) => ({
          ...b,
          videos: b.videos.map((v) => map.get(v.id) ?? v),
        }));
      }
      store.snapshot = { ...store.snapshot, batchesByClient: nextBatches };
      store.emit();
    },

    patchVideoPublishState(videoIds, published) {
      const idSet = new Set(videoIds);
      const nextBatches: Record<string, GlobalDirectBatch[]> = {};
      for (const [cid, list] of Object.entries(store.snapshot.batchesByClient)) {
        nextBatches[cid] = list.map((b) => ({
          ...b,
          videos: b.videos.map((v) =>
            idSet.has(v.id) ? { ...v, publishedToAssetLib: published } : v,
          ),
        }));
      }
      store.snapshot = { ...store.snapshot, batchesByClient: nextBatches };
      store.emit();
    },

    launchGeneration(params, deps) {
      const {
        clientId: cid,
        mode,
        taskTitle,
        productName,
        count,
        duration,
        ratio,
        resolution,
        modelName,
        payload,
      } = params;

      const taskId = `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const nextRound = (store.roundCounter[cid] ?? 0) + 1;
      store.roundCounter[cid] = nextRound;
      const isLive3s = Math.round(duration) === 3;

      const newTask: StudioGenerationTask = {
        taskId, mode, previewImage:payload.previewImage as string|undefined,variantNames:payload.variantNames as string[]|undefined,
        roundNo: nextRound,
        createdAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
        startedAt: Date.now(),
        count,
        duration,
        ratio,
        resolution,
        modelName,
        productName,
        isLive3s,
        status: 'running',
        progress: 12,
        stageLabel: isLive3s ? '编排 3s Live 封面构图' : '脚本与分镜编排',
        etaSec: Math.max(2, count + 1),
      };

      store.snapshot = {
        ...store.snapshot,
        tasksByClient: {
          ...store.snapshot.tasksByClient,
          [cid]: [newTask, ...(store.snapshot.tasksByClient[cid] ?? [])],
        },
      };
      store.emit();

      const startedMs = Date.now();
      const minStageMs = mode==='ONE_CLICK'?6500:1800;
      const timer = window.setInterval(() => {
        const elapsed = Date.now() - startedMs;
        const pct = Math.min(92, Math.round(12 + (elapsed / minStageMs) * 78));
        const stageLabel =
          pct < 38
            ? isLive3s
              ? '编排 3s Live 封面构图'
              : '脚本与分镜编排'
            : pct < 76
              ? '视觉帧并行渲染中'
              : isLive3s
                ? '封装 3s Live 实况流与静帧'
                : '音画与字幕合成中';
        const etaSec = Math.max(1, Math.ceil(((100 - pct) / 100) * Math.max(2, count + 1)));

        store.snapshot = {
          ...store.snapshot,
          tasksByClient: {
            ...store.snapshot.tasksByClient,
            [cid]: (store.snapshot.tasksByClient[cid] ?? []).map((t) =>
              t.taskId === taskId && t.status === 'running'
                ? { ...t, progress: pct, stageLabel, etaSec }
                : t,
            ),
          },
        };
        store.emit();
      }, 160);
      store.progressTimers.set(taskId, timer);

      void (async () => {
        try {
          const [res] = await Promise.all([
            post<Omit<GlobalDirectBatch, 'clientId' | 'mode' | 'roundNo' | 'createdAt'>>(
              `/clients/${cid}/direct-studio/generate`,
              payload,
            ),
            new Promise<void>((resolve) => window.setTimeout(resolve, minStageMs)),
          ]);

          store.stopProgressTimer(taskId);
          if (store.cancelled.has(taskId)) {
            store.cancelled.delete(taskId);
            return;
          }

          const completedBatch: GlobalDirectBatch = {
            ...res,
            simpleSnapshot:payload.simpleSnapshot,
            clientId: cid,
            mode,
            roundNo: nextRound,
            createdAt: new Date().toLocaleTimeString('zh-CN', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          };

          store.snapshot = {
            ...store.snapshot,
            tasksByClient: {
              ...store.snapshot.tasksByClient,
              [cid]: (store.snapshot.tasksByClient[cid] ?? []).filter((t) => t.taskId !== taskId),
            },
            batchesByClient: {
              ...store.snapshot.batchesByClient,
              [cid]: [completedBatch, ...(store.snapshot.batchesByClient[cid] ?? [])],
            },
          };
          store.emit();

          await Promise.all([
            deps.cache.invalidateQueries({ queryKey: [cid, 'projects'] }),
            deps.cache.invalidateQueries({ queryKey: [cid, 'campaigns'] }),
            deps.cache.invalidateQueries({ queryKey: [cid, 'video-library'] }),
          ]);

          store.pushPopup({
            id: `pop-${taskId}`,
            clientId: cid,
            mode,
            batchId: completedBatch.batchId,
            taskTitle: taskTitle || `${productName} · 第 ${nextRound} 轮`,
            count: res.videos.length,
            duration,
            ratio,
            isLive3s,
            createdAt: Date.now(),
          });
        } catch (e) {
          store.stopProgressTimer(taskId);
          if (store.cancelled.has(taskId)) {
            store.cancelled.delete(taskId);
            return;
          }
          const msg = friendlyError(e);
          store.snapshot = {
            ...store.snapshot,
            tasksByClient: {
              ...store.snapshot.tasksByClient,
              [cid]: (store.snapshot.tasksByClient[cid] ?? []).map((t) =>
                t.taskId === taskId ? { ...t, status: 'failed', errorMessage: msg } : t,
              ),
            },
          };
          store.emit();
          deps.notify?.(`「${taskTitle || productName}」生成失败：${msg}`);
        }
      })();

      return taskId;
    },
  };

  GLOBAL_KEYS.__GY_STUDIO_TASKS_STORE__ = store;
  return store;
}

const StudioTasksContext: Context<StudioTasksContextValue | null> =
  GLOBAL_KEYS.__GY_STUDIO_TASKS_CTX__ ??
  (GLOBAL_KEYS.__GY_STUDIO_TASKS_CTX__ = createContext<StudioTasksContextValue | null>(null));

function useStudioTasksStoreValue(): {
  value: StudioTasksContextValue;
  popups: CompletionPopup[];
  dismissPopup: (id: string) => void;
  pausePopup: (id: string) => void;
  resumePopup: (id: string) => void;
} {
  const store = getGlobalStore();
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const { client, notify } = useWorkspace();
  const cache = useQueryClient();

  const launchGeneration = useCallback(
    (params: LaunchGenerationParams) => store.launchGeneration(params, { cache, notify }),
    [store, cache, notify],
  );
  const cancelTask = useCallback(
    (taskId: string) => store.cancelTask(taskId, notify),
    [store, notify],
  );
  const dismissTask = useCallback((taskId: string) => store.dismissTask(taskId), [store]);
  const updateVideosInBatches = useCallback(
    (updated: VideoItem[]) => store.updateVideosInBatches(updated),
    [store],
  );
  const patchVideoPublishState = useCallback(
    (videoIds: string[], published: boolean) => store.patchVideoPublishState(videoIds, published),
    [store],
  );
  const dismissPopup = useCallback((id: string) => store.dismissPopup(id), [store]);
  const pausePopup = useCallback((id: string) => store.pausePopup(id), [store]);
  const resumePopup = useCallback((id: string) => store.resumePopup(id), [store]);

  const value = useMemo<StudioTasksContextValue>(
    () => ({
      tasks: snap.tasksByClient[client.id] ?? [],
      batches: snap.batchesByClient[client.id] ?? [],
      launchGeneration,
      cancelTask,
      dismissTask,
      updateVideosInBatches,
      patchVideoPublishState,
    }),
    [
      snap.tasksByClient,
      snap.batchesByClient,
      client.id,
      launchGeneration,
      cancelTask,
      dismissTask,
      updateVideosInBatches,
      patchVideoPublishState,
    ],
  );

  return { value, popups: snap.popups, dismissPopup, pausePopup, resumePopup };
}

export function StudioTasksProvider({ children }: { children: ReactNode }) {
  const store = getGlobalStore();
  const navigate = useNavigate();
  const { value, popups, dismissPopup, pausePopup, resumePopup } = useStudioTasksStoreValue();

  useEffect(() => {
    store.providerMountedCount += 1;
    return () => {
      store.providerMountedCount = Math.max(0, store.providerMountedCount - 1);
    };
  }, [store]);

  return (
    <StudioTasksContext.Provider value={value}>
      {children}

      {/* 系统全局右上角 5 秒任务完成提示小窗（支持用户切去处理其他项目时实时提醒） */}
      {popups.length > 0 && (
        <div
          className="gy-task-popup-stack gy-new"
          role="region"
          aria-label="任务完成通知"
          aria-live="polite"
        >
          {popups.map((p) => (
            <div
              key={p.id}
              className={`gy-task-popup${p.isLive3s ? ' is-live' : ''}`}
              role="status"
              onMouseEnter={() => pausePopup(p.id)}
              onMouseLeave={() => resumePopup(p.id)}
            >
              <div className="gy-task-popup-ico" aria-hidden="true">
                {p.isLive3s ? <Radio size={16} /> : <CheckCircle2 size={16} />}
              </div>
              <div className="gy-task-popup-body">
                <div className="gy-task-popup-head">
                  <b>{p.taskTitle} 已完成</b>
                  <button
                    type="button"
                    className="gy-task-popup-close"
                    aria-label="关闭通知"
                    onClick={() => dismissPopup(p.id)}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </div>
                <p className="gy-task-popup-desc num">
                  已生成 {p.count} 条成片 · {p.duration}s{p.isLive3s ? ' Live 实况图' : ''} ·{' '}
                  {p.ratio}
                </p>
                <div className="gy-task-popup-foot">
                  <span className="gy-task-popup-hint">5 秒后自动收起</span>
                  <button
                    type="button"
                    className="gy-task-popup-go"
                    onClick={() => {
                      dismissPopup(p.id);
                      navigate(`${MODE_ROUTE[p.mode]}?focusBatch=${encodeURIComponent(p.batchId)}`);
                    }}
                  >
                    <span>立即查看</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="gy-task-popup-bar" aria-hidden="true" />
            </div>
          ))}
        </div>
      )}
    </StudioTasksContext.Provider>
  );
}

export function useStudioTasks(): StudioTasksContextValue {
  const ctx = useContext(StudioTasksContext);
  // 即使旧外壳尚未刷新挂载 StudioTasksProvider，仍无缝直连全局单例任务存储，绝不报错
  const fallback = useStudioTasksStoreValue();
  return ctx ?? fallback.value;
}
