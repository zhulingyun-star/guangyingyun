import {ChoiceMenu} from './ChoiceMenu';
import SimpleStage, {variations,directions,type Strategy} from './SimpleStage';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  ExternalLink,
  FileText,
  Film,
  FolderKanban,
  FolderOpen,
  Image as ImageIcon,
  Mic,
  Music2,
  Package,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { fileUrl, friendlyError, post, request } from '../../api';
import { useData, useWorkspace } from '../../components/UI';
import GySelect from '../../gy/Select';
import type { Asset, Preset } from '../../types';
import DouyinBgmImportModal, { isBgmAsset } from '../assetlib/DouyinBgmImportModal';
import SpuSkuPickerModal, { type PickedCatalogItem } from '../home/SpuSkuPickerModal';
import { useGuardWords, useMemes } from '../knowledge/lists';
import { useLibrary, type Analysis, type ProductItem } from '../products/data';
import { useCampaigns, useRefreshCampaigns } from '../projects/campaignData';
import type { Mode } from '../projects/data';
import { ReferencePicker } from '../references';
import { useReferenceLibrary } from '../references/data';
import { useVideoLibrary, type VideoItem } from '../library/data';
import KnowledgePickerModal, { type KnowledgeSelection } from './KnowledgePickerModal';
import { buildLiveCompiledPrompt } from './LivePreviewStage';
import ProductionReviewStage, { type QcStatus, type ReviewBatchInfo } from './ProductionReviewStage';
import StudioAssetPickerModal, {
  type PresetVoiceOption,
  type StudioAssetPickerKind,
} from './StudioAssetPickerModal';
import StudioCanvasFeed from './StudioCanvasFeed';
import { useStudioTasks } from './StudioTasksContext';
import {
  DurationSlider,
  ModelDropdown,
  VIDEO_MODELS,
  type VideoFamily,
} from './StudioControls';
import './simpleStudio.css';

export type StudioMode = Extract<Mode, 'ONE_CLICK' | 'FRAMEWORK' | 'REMAKE' | 'STORY'>;
export type AspectRatio = '9:16' | '3:4' | '1:1' | '4:3' | '16:9';
export type ShootStyle = 'AUTO' | 'TVC' | 'TALKING' | 'UGC' | 'TEST';

interface ModeSpec {
  key: StudioMode;
  title: string;
  subtitle: string;
  defaultModel: VideoFamily;
  defaultDuration: number;
  defaultReviewFirst: boolean;
  allowKeyframes: boolean;
  defaultKeyframes: boolean;
  promptLabel: string;
  promptPlaceholder: string;
}

const MODE_SPECS: Record<StudioMode, ModeSpec> = {
  ONE_CLICK: {
    key: 'ONE_CLICK',
    title: '简易 · 极速出片',
    subtitle: '左侧常驻创作 · 右侧实时提示词与多轮成片流',
    defaultModel: 'seedance-2.5',
    defaultDuration: 15,
    defaultReviewFirst: false,
    allowKeyframes: true,
    defaultKeyframes: false,
    promptLabel: '灵感乍现',
    promptPlaceholder: '请简要描述你的创意，剩下交给光影云吧',
  },
  FRAMEWORK: {
    key: 'FRAMEWORK',
    title: '专业 · 导演级精控',
    subtitle: '人群切入 · 提示词与出镜图双闸门可控',
    defaultModel: 'seedance-2.5',
    defaultDuration: 20,
    defaultReviewFirst: true,
    allowKeyframes: true,
    defaultKeyframes: true,
    promptLabel: '灵感乍现',
    promptPlaceholder: '请简要描述你的创意，剩下交给光影云吧',
  },
  REMAKE: {
    key: 'REMAKE',
    title: '复刻 · 爆款拆解改编',
    subtitle: '对标参考视频节奏 · 换品换景低废片改编',
    defaultModel: 'seedance-2.5',
    defaultDuration: 20,
    defaultReviewFirst: true,
    allowKeyframes: true,
    defaultKeyframes: true,
    promptLabel: '灵感乍现',
    promptPlaceholder: '请简要描述你的创意，剩下交给光影云吧',
  },
  STORY: {
    key: 'STORY',
    title: '短剧 · 剧情反转带货',
    subtitle: '人设冲突起势 · 支持 45s 长剧情与分镜出镜图',
    defaultModel: 'happy-wan',
    defaultDuration: 30,
    defaultReviewFirst: true,
    allowKeyframes: true,
    defaultKeyframes: true,
    promptLabel: '灵感乍现',
    promptPlaceholder: '请简要描述你的创意，剩下交给光影云吧',
  },
};

const RATIOS: { value: AspectRatio; hint: string }[] = [
  { value: '9:16', hint: '抖音竖屏' },
  { value: '3:4', hint: '种草竖幅' },
  { value: '1:1', hint: '方形主图' },
  { value: '4:3', hint: '横屏展示' },
  { value: '16:9', hint: '宽屏横幅' },
];
const RESOLUTIONS = ['480p', '720p', '1080p'] as const;
const COUNTS = [1, 2, 3, 4, 5] as const;
const PLATFORMS = ['抖音', '小红书', '快手', 'TikTok', '视频号'] as const;

const SHOOT_STYLES: { value: ShootStyle; label: string; full: string }[] = [
  { value: 'AUTO', label: 'AI 自动', full: 'AI 自动择优' },
  { value: 'TVC', label: 'TVC', full: 'TVC 商业大片' },
  { value: 'TALKING', label: '口播', full: '口播带货' },
  { value: 'UGC', label: '素人', full: '素人种草' },
  { value: 'TEST', label: '实测', full: '痛点实测' },
];

const PRESET_VOICES: PresetVoiceOption[] = [
  { value: 'AUTO', label: 'AI 自动匹配音色（推荐）', desc: '按带货模式与口播节奏智能择优声线' },
  { value: 'SILENT', label: '无声版本（全程静音输出）', desc: '无口播无配乐，适合纯画面或后期二剪' },
  { value: 'MUSIC_ONLY', label: '仅纯音乐（无人声口播）', desc: '保留节奏配乐，突出画面视觉冲击力' },
  { value: 'PRESET:清亮带货女声', label: '内置 · 清亮带货女声', desc: '前 3 秒抓耳，高频千川服饰/美妆口播' },
  { value: 'PRESET:沉稳测评男声', label: '内置 · 沉稳测评男声', desc: '专业实测质感，适合功能拆解与信任背书' },
  { value: 'PRESET:亲和日常旁白', label: '内置 · 亲和日常旁白', desc: '真实素人种草口吻，自然不硬广' },
  { value: 'PRESET:活力爆量快语速', label: '内置 · 活力爆量快语速', desc: '高密卖点输出，适合大促利益点强转化' },
];

const REMAKE_STYLES = [
  '换商品与场景（保留原节奏）',
  '保留运镜结构 · 重写口播',
  '节奏提速爆量改写',
  '同构图人物替身重拍',
] as const;

interface DirectStudioShot {
  key: string;
  index: number;
  title: string;
  startSec: number;
  endSec: number;
  cameraNote: string;
  visualPrompt: string;
  spokenText: string;
  keyframeAssetId?: string | null;
  keyframeStyle?: string;
  redrawCount?: number;
}

interface PreviewDraft {
  draftId: string;
  mode: StudioMode;
  family: VideoFamily;
  duration: number;
  ratio: AspectRatio;
  includeKeyframes: boolean;
  brandExclusiveOnly?: boolean;
  shootStyle?: string;
  subtitleStyle?: string;
  voiceMode?: string;
  sceneName?: string | null;
  bgmLabel?: string | null;
  estimatedShots: number;
  shots: DirectStudioShot[];
  compiledPrompt: string;
  appliedKnowledge: { id: string; name: string; type: 'RULE' | 'MEME' }[];
  guardCheckedCount: number;
  guardHits: { id: string; word: string; kind: string; note: string }[];
}

function ModeBadgeIcon({ mode }: { mode: StudioMode }) {
  if (mode === 'FRAMEWORK') return <SlidersHorizontal size={15} aria-hidden="true" />;
  if (mode === 'REMAKE') return <Film size={15} aria-hidden="true" />;
  if (mode === 'STORY') return <Clapperboard size={15} aria-hidden="true" />;
  return <Sparkles size={15} aria-hidden="true" />;
}

function normalizeRatio(r: string | undefined): AspectRatio {
  if (r === '3:4' || r === '1:1' || r === '4:3' || r === '16:9') return r;
  return '9:16';
}

/**
 * 四模式统一全屏指挥台 → 左滑生产双态工作台：
 * - 阶段一（setup）：配置面板铺满全屏 3 栏横向排布，一屏配完所有千川带货要素，无需上下滚动；
 * - 阶段二（produce）：点击生成/审核后配置区平滑左滑收敛为 380px 侧栏，右侧展开脚本分镜与 1–5 条视频通道，支持一键再展开全屏；
 * - 联动品牌资产库：模特库、场景库、声音库（支持无声版）、BGM 库（支持抖音收藏一键导入），以及默认开启的「防竞品 Logo 混入」护栏。
 */
export default function DirectStudio({ mode }: { mode: StudioMode }) {
  const spec = MODE_SPECS[mode];
  const { client, notify, username } = useWorkspace();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [params] = useSearchParams();

  const simple=mode==='ONE_CLICK';
  const preview=simple?params.get('preview'):'';
  const sampleMode=['before','running','after'].includes(preview||'');
  const [history,setHistory]=useState(false);
  const [demo,setDemo]=useState(sampleMode);
  const [stage,setStage]=useState<string>((params.has('focusBatch')||preview==='gallery')?'results':sampleMode?preview!:'before');
  const [strategy,setStrategy]=useState<Strategy>(sampleMode?'只换前三秒':'AI 自动探索');
  const lastKey=JSON.stringify(['gy:simple-last',client.id,username]);
  const { products, isPending: productsPending } = useLibrary();
  const { refs } = useReferenceLibrary();
  const campQuery = useCampaigns();
  const videoLib = useVideoLibrary('visible');
  const presetsQuery = useData<Preset[]>('presets');
  const guardWordsQuery = useGuardWords();
  const memesQuery = useMemes();
  const refreshCampaigns = useRefreshCampaigns();
  const {
    tasks,
    batches,
    launchGeneration,
    cancelTask: handleCancelTask,
    dismissTask: handleDismissTask,
    updateVideosInBatches,
    patchVideoPublishState,
  } = useStudioTasks();

  const assetsQuery = useQuery({
    queryKey: [client.id, 'assets-raw'],
    queryFn: () => request<Asset[]>(`/clients/${client.id}/assets`),
  });
  const models = useMemo(
    () => (assetsQuery.data ?? []).filter((a) => a.kind === 'MODEL'),
    [assetsQuery.data],
  );
  const scenes = useMemo(
    () => (assetsQuery.data ?? []).filter((a) => a.kind === 'SCENE'),
    [assetsQuery.data],
  );
  const voiceAssets = useMemo(
    () => (assetsQuery.data ?? []).filter((a) => a.kind === 'VOICE' && !isBgmAsset(a)),
    [assetsQuery.data],
  );
  const bgmAssets = useMemo(
    () => (assetsQuery.data ?? []).filter((a) => isBgmAsset(a)),
    [assetsQuery.data],
  );
  const rules = useMemo(
    () => (presetsQuery.data ?? []).filter((p) => p.kind === 'RULE'),
    [presetsQuery.data],
  );
  const memeList = useMemo(() => memesQuery.data ?? [], [memesQuery.data]);
  const guardList = useMemo(() => guardWordsQuery.data ?? [], [guardWordsQuery.data]);

  const editableCampaigns = useMemo(
    () => (campQuery.data?.campaigns ?? []).filter((c) => c.canEdit),
    [campQuery.data?.campaigns],
  );

  // 核心配置状态（支持 SPU / SKU 多选）
  const [campaignId, setCampaignId] = useState<string>(() => params.get('campaign') ?? '');
  const [pickedCatalogItems, setPickedCatalogItems] = useState<PickedCatalogItem[]>([]);
  const userClearedProductsRef = useRef(false);
  const location=useLocation();
  const transfer=location.state?.clientId===client.id ? location.state as {idea?:string;catalog?:PickedCatalogItem[];duration?:number;ratio?:AspectRatio} : null;
  const draftKey = JSON.stringify(['gy:creative', transfer?.idea || transfer?.catalog?.length ? location.key : '', username, client.id, mode, params.get('campaign'), params.get('product'), params.get('sku'), params.get('image'), params.get('reference')]);
  const [prompt, setPrompt] = useState(() => {
    if(simple && preview==='empty') return '';
    if(sampleMode)return '早八通勤，一双鞋搭配三套造型。用轻快的街拍转场，突出鞋型和穿搭细节。';
    try { return sessionStorage.getItem(draftKey) ?? transfer?.idea ?? ''; } catch { return ''; }
  });
  useEffect(() => {
    try {
      if (sampleMode || (simple && preview==='empty')) return;
      if (prompt.trim()) sessionStorage.setItem(draftKey, prompt);
      else if(transfer?.idea) sessionStorage.setItem(draftKey,'');
      else sessionStorage.removeItem(draftKey);
    } catch { /* 浏览器禁止存储时仍可继续编辑 */ }
  }, [draftKey, prompt]);
  const [promptSource, setPromptSource] = useState<'user' | 'ai' | 'empty'>(prompt ? 'user' : 'empty');
  const [audienceAngle, setAudienceAngle] = useState('');
  const [remakeStyle, setRemakeStyle] = useState<string>(REMAKE_STYLES[0]);
  const [storySetup, setStorySetup] = useState('');

  // 规格参数：默认 9:16 抖音竖屏、默认制作条数 1 条（支持 1–5 条及 3s Live 实况图一键切换）
  const [family, setFamily] = useState<VideoFamily>(spec.defaultModel);
  const [duration, setDuration] = useState<number>(spec.defaultDuration);
  const prevDurationBeforeLiveRef = useRef<number>(spec.defaultDuration);
  const [ratio, setRatio] = useState<AspectRatio>('9:16');
  const [resolution, setResolution] = useState<(typeof RESOLUTIONS)[number]>('720p');
  const [count, setCount] = useState<(typeof COUNTS)[number]>(sampleMode?3:1);
  const liveMode = Math.round(duration) === 3;

  // 千川带货导演与资产库配置（全部默认 AI 自动，保证简易上手）
  const [shootStyle, setShootStyle] = useState<ShootStyle>('AUTO');
  const [modelAssetId, setModelAssetId] = useState<string>('');
  const [sceneAssetId, setSceneAssetId] = useState<string>('');
  const [voiceChoice, setVoiceChoice] = useState<string>('AUTO');
  const [bgmChoice, setBgmChoice] = useState<string>('AUTO');
  const [channel, setChannel] = useState<string>(PLATFORMS[0]);
  const [referenceAssetId, setReferenceAssetId] = useState<string>('');
  const [localFolder, setLocalFolder] = useState<{ name: string; count: number } | null>(null);

  // 品牌独占出镜护栏（默认开启：防竞品 Logo 混入）
  const [brandExclusiveOnly, setBrandExclusiveOnly] = useState<boolean>(true);

  // 知识库挂载状态（自动带入品牌默认启用的规则与防串牌检测）
  const [kbInitDone, setKbInitDone] = useState(false);
  const [knowledge, setKnowledge] = useState<KnowledgeSelection>({
    ruleIds: [],
    memeIds: [],
    applyGuardWords: true,
  });
  const [kbModalOpen, setKbModalOpen] = useState(false);

  // 防废片门控开关（用户可自由控制）
  const [reviewPromptFirst, setReviewPromptFirst] = useState<boolean>(spec.defaultReviewFirst);
  const [includeKeyframes, setIncludeKeyframes] = useState<boolean>(spec.defaultKeyframes);

  // 弹窗 & 右侧一体化画布视图状态（feed 创作流 / draft 分镜审稿 / review 精修审片）
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [skuModalOpen, setSkuModalOpen] = useState(false);
  const [assetPickerKind, setAssetPickerKind] = useState<StudioAssetPickerKind | null>(null);
  const [refModalOpen, setRefModalOpen] = useState(false);
  const [douyinBgmOpen, setDouyinBgmOpen] = useState(false);
  const [canvasView, setCanvasView] = useState<'feed' | 'draft' | 'review'>('feed');
  const [reviewRawMode, setReviewRawMode] = useState(false);
  const [draft, setDraft] = useState<PreviewDraft | null>(null);
  const [redrawingKey, setRedrawingKey] = useState<string | null>(null);
  const [busyPreview, setBusyPreview] = useState(false);
  const [rewritingPrompt, setRewritingPrompt] = useState(false);
  const [rewriteAttempt, setRewriteAttempt] = useState(0);
  const [prevPromptBeforeAi, setPrevPromptBeforeAi] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [focusedVideoId, setFocusedVideoId] = useState<string | undefined>(undefined);
  const [focusedHistoryVideo, setFocusedHistoryVideo] = useState<VideoItem | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [qcBusyId, setQcBusyId] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [liveExportBusy, setLiveExportBusy] = useState(false);
  const [regenBusyKey, setRegenBusyKey] = useState<string | null>(null);
  const [customCompiledPrompt, setCustomCompiledPrompt] = useState<string | null>(null);
  const [customPromptBaseSnapshot, setCustomPromptBaseSnapshot] = useState<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  // 点击右上角完成弹窗「立即查看」时聚焦对应批次
  useEffect(() => {
    const focusBatch = params.get('focusBatch');
    if (focusBatch && batches.some((b) => b.batchId === focusBatch)) {
      setActiveBatchId(focusBatch);
      setFocusedHistoryVideo(null);
      setCanvasView('feed');
    }
  }, [params, batches]);

  // 切换模式路由时同步默认模型/时长并回到创作流
  useEffect(() => {
    setFamily(spec.defaultModel);
    const inherited=transfer?.duration;
    const seconds=inherited && inherited>=5 && inherited<=30 ? inherited : spec.defaultDuration;
    setDuration(seconds);
    if(transfer?.ratio && ["9:16","3:4","1:1","4:3","16:9"].includes(transfer.ratio))setRatio(transfer.ratio);
    prevDurationBeforeLiveRef.current = seconds;
    setReviewPromptFirst(spec.defaultReviewFirst);
    setIncludeKeyframes(spec.defaultKeyframes);
    setDraft(null);
    setCustomCompiledPrompt(null);
    setCustomPromptBaseSnapshot(null);
    setErr('');
    setAdvancedOpen(false);
    setCanvasView('feed');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Esc 关闭高级设置抽屉（仅在无二级弹窗时触发）
  useEffect(() => {
    if (!advancedOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !assetPickerKind &&
        !douyinBgmOpen &&
        !kbModalOpen &&
        !skuModalOpen &&
        !refModalOpen
      ) {
        setAdvancedOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advancedOpen, assetPickerKind, douyinBgmOpen, kbModalOpen, skuModalOpen, refModalOpen]);

  // 首次拿到品牌知识规则后，默认挂载已启用规则（最多 3 条）
  useEffect(() => {
    if (kbInitDone || !presetsQuery.data) return;
    const enabled = rules.filter((r) => r.enabled).slice(0, 3).map((r) => r.id);
    setKnowledge((prev) => ({ ...prev, ruleIds: enabled }));
    setKbInitDone(true);
  }, [kbInitDone, presetsQuery.data, rules]);

  const toSpuPickedItem = (p: ProductItem): PickedCatalogItem => ({
    id: `${p.anchorId}::spu`,
    level: 'SPU',
    anchorId: p.anchorId,
    productName: p.group.productName,
    spuCode: p.info?.spec?.spuCode || p.group.sku || 'SPU',
    coverId: p.group.cover?.id,
  });

  const pickedProduct = useMemo<ProductItem | null>(() => {
    const first = pickedCatalogItems[0];
    if (!first) return null;
    return products.find((p) => p.anchorId === first.anchorId) ?? null;
  }, [pickedCatalogItems, products]);

  // 读取商品库已解析的 AI 商品知识（材质、外观细节、场景、痛点、可证卖点），作为第 2 优先级注入提示词
  const productAnalysisQuery = useQuery({
    queryKey: [client.id, 'product-analysis', pickedProduct?.anchorId ?? ''],
    queryFn: () =>
      request<Analysis>(`/clients/${client.id}/product-groups/${pickedProduct!.anchorId}/analysis`),
    enabled: Boolean(pickedProduct?.anchorId),
  });

  const productKnowledgeLines = useMemo(() => {
    const out: string[] = [];
    const specInfo = pickedProduct?.info?.spec;
    const report = productAnalysisQuery.data?.report;

    const pickedSku = pickedCatalogItems.find((x) => x.level === 'SKU' && x.skuCode);
    const matchedSkuInfo = pickedSku
      ? specInfo?.skus?.find((s) => s.sku === pickedSku.skuCode || s.spec === pickedSku.specLabel)
      : undefined;

    if (matchedSkuInfo?.sellingPoint) {
      out.push(`规格卖点：${matchedSkuInfo.sellingPoint}`);
    }
    if (report?.summary) {
      out.push(report.summary);
    } else if (specInfo?.intro) {
      out.push(specInfo.intro);
    }
    const material = report?.material || specInfo?.material;
    if (material) out.push(`材质工艺：${material}`);
    if (report?.appearance) out.push(`外观细节：${report.appearance}`);
    const corePoints = specInfo?.points?.length
      ? specInfo.points.slice(0, 3)
      : report?.pitch_lines?.slice(0, 2) ?? [];
    if (corePoints.length) out.push(`核心卖点：${corePoints.join('、')}`);
    const usage = report?.usage || specInfo?.painScene;
    if (usage) out.push(`场景痛点：${usage}`);
    if (report?.provable_points?.length) {
      const p0 = report.provable_points[0];
      out.push(`可证细节：${p0.claim}（${p0.how}）`);
    }
    return out;
  }, [pickedProduct, pickedCatalogItems, productAnalysisQuery.data]);

  // 默认选中 URL 指定的商品或品牌首个商品
  useEffect(() => {
    if (userClearedProductsRef.current || pickedCatalogItems.length > 0 || !products.length) return;
    if (transfer?.catalog?.length) {
      setPickedCatalogItems(transfer.catalog.filter(item=>products.some(p=>p.anchorId===item.anchorId)));
      userClearedProductsRef.current=true;
      return;
    }
    const urlProd = params.get('product');
    if(simple&&!urlProd&&!sampleMode) {
      if(preview==='empty'||productsPending)return;
      try{
        const last=JSON.parse(localStorage.getItem(lastKey)||'[]') as PickedCatalogItem[];
        const restored=last.filter(x=>products.some(p=>p.anchorId===x.anchorId && (x.level==='SPU'||p.info?.spec?.skus?.some(r=>r.sku===x.skuCode))));
        if(restored.length)setPickedCatalogItems(restored);
      }catch{}
      userClearedProductsRef.current=true;
      return;
    }
    const matched = urlProd
      ? products.find((p) => p.anchorId === urlProd || p.key === urlProd)
      : products[0];
    if (matched) {
      const code = params.get('sku');
      const row = matched.info?.spec?.skus?.find(r => r.sku === code);
      if (code && (!row || row.stock === '缺货')) {
        userClearedProductsRef.current = true;
        setErr('当前规格不可用，请重新选择商品。');
        return;
      }
      const base = toSpuPickedItem(matched);
      setPickedCatalogItems(row ? [{...base, level:'SKU', id:matched.anchorId+'::sku::'+code,
        skuCode:row.sku, specLabel:row.spec, coverId:matched.images.find(a=>a.id===params.get("image"))?.id || row.imageId || undefined}] : [base]);
    }
  }, [products, pickedCatalogItems.length, params,productsPending]);
  useEffect(()=>{
    if(!simple||preview||!pickedCatalogItems.length)return;
    try{localStorage.setItem(lastKey,JSON.stringify(pickedCatalogItems))}catch{}
  },[simple,lastKey,preview,pickedCatalogItems]);

  const previousProduct = useRef('');
  useEffect(()=>{
    if(!simple)return;
    const current=pickedCatalogItems.map(x=>x.id).join(',');
    if(previousProduct.current && previousProduct.current!==current){
      setCustomCompiledPrompt(null);setDraft(null);setPrevPromptBeforeAi(null);
      if(promptSource==='ai'){setPrompt('');setPromptSource('empty')}
      if(!current && !preview){try{localStorage.removeItem(lastKey)}catch{}}
    }
    previousProduct.current=current;
  },[simple,pickedCatalogItems,preview,lastKey,promptSource]);

  // 复刻模式自动预选首条参考视频
  useEffect(() => {
    if (mode !== 'REMAKE' || referenceAssetId || localFolder || !refs.length) return;
    const wanted = params.get('reference') || params.get('refId');
    const ref = wanted ? refs.find(r=>r.assetId===wanted) : refs[0];
    if (ref) setReferenceAssetId(ref.assetId);
  }, [mode, referenceAssetId, localFolder, refs, params]);

  // URL 携带 campaign 时自动选中
  useEffect(() => {
    const urlCamp = params.get('campaign');
    if (urlCamp && editableCampaigns.some((c) => c.id === urlCamp)) {
      setCampaignId(urlCamp);
    }
  }, [params, editableCampaigns]);

  const selectedCampaign = useMemo(
    () => editableCampaigns.find((c) => c.id === campaignId) ?? null,
    [editableCampaigns, campaignId],
  );

  const campaignQuickProducts = useMemo(() => {
    if (!selectedCampaign?.products?.length) return [];
    return selectedCampaign.products
      .map((cp) => products.find((p) => p.anchorId === cp.anchorId))
      .filter((x): x is ProductItem => Boolean(x));
  }, [selectedCampaign, products]);

  const currentModel = VIDEO_MODELS.find((m) => m.id === family) ?? VIDEO_MODELS[0];
  const selectedRef = refs.find((r) => r.assetId === referenceAssetId) ?? null;
  const selectedModelAsset = models.find((m) => m.id === modelAssetId) ?? null;
  const selectedSceneAsset = scenes.find((s) => s.id === sceneAssetId) ?? null;
  const selectedBgmAsset = bgmAssets.find((b) => `ASSET:${b.id}` === bgmChoice) ?? null;
  const selectedVoiceAsset = voiceAssets.find((v) => `ASSET:${v.id}` === voiceChoice) ?? null;

  const isSilentMode = voiceChoice === 'SILENT';

  const resolvedVoiceLabel = useMemo(() => {
    if (voiceChoice === 'AUTO') return 'AI 自动匹配';
    if (voiceChoice === 'SILENT') return '无声版本（静音）';
    if (voiceChoice === 'MUSIC_ONLY') return '仅纯音乐（无人声）';
    if (selectedVoiceAsset) return selectedVoiceAsset.name;
    if (voiceChoice.startsWith('PRESET:')) return voiceChoice.slice(7);
    return 'AI 自动匹配';
  }, [voiceChoice, selectedVoiceAsset]);

  const resolvedBgmLabel = useMemo(() => {
    if (isSilentMode) return '无 BGM（无声版）';
    if (bgmChoice === 'AUTO') return 'AI 自动匹配';
    if (bgmChoice === 'NONE') return '无 BGM';
    if (selectedBgmAsset) return selectedBgmAsset.name;
    return 'AI 自动匹配';
  }, [bgmChoice, selectedBgmAsset, isSilentMode]);

  const shootStyleLabel =
    SHOOT_STYLES.find((s) => s.value === shootStyle)?.full ?? 'AI 自动择优';

  const selectedRuleNames = useMemo(
    () => rules.filter((r) => knowledge.ruleIds.includes(r.id)).map((r) => r.name),
    [rules, knowledge.ruleIds],
  );
  const selectedMemeNames = useMemo(
    () => memeList.filter((m) => knowledge.memeIds.includes(m.id)).map((m) => `热梗·${m.name}`),
    [memeList, knowledge.memeIds],
  );

  const handleModelChange = (nextFamily: VideoFamily) => {
    setFamily(nextFamily);
    const maxSec = nextFamily === 'happy-wan' ? 45 : 30;
    if (duration > maxSec) setDuration(maxSec);
  };

  const handleDurationChange = (nextSec: number) => {
    if (nextSec !== 3) {
      prevDurationBeforeLiveRef.current = nextSec;
    }
    setDuration(nextSec);
  };

  const toggleLiveMode = (enable: boolean) => {
    if (enable) {
      if (duration !== 3) prevDurationBeforeLiveRef.current = duration;
      setDuration(3);
    } else {
      const restored =
        prevDurationBeforeLiveRef.current && prevDurationBeforeLiveRef.current !== 3
          ? prevDurationBeforeLiveRef.current
          : spec.defaultDuration;
      setDuration(Math.min(currentModel.maxSec, Math.max(5, restored)));
    }
  };

  const handleCampaignChange = (nextId: string) => {
    setCampaignId(nextId);
    const camp = editableCampaigns.find((c) => c.id === nextId);
    if (camp?.products?.length) {
      const matched = camp.products
        .map((cp) => products.find((p) => p.anchorId === cp.anchorId))
        .filter((x): x is ProductItem => Boolean(x));
      if (matched.length) {
        userClearedProductsRef.current = false;
        setPickedCatalogItems(matched.map(toSpuPickedItem));
      }
    }
  };

  const toggleQuickProduct = (p: ProductItem) => {
    setPickedCatalogItems((prev) => {
      const hasAnyOfProduct = prev.some((x) => x.anchorId === p.anchorId);
      if (hasAnyOfProduct) {
        const next = prev.filter((x) => x.anchorId !== p.anchorId);
        if (next.length === 0) userClearedProductsRef.current = true;
        return next;
      }
      userClearedProductsRef.current = false;
      return [...prev, toSpuPickedItem(p)];
    });
  };

  const removePickedItem = (id: string) => {
    setPickedCatalogItems((prev) => {
      const next = prev.filter((x) => x.id !== id);
      if (next.length === 0) userClearedProductsRef.current = true;
      return next;
    });
  };

  const handleFolderPick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    const rel = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const folderName = rel.split('/')[0] || '本机素材文件夹';
    setLocalFolder({ name: folderName, count: files.length });
    setReferenceAssetId('');
    notify(`已载入本机文件夹「${folderName}」（${files.length} 个文件）作为参考素材`);
  };

  const knowledgeSummary = useMemo(() => {
    const parts: string[] = [];
    if (knowledge.ruleIds.length) parts.push(`${knowledge.ruleIds.length} 条规则`);
    if (knowledge.memeIds.length) parts.push(`${knowledge.memeIds.length} 条热梗`);
    parts.push(knowledge.applyGuardWords ? `防串牌词已开` : '防串牌词已关');
    return parts.join(' · ');
  }, [knowledge]);

  const advancedCustomCount = useMemo(() => {
    let n = 0;
    if (shootStyle !== 'AUTO') n += 1;
    if (modelAssetId) n += 1;
    if (sceneAssetId) n += 1;
    if (voiceChoice !== 'AUTO') n += 1;
    if (!isSilentMode && bgmChoice !== 'AUTO') n += 1;
    if (channel !== PLATFORMS[0]) n += 1;
    if (family !== spec.defaultModel) n += 1;
    if (duration !== spec.defaultDuration && !liveMode) n += 1;
    if (ratio !== '9:16') n += 1;
    if (resolution !== '720p') n += 1;
    if (count !== 1) n += 1;
    if (!brandExclusiveOnly) n += 1;
    if (reviewPromptFirst !== spec.defaultReviewFirst) n += 1;
    return n;
  }, [
    shootStyle,
    modelAssetId,
    sceneAssetId,
    voiceChoice,
    isSilentMode,
    bgmChoice,
    channel,
    family,
    spec.defaultModel,
    duration,
    spec.defaultDuration,
    liveMode,
    ratio,
    resolution,
    count,
    brandExclusiveOnly,
    reviewPromptFirst,
    spec.defaultReviewFirst,
  ]);

  const advancedSummary = useMemo(() => {
    const parts = [channel, ratio, liveMode ? '3s Live' : `${duration}s`, `${count}条`];
    if (shootStyle !== 'AUTO') parts.push(shootStyleLabel);
    if (isSilentMode) parts.push('无声版');
    if (selectedModelAsset) parts.push('指定模特');
    if (selectedSceneAsset) parts.push('指定场景');
    return parts.join(' · ');
  }, [
    channel,
    ratio,
    liveMode,
    duration,
    count,
    shootStyle,
    shootStyleLabel,
    isSilentMode,
    selectedModelAsset,
    selectedSceneAsset,
  ]);

  const presetKey=JSON.stringify(['gy:preset',username,client.id,mode]);
  const settings={ratio,resolution,count,shootStyle,channel,family,duration,reviewPromptFirst,includeKeyframes};
  const [split,setSplit]=useState(()=>{try{return Number(localStorage.getItem('gy:split'))||34}catch{return 34}});
  const resize=(n:number)=>{
    const v=Math.min(52,Math.max(27,Math.round(n)));
    setSplit(v);try{localStorage.setItem('gy:split',String(v))}catch{}
  };
  type Saved={name:string;value:typeof settings};
  const [presets,setPresets]=useState<Saved[]>(()=>{try{
    const stored=JSON.parse(localStorage.getItem(presetKey)||'[]');
    return Array.isArray(stored)?stored:[{name:'常用参数',value:stored}];
  }catch{return []}});
  const [presetName,setPresetName]=useState('');
  function persist(next:Saved[]){
    try {localStorage.setItem(presetKey,JSON.stringify(next));setPresets(next);setPresetName('')}
    catch{notify('浏览器未能保存预设')}
  }
  function savePreset(){
    const name=presetName.trim();
    if (!name) return;
    persist([{name,value:settings},...presets.filter(p=>p.name!==name)]);
  }
  function applyPreset(preset:typeof settings){
    setRatio(preset.ratio);setResolution(preset.resolution);setCount(preset.count);
    setShootStyle(preset.shootStyle);setChannel(preset.channel);setFamily(preset.family);setDuration(preset.duration);
    setReviewPromptFirst(preset.reviewPromptFirst);setIncludeKeyframes(preset.includeKeyframes);
    notify('已套用常用参数');
  }
  const resetAdvancedDefaults = () => {
    setShootStyle('AUTO');
    setModelAssetId('');
    setSceneAssetId('');
    setVoiceChoice('AUTO');
    setBgmChoice('AUTO');
    setChannel(PLATFORMS[0]);
    setFamily(spec.defaultModel);
    setDuration(spec.defaultDuration);
    prevDurationBeforeLiveRef.current=spec.defaultDuration;
    setRatio('9:16');
    setResolution('720p');
    setCount(1);
    setBrandExclusiveOnly(true);
    setReviewPromptFirst(spec.defaultReviewFirst);
    setIncludeKeyframes(spec.defaultKeyframes);
    notify('已恢复高级设置为默认智能配置');
  };

  // 实时自动拼装的视频生成提示词（优先级：1.用户输入 > 2.商品库解析知识 > 3.AI创意灵感）
  const autoCompiledPrompt = useMemo(
    () =>
      buildLiveCompiledPrompt({
        mode,
        platform: channel,
        ratio,
        duration,
        resolution,
        liveMode,
        shootStyle,
        shootStyleLabel,
        productNames: pickedCatalogItems.map((x) =>
          x.level === 'SKU' && x.specLabel ? `${x.productName}·${x.specLabel}` : x.productName,
        ),
        prompt,
        promptSource,
        productKnowledgeLines,
        audienceAngle,
        remakeStyle,
        storySetup,
        modelName: selectedModelAsset?.name ?? null,
        sceneName: selectedSceneAsset?.name ?? null,
        voiceLabel: resolvedVoiceLabel,
        isSilentMode,
        bgmLabel: resolvedBgmLabel,
        brandExclusiveOnly,
        knowledgeNames: [...selectedRuleNames, ...selectedMemeNames],
      }),
    [
      mode,
      channel,
      ratio,
      duration,
      resolution,
      liveMode,
      shootStyle,
      shootStyleLabel,
      pickedCatalogItems,
      prompt,
      promptSource,
      productKnowledgeLines,
      audienceAngle,
      remakeStyle,
      storySetup,
      selectedModelAsset?.name,
      selectedSceneAsset?.name,
      resolvedVoiceLabel,
      isSilentMode,
      resolvedBgmLabel,
      brandExclusiveOnly,
      selectedRuleNames,
      selectedMemeNames,
    ],
  );
  const [notes,setNotes]=useState<Record<string,string>>({});
  const variantKey=[pickedProduct?.anchorId,pickedCatalogItems[0]?.skuCode,strategy].join(':');
  const plans=directions(strategy,count).map((name,i)=>{
    const hooks=['用一个日常难题开场，最后给出搭配方案','快速切换场景，突出同一件商品','先展示完整效果，再切到商品细节','从意外的使用场景引出商品','从材质特写拉远到使用全景'];
    const idea=count===1||strategy==='相同要求多次生成'?prompt||'从商品细节切到日常使用场景':strategy==='只换前三秒'?hooks[i]:name+' · '+(prompt||'从使用需求切入，展示商品细节');
    return {name,idea:notes[variantKey+i]??idea};
  });
  const variantText=simple&&(count>1||notes[variantKey+0])?'\n\n'+strategy+'\n'+plans.map((v,i)=>String.fromCharCode(65+i)+' · '+v.name+'：'+v.idea).join('\n'):'';
  const effectiveCompiledPrompt = (customCompiledPrompt ?? autoCompiledPrompt)+variantText;
  const activeSimple=tasks.filter(t=>t.mode==='ONE_CLICK' && t.status==='running');
  const simpleBatches=batches.filter(b=>b.mode==='ONE_CLICK');
  const photoIds=pickedProduct?.images.map(a=>a.id)??[];
  const cover=pickedCatalogItems[0]?.coverId||photoIds[0];
  const [photo,setPhoto]=useState('');
  const mainPhoto=photoIds.includes(photo)?photo:cover;
  const selectPhoto=(id:string)=>{
    setPhoto(id);
    setPickedCatalogItems(old=>old.map((item,i)=>i?item:{...item,coverId:id}));
  };
  useEffect(()=>{
    if(simple&&stage==='running'&&!demo&&!activeSimple.length)setStage('results');
  },[activeSimple.length,stage,demo,simple]);
  useEffect(()=>{setPhoto('')},[pickedProduct?.anchorId]);
  const setGate=(n:number)=>{setReviewPromptFirst(n!==0);setIncludeKeyframes(n===2)};
  const gate=!reviewPromptFirst?0:includeKeyframes?2:1;
  const promptOutOfSync =
    customCompiledPrompt !== null &&
    customPromptBaseSnapshot !== null &&
    customPromptBaseSnapshot !== autoCompiledPrompt;

  const buildRequestPayload = () => {
    const basePrompt = prompt.trim();
    const multiSkuNote =
      pickedCatalogItems.length > 1
        ? `【多选商品：${pickedCatalogItems
            .map((x) =>
              x.level === 'SPU'
                ? `${x.productName}(SPU)`
                : `${x.productName}·${x.specLabel || x.skuCode || 'SKU'}`,
            )
            .join('、')}】`
        : pickedCatalogItems.length === 1 && pickedCatalogItems[0].level === 'SKU'
          ? `【指定规格：${pickedCatalogItems[0].specLabel || pickedCatalogItems[0].skuCode}】`
          : '';
    const mergedPrompt = multiSkuNote
      ? basePrompt
        ? `${multiSkuNote}\n${basePrompt}`
        : multiSkuNote
      : basePrompt;

    const voiceMode =
      voiceChoice === 'SILENT'
        ? 'SILENT'
        : voiceChoice === 'MUSIC_ONLY'
          ? 'MUSIC_ONLY'
          : voiceChoice === 'AUTO'
            ? 'AUTO'
            : 'CUSTOM';

    return {
      mode,
      ...(simple?{previewImage:mainPhoto,variantNames:directions(strategy,count),variationStrategy:strategy,referenceImageId:mainPhoto}:{}),
      campaignId: campaignId || null,
      productAnchorId: pickedProduct?.anchorId ?? pickedCatalogItems[0]?.anchorId,
      productAnchorIds: Array.from(new Set(pickedCatalogItems.map((x) => x.anchorId))),
      selectedCatalogItems: pickedCatalogItems.map((x) => ({
        id: x.id,
        level: x.level,
        anchorId: x.anchorId,
        productName: x.productName,
        spuCode: x.spuCode,
        skuCode: x.skuCode,
        specLabel: x.specLabel,
      })),
      prompt: mergedPrompt,
      promptSource,
      productKnowledge: productKnowledgeLines.join('；'),
      customCompiledPrompt: effectiveCompiledPrompt.trim() || undefined,
      audienceAngle: mode === 'FRAMEWORK' ? audienceAngle.trim() : '',
      remakeStyle: mode === 'REMAKE' ? remakeStyle : '',
      storySetup: mode === 'STORY' ? storySetup.trim() : '',
      videoFamily: family,
      duration,
      ratio,
      resolution,
      count,
      channel,
      styleTone: shootStyleLabel,
      shootStyle,
      modelAssetId: modelAssetId || null,
      sceneAssetId: sceneAssetId || null,
      voiceMode,
      voiceLabel: resolvedVoiceLabel,
      bgmAssetId: selectedBgmAsset?.id ?? null,
      bgmLabel: resolvedBgmLabel,
      brandExclusiveOnly,
      referenceAssetId: mode === 'REMAKE' ? referenceAssetId || null : null,
      localFolderNote:
        mode === 'REMAKE' && localFolder
          ? `本机文件夹「${localFolder.name}」（${localFolder.count} 个文件）`
          : '',
      knowledgeRuleIds: knowledge.ruleIds,
      knowledgeMemeIds: knowledge.memeIds,
      applyGuardWords: knowledge.applyGuardWords,
      includeKeyframes: spec.allowKeyframes && includeKeyframes,
    };
  };

  const validateBeforeRun = () => {
    if (!pickedCatalogItems.length) {
      setErr('请至少选择一个关联商品 SPU 或 SKU，再开始创作。');
      return false;
    }
    if (mode === 'REMAKE' && !referenceAssetId && !localFolder) {
      setErr('复刻模式需先选定参考视频（支持从参考视频库挑选或选择本机文件夹）。');
      return false;
    }
    return true;
  };

  // 灵感乍现：空输入时基于商品库解析细节随机生成创意方向；用户已有输入时则严格以用户创意为最高优先级润色
  const handleAiRewritePrompt = async () => {
    if (rewritingPrompt) return;
    setRewritingPrompt(true);
    setErr('');
    const snapshot = prompt;
    const isRefiningUser = Boolean(prompt.trim()) && promptSource === 'user';
    try {
      const res = await post<{ rewrittenPrompt: string; angleLabel: string }>(
        `/clients/${client.id}/direct-studio/rewrite-prompt`,
        {
          prompt: isRefiningUser ? prompt : '',
          promptSource: isRefiningUser ? 'user' : 'ai',
          productKnowledge: productKnowledgeLines.join('；'),
          productAnchorId: pickedProduct?.anchorId ?? pickedCatalogItems[0]?.anchorId ?? '',
          productNames: pickedCatalogItems.map((x) =>
            x.level === 'SKU' && x.specLabel ? `${x.productName}（${x.specLabel}）` : x.productName,
          ),
          mode,
          shootStyle,
          channel,
          duration,
          brandExclusiveOnly,
          attempt: rewriteAttempt,
        },
      );
      setPrevPromptBeforeAi(snapshot);
      setPrompt(res.rewrittenPrompt);
      setPromptSource(isRefiningUser ? 'user' : 'ai');
      setRewriteAttempt((n) => n + 1);
      notify(
        isRefiningUser
          ? `已保留你的核心创意并按「${res.angleLabel}」优化表达`
          : `灵感乍现：已基于商品库细节生成「${res.angleLabel}」方向，可再点换一组随机灵感`,
      );
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setRewritingPrompt(false);
    }
  };

  // 第 1 步（可选防废片审核）：在右侧画布展开提示词与可选分镜出镜图审核
  const handlePreviewPrompt = async () => {
    if (!validateBeforeRun()) return;
    setErr('');
    setBusyPreview(true);
    try {
      const res = await post<PreviewDraft>(`/clients/${client.id}/direct-studio/preview`, buildRequestPayload());
      if(simple&&includeKeyframes){
        res.includeKeyframes=true;
        res.shots=res.shots.map((shot,i)=>({...shot,keyframeStyle:'商品参考图',keyframeAssetId:i===0?mainPhoto:photoIds[i%photoIds.length]||mainPhoto}));
      }
      setDraft({ ...res, ratio: normalizeRatio(res.ratio) });
      setCanvasView('draft');
      setReviewRawMode(false);
      notify(
        res.includeKeyframes
          ? `已生成 ${res.shots.length} 镜提示词与出镜图预览（0 视频积分），请审核微调后出片`
          : `已生成 ${res.shots.length} 镜提示词预览（0 视频积分），请审核确认后出片`,
      );
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusyPreview(false);
    }
  };

  // 单镜重绘出镜图
  const handleRedrawKeyframe = async (shot: DirectStudioShot) => {
    if (!pickedProduct) return;
    setRedrawingKey(shot.key);
    try {
      const res = await post<{
        shotKey: string;
        keyframeAssetId: string | null;
        keyframeStyle: string;
        visualPrompt: string;
        redrawCount: number;
      }>(`/clients/${client.id}/direct-studio/redraw-keyframe`, {
        shotKey: shot.key,
        productAnchorId: pickedProduct.anchorId,
        visualPrompt: shot.visualPrompt,
        redrawCount: shot.redrawCount ?? 0,
      });
      setDraft((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          shots: prev.shots.map((s) =>
            s.key === shot.key
              ? {
                  ...s,
                  keyframeAssetId: res.keyframeAssetId,
                  keyframeStyle: res.keyframeStyle,
                  visualPrompt: res.visualPrompt,
                  redrawCount: res.redrawCount,
                }
              : s,
          ),
        };
      });
      notify(`已完成「${shot.title}」出镜图重绘（第 ${res.redrawCount} 版）`);
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setRedrawingKey(null);
    }
  };

  const updateDraftShot = (key: string, patch: Partial<DirectStudioShot>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextShots = prev.shots.map((s) => (s.key === key ? { ...s, ...patch } : s));
      return {
        ...prev,
        shots: nextShots,
      };
    });
  };

  // 第 2 步（全局后台非阻塞多轮生成）：支持离开页面处理其他项目，完成后系统右上角弹出 5 秒完成小窗
  const handleGenerateVideos = (useAuditedDraft: boolean) => {
    if (!validateBeforeRun()) return;
    setErr('');

    const snapProductName =
      pickedCatalogItems[0]?.productName || pickedProduct?.group.productName || '主推商品';
    const taskTitle = selectedCampaign
      ? `${selectedCampaign.name} · ${snapProductName}`
      : snapProductName;

    const payload = {
      ...buildRequestPayload(),
      reviewedPrompt: useAuditedDraft,
      promptDraft: useAuditedDraft && draft ? draft.shots : undefined,
    };

    if(simple){
      setHistory(false);setDemo(false);setStage('running');
      Object.assign(payload,{simpleSnapshot:{settings,notes,items:pickedCatalogItems,prompt,strategy,photo:mainPhoto,campaignId,knowledge,voiceChoice,bgmChoice,sceneAssetId,modelAssetId,customCompiledPrompt}});
    }
    launchGeneration({
      clientId: client.id,
      mode,
      taskTitle,
      productName: snapProductName,
      count,
      duration,
      ratio,
      resolution,
      modelName: currentModel.name,
      payload,
    });

    setCanvasView('feed');
    if (useAuditedDraft) setDraft(null);
  };

  const handlePrimaryAction = () => {
    if (pickedCatalogItems.length === 0) {
      setErr('请先选择一个关联商品，再开始创作。');
      setSkuModalOpen(true);
      return;
    }
    if (simple && canvasView==='draft' && draft && reviewPromptFirst) {
      handleGenerateVideos(true);
      return;
    }
    if (reviewPromptFirst) {
      void handlePreviewPrompt();
    } else {
      handleGenerateVideos(false);
    }
  };

  const replaceVideosInBatches = (updated: VideoItem[]) => {
    const map = new Map(updated.map((v) => [v.id, v]));
    updateVideosInBatches(updated);
    setFocusedHistoryVideo((prev) => (prev && map.has(prev.id) ? map.get(prev.id)! : prev));
  };

  const togglePublish = async (video: VideoItem, next: boolean) => {
    setPublishingId(video.id);
    try {
      await post(`/clients/${client.id}/jobs/${video.id}/publish-asset`, { published: next });
      patchVideoPublishState([video.id], next);
      setFocusedHistoryVideo((prev) =>
        prev && prev.id === video.id ? { ...prev, publishedToAssetLib: next } : prev,
      );
      await Promise.all([
        refreshCampaigns(),
        cache.invalidateQueries({ queryKey: [client.id, 'video-library'] }),
      ]);
      notify(next ? '已一键导入品牌公共资产库' : '已移出公共资产库（仍保留在活动项目内）');
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setPublishingId(null);
    }
  };

  const handleBatchPublish = async (ids: string[]) => {
    if (!ids.length) return;
    setPublishingId('BATCH');
    try {
      for (const id of ids) {
        await post(`/clients/${client.id}/jobs/${id}/publish-asset`, { published: true });
      }
      patchVideoPublishState(ids, true);
      const idSet = new Set(ids);
      setFocusedHistoryVideo((prev) =>
        prev && idSet.has(prev.id) ? { ...prev, publishedToAssetLib: true } : prev,
      );
      await Promise.all([
        refreshCampaigns(),
        cache.invalidateQueries({ queryKey: [client.id, 'video-library'] }),
      ]);
      notify(`已批量将 ${ids.length} 条成片导入品牌项目/公共资产库`);
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setPublishingId(null);
    }
  };

  const handleQcTag = async (ids: string[], status: QcStatus, reason = '') => {
    if (!ids.length) return;
    setQcBusyId(ids.length > 1 ? 'BATCH' : ids[0]);
    try {
      const res = await post<{ ok: boolean; updatedCount: number; videos: VideoItem[] }>(
        `/clients/${client.id}/direct-studio/qc-tag`,
        { videoIds: ids, status, reason },
      );
      if (res.videos?.length) replaceVideosInBatches(res.videos);
      await Promise.all([
        refreshCampaigns(),
        cache.invalidateQueries({ queryKey: [client.id, 'video-library'] }),
      ]);
      const label =
        status === 'USABLE'
          ? '可投放'
          : status === 'NEEDS_FIX'
            ? '需修改'
            : status === 'DISCARDED'
              ? '废弃'
              : '待审';
      notify(
        ids.length > 1
          ? `已批量将 ${res.updatedCount} 条成片打标为「${label}」`
          : `已标记为「${label}」并同步至项目库`,
      );
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setQcBusyId(null);
    }
  };

  const handleExportJianying = async (ids: string[]) => {
    if (!ids.length) return;
    setExportBusy(true);
    try {
      const res = await post<{
        ok: boolean;
        filename: string;
        exportedCount: number;
        videos: VideoItem[];
        draftJson: Record<string, unknown>;
      }>(`/clients/${client.id}/direct-studio/export-jianying`, {
        videoIds: ids,
        platform: channel,
      });
      if (res.videos?.length) replaceVideosInBatches(res.videos);
      const blob = new Blob([JSON.stringify(res.draftJson, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename || 'jianying-draft.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      await cache.invalidateQueries({ queryKey: [client.id, 'video-library'] });
      notify(`已导出 ${res.exportedCount} 条剪映草稿工程（${res.filename}）`);
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setExportBusy(false);
    }
  };

  // 单条 / 批量导出 3 秒 Live 实况图（打包封面静帧 + 3s 动态片源配对清单）
  const handleExportLive = async (ids: string[]) => {
    if (!ids.length) return;
    setLiveExportBusy(true);
    try {
      const res = await post<{
        ok: boolean;
        filename: string;
        exportedCount: number;
        skippedCount: number;
        videos: VideoItem[];
        liveBundle: Record<string, unknown>;
      }>(`/clients/${client.id}/direct-studio/export-live`, {
        videoIds: ids,
        platform: channel,
      });
      if (res.videos?.length) replaceVideosInBatches(res.videos);
      const blob = new Blob([JSON.stringify(res.liveBundle, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename || 'live-photos-bundle.live.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      await cache.invalidateQueries({ queryKey: [client.id, 'video-library'] });
      notify(
        res.skippedCount > 0
          ? `已导出 ${res.exportedCount} 条 3s Live 实况图（已自动跳过 ${res.skippedCount} 条非 3s 视频）`
          : `已成功导出 ${res.exportedCount} 条 3s Live 实况图包（${res.filename}）`,
      );
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setLiveExportBusy(false);
    }
  };

  const handleRegenerateSegment = async (
    videoId: string,
    segmentKey: string,
    issueTags: string[],
    issueNote: string,
  ) => {
    const busyKey = `${videoId}:${segmentKey}`;
    setRegenBusyKey(busyKey);
    try {
      const res = await post<{
        ok: boolean;
        segmentKey: string;
        revision: number;
        video: VideoItem;
      }>(`/clients/${client.id}/direct-studio/regenerate-segment`, {
        videoId,
        segmentKey,
        issueTags,
        issueNote,
      });
      if (res.video) replaceVideosInBatches([res.video]);
      await cache.invalidateQueries({ queryKey: [client.id, 'video-library'] });
      notify(`已完成局部片段重生成（更新至 v${res.revision}），其余镜头已保持一致`);
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setRegenBusyKey(null);
    }
  };

  const copyPromptText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('已复制完整视频生成提示词到剪贴板');
    } catch {
      notify('当前浏览器限制自动复制，请手动全选复制提示词文本');
    }
  };

  const loadVideoBackToReview = (video: VideoItem) => {
    const segs = video.segments ?? [];
    if (!segs.length) {
      notify('该条视频暂无可拆解分镜，可直接修改左侧参数重新生成');
      return;
    }
    const perDur = Math.max(3, Math.round(video.duration / segs.length));
    const rebuiltShots: DirectStudioShot[] = segs.map((s, idx) => {
      const [visPart, spokenPart] = s.text.split('｜口播：');
      return {
        key: s.key || `s${idx + 1}`,
        index: idx + 1,
        title: s.title.split(' · ')[0] || `第 ${idx + 1} 镜`,
        startSec: idx * perDur,
        endSec: idx === segs.length - 1 ? video.duration : (idx + 1) * perDur,
        cameraNote: '沿用上一轮镜头节奏（可按需微调）',
        visualPrompt: visPart || s.text,
        spokenText: spokenPart || '',
        keyframeAssetId:
          spec.allowKeyframes && includeKeyframes ? pickedProduct?.group.cover?.id ?? null : null,
        keyframeStyle: '复盘微调构图',
        redrawCount: 0,
      };
    });
    setDraft({
      draftId: `reopen-${Date.now().toString(36)}`,
      mode,
      family,
      duration: video.duration,
      ratio: normalizeRatio(video.ratio),
      includeKeyframes: spec.allowKeyframes && includeKeyframes,
      brandExclusiveOnly,
      estimatedShots: rebuiltShots.length,
      shots: rebuiltShots,
      compiledPrompt: video.compiledPrompt || segs.map((s) => `${s.title}：${s.text}`).join('\n'),
      appliedKnowledge: (video.appliedKnowledgeNames ?? []).map((name, i) => ({
        id: `k-${i}`,
        name,
        type: name.startsWith('热梗') ? 'MEME' : 'RULE',
      })),
      guardCheckedCount: guardList.length,
      guardHits: [],
    });
    setReviewPromptFirst(true);
    setCanvasView('draft');
    notify('已将该成片的分镜与提示词载入审核台，微调后即可再出一轮');
  };

  const compiledDraftText = useMemo(() => {
    if (!draft) return '';
    return draft.shots
      .map(
        (s) =>
          `[${s.startSec}–${s.endSec}s ${s.title}] 运镜：${s.cameraNote}｜画面：${s.visualPrompt}｜台词：${s.spokenText}`,
      )
      .join('\n');
  }, [draft]);

  // 历史成片列表（若选中归属活动则优先筛选该活动，否则展示品牌工作区近期历史成片）
  const visibleHistoryVideos = useMemo(() => {
    const all = videoLib.videos;
    if (!campaignId) return all;
    const inCamp = all.filter((v) => v.campaignId === campaignId);
    return inCamp.length > 0 ? inCamp : all;
  }, [videoLib.videos, campaignId]);

  const handleInspectVideo = (video: VideoItem, batchId?: string) => {
    if (batchId) {
      setActiveBatchId(batchId);
      setFocusedHistoryVideo(null);
    } else {
      setFocusedHistoryVideo(video);
    }
    setFocusedVideoId(video.id);
    setCanvasView('review');
  };

  // 构建精修审片台所需的批次集合（兼容会话批次与历史成片下钻）
  const reviewBatches = useMemo<ReviewBatchInfo[]>(() => {
    const list: ReviewBatchInfo[] = batches.map((b) => ({
      batchId: b.batchId,
      roundNo: b.roundNo,
      createdAt: b.createdAt,
      projectId: b.project.id,
      campaignId: b.project.campaignId,
      videos: b.videos,
      meta: b.meta,
    }));
    if (focusedHistoryVideo) {
      const histVideos = visibleHistoryVideos.some((v) => v.id === focusedHistoryVideo.id)
        ? visibleHistoryVideos.slice(0, 12)
        : [focusedHistoryVideo];
      list.push({
        batchId: 'history-review',
        roundNo: 0,
        createdAt: '历史成片',
        projectId: focusedHistoryVideo.projectId,
        campaignId: focusedHistoryVideo.campaignId,
        videos: histVideos,
        meta: {
          family: currentModel.name,
          duration: focusedHistoryVideo.duration,
          ratio: focusedHistoryVideo.ratio,
          resolution: focusedHistoryVideo.resolution,
          channel,
        },
      });
    }
    return list;
  }, [batches, focusedHistoryVideo, visibleHistoryVideos, currentModel.name, channel]);

  const reviewActiveBatch = useMemo<ReviewBatchInfo | null>(() => {
    if (focusedHistoryVideo) {
      return reviewBatches.find((b) => b.batchId === 'history-review') ?? reviewBatches[0] ?? null;
    }
    return reviewBatches.find((b) => b.batchId === activeBatchId) ?? reviewBatches[0] ?? null;
  }, [focusedHistoryVideo, reviewBatches, activeBatchId]);

  const [remix,setRemix]=useState<{video:VideoItem;at:number}|null>(null);
  const [change,setChange]=useState('换开头');
  const [instruction,setInstruction]=useState('');
  const [copies,setCopies]=useState(1);
  const launched=useRef(false);
  useEffect(()=>{
    const first=visibleHistoryVideos[0];
    if(!simple || launched.current || !first || !['review','remix'].includes(preview||''))return;
    launched.current=true;
    setStage('results');handleInspectVideo(first);
    if(preview==='remix')setRemix({video:first,at:0});
  },[simple,preview,visibleHistoryVideos]);
  function bringBack(){
    if(!remix)return;
    const {video,at}=remix;
    const base=products.find(p=>p.anchorId===video.product?.anchorId);
    const batch=simpleBatches.find(b=>b.videos.some(v=>v.id===video.id));
    if(batch?.simpleSnapshot)reuse(batch.batchId);
    else{
      setPickedCatalogItems(base?[toSpuPickedItem(base)]:[]);
      setCampaignId(video.campaignId||'');
      setRatio(normalizeRatio(video.ratio));
      setDuration(Math.min(currentModel.maxSec,Math.max(3,Math.round(video.duration||15))));
    }
    const brief='基于《'+video.projectName+'》第 '+video.no+' 版 · '+at.toFixed(1)+' 秒。'+change+'：'+(instruction.trim()||'尝试新的表现方式。')+' 保留其他画面风格和核心卖点。';
    setPrompt(brief.slice(0,600));setPromptSource('user');setCount(copies as typeof count);
    setStrategy(change==='换开头'?'只换前三秒':change==='换人群'?'不同人群':change==='换场景'?'不同场景':change==='换卖点'?'不同卖点':'AI 自动探索');
    setCustomCompiledPrompt(null);setNotes({});setPhoto('');setDraft(null);setStage('before');setDemo(false);setCanvasView('feed');setRemix(null);
    if(!base&&!batch)setSkuModalOpen(true);
    notify('已带入创作台，请核对本轮参数');
  }
  const runningTaskCount = tasks.filter((t) => t.status === 'running').length;
  const fromCampaign = params.get('campaign');
  const backTo = fromCampaign ? `/campaigns/${fromCampaign}` : '/home';
  const backLabel = fromCampaign ? '返回活动项目' : '返回首页';

  function reuse(id:string,variation?:string){
    const data=simpleBatches.find(b=>b.batchId===id)?.simpleSnapshot as {
      settings:typeof settings;notes:typeof notes;items:PickedCatalogItem[];prompt:string;strategy:Strategy;photo:string;campaignId:string;knowledge:typeof knowledge;voiceChoice:typeof voiceChoice;bgmChoice:typeof bgmChoice;sceneAssetId:string;modelAssetId:string;customCompiledPrompt:string|null
    }|undefined;
    if(!data)return;
    applyPreset(data.settings);setNotes(data.notes??{});setPickedCatalogItems(data.items);setPrompt(variation ? (data.prompt+'\n沿用「'+variation+'」方向，再做一版。').slice(0,600) : data.prompt);setStrategy(data.strategy);
    if(variation)setCount(1);
    setPhoto(data.photo);setCampaignId(data.campaignId);setKnowledge(data.knowledge);setVoiceChoice(data.voiceChoice);setBgmChoice(data.bgmChoice);
    setSceneAssetId(data.sceneAssetId);setModelAssetId(data.modelAssetId);setCustomCompiledPrompt(variation?null:data.customCompiledPrompt);
    setPromptSource(data.prompt||variation?'user':'empty');setStage('before');
  }
  const primaryCtaLabel = busyPreview
    ? '正在编排脚本与分镜…'
    : pickedCatalogItems.length === 0
      ? simple ? '生成视频' : '选择商品开始创作'
      : simple && canvasView==='draft' && draft && reviewPromptFirst ? '确认分镜，生成 '+count+' 条视频' : reviewPromptFirst
        ? spec.allowKeyframes && includeKeyframes
          ? '生成脚本与出镜图（0 积分）'
          : '先生成提示词审核（0 积分）'
        : liveMode
          ? `生成 ${count} 条 Live 实况图`
          : `生成 ${count} 条视频成片`;

  return (
    <section className={simple?"dz-view ss-shell is-unified sx-studio":"dz-view ss-shell is-unified"}>
      {/* 极简单行顶栏：去冗余说明文字与重复高级设置入口，严格三区对齐主画布 */}
      <header className="ss-topbar">
        <div className="ss-crumb">
          <Link to={backTo} className="ss-back-link">
            <ChevronLeft size={15} aria-hidden="true" />
            <span>{backLabel}</span>
          </Link>
          <span className="ss-sep">/</span>
          <span className="ss-mode-title">
            <ModeBadgeIcon mode={mode} />
            <span>{spec.title}</span>
          </span>
        </div>

        <div className="ss-top-right">
          {simple&&<button className="ss-top-link" onClick={()=>{setCanvasView('feed');setHistory(true);setStage(stage==='before'?'results':'before');setDemo(false)}}>{stage==='before'?'作品与历史':'返回创作预览'}</button>}
          {selectedCampaign && (
            <Link className="ss-top-link" to={`/campaigns/${selectedCampaign.id}`}>
              <span>{selectedCampaign.name}</span>
              <ExternalLink size={12} aria-hidden="true" />
            </Link>
          )}
          <Link className="ss-top-link" to="/asset-library?library=production">
            <span>资产库</span>
          </Link>
        </div>
      </header>

      {/* 一体化常驻双栏主体（两侧均衡呼吸留白）：左 34% 高定极简创作台 + 右 66% 纯净画廊全生命周期画布 */}
      <div className="ds-unified-frame">
      <div className="ss-split is-unified ar-split" style={{'--split':split+'%'} as React.CSSProperties}>
        <div className="ar-grip" role="separator" aria-label="调节创作区宽度" tabIndex={0} aria-orientation="vertical" aria-valuemin={27} aria-valuemax={52} aria-valuenow={split}
          onDoubleClick={()=>resize(34)}
          onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home'].includes(e.key)){e.preventDefault();resize(e.key==='Home'?34:split+(e.key==='ArrowLeft'?-2:2))}}}
          onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){
            const rect=e.currentTarget.parentElement!.getBoundingClientRect();resize((e.clientX-rect.left)*100/rect.width);
          }}}/>

        <aside className="ss-rail" aria-label={`${spec.title}创作配置台`}>
          <div className="ss-rail-scroll">
            <div className="ds-deck-col ds-minimal-composer">
              {/* 后台并行状态轻条 */}
              {runningTaskCount > 0 && (
                <div className="ds-rail-live-note num">
                  <span className="ds-live-dot" aria-hidden="true" />
                  <span>{runningTaskCount} 项任务后台渲染中 · 可继续发起下一轮</span>
                </div>
              )}

              {/* 视觉唯一绝对重心：纯白悬浮一体化创意主画布（内置商品挂接 + 创意描述 + 灵感乍现） */}
              <div className="ds-hero-composer">
                {/* 顶部内嵌选品条（参考即梦 / TapNow 参考图直嵌画布，单品零重复标签） */}
                <div className="ds-hero-product-bar">
                  <button
                    type="button"
                    className={`ds-hero-product-btn${pickedCatalogItems.length === 0 ? ' is-empty' : ''}`}
                    onClick={() => setSkuModalOpen(true)}
                  >
                    {pickedCatalogItems.length > 1 ? (
                      <div className="ds-hero-thumb-stack" aria-hidden="true">
                        {pickedCatalogItems.slice(0, 3).map((item, idx) =>
                          item.coverId ? (
                            <img
                              key={item.id}
                              className="ds-hero-stack-img"
                              style={{ zIndex: 3 - idx }}
                              src={fileUrl(client.id, item.coverId)}
                              alt=""
                            />
                          ) : (
                            <span
                              key={item.id}
                              className="ds-hero-stack-img is-empty"
                              style={{ zIndex: 3 - idx }}
                            >
                              <Package size={11} />
                            </span>
                          ),
                        )}
                      </div>
                    ) : pickedCatalogItems[0]?.coverId ? (
                      <img
                        className="ds-hero-thumb"
                        src={fileUrl(client.id, pickedCatalogItems[0].coverId)}
                        alt={pickedCatalogItems[0].productName}
                      />
                    ) : (
                      <span className="ds-hero-thumb is-empty" aria-hidden="true">
                        {pickedCatalogItems.length === 0 ? <Plus size={14} /> : <Package size={14} />}
                      </span>
                    )}

                    <div className="ds-hero-product-txt">
                      <b>
                        {pickedCatalogItems.length === 0
                          ? productsPending
                            ? '正在加载商品库…'
                            : '选择关联商品 SPU / SKU'
                          : pickedCatalogItems.length === 1
                            ? pickedCatalogItems[0].level === 'SKU' && pickedCatalogItems[0].specLabel
                              ? `${pickedCatalogItems[0].productName} · ${pickedCatalogItems[0].specLabel}`
                              : pickedCatalogItems[0].productName
                            : `${pickedCatalogItems[0].productName} 等 ${pickedCatalogItems.length} 项`}
                      </b>
                      <small className="num">
                        {pickedCatalogItems.length === 0
                          ? `商品库共 ${products.length} 款 · 支持 SPU / SKU 多选`
                          : pickedCatalogItems.length === 1
                            ? `${pickedCatalogItems[0].level} ${pickedCatalogItems[0].skuCode || pickedCatalogItems[0].spuCode}${pickedProduct ? ` · ${pickedProduct.group.assets.length} 张素材` : ''}`
                            : `${pickedCatalogItems.filter((x) => x.level === 'SPU').length} SPU · ${pickedCatalogItems.filter((x) => x.level === 'SKU').length} SKU`}
                      </small>
                    </div>

                    <span className="ds-hero-product-act">
                      {pickedCatalogItems.length > 0 ? '切换' : '选择'}
                    </span>
                  </button>

                  {/* 仅多选（>=2项）时展开可单独移除的轻标签，单品绝不重复占空间 */}
                  {pickedCatalogItems.length > 1 && (
                    <div className="ds-hero-multi-chips" aria-label="已选多项商品">
                      {pickedCatalogItems.map((item) => (
                        <span key={item.id} className="ds-hero-chip">
                          <span className="ds-hero-chip-txt">
                            {item.level === 'SKU' && item.specLabel
                              ? `${item.productName}·${item.specLabel}`
                              : item.productName}
                          </span>
                          <button
                            type="button"
                            className="ds-hero-chip-rm"
                            aria-label={`移除 ${item.productName}`}
                            onClick={() => removePickedItem(item.id)}
                          >
                            <X size={10} aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                      <button
                        type="button"
                        className="ds-hero-chip-clear"
                        onClick={() => {
                          userClearedProductsRef.current = true;
                          setPickedCatalogItems([]);
                        }}
                      >
                        清空
                      </button>
                    </div>
                  )}
                </div>

                {/* 核心创意输入框：支持 ⌘/Ctrl + Enter 极速发起 */}
                <div className="ds-hero-input-wrap">
                  <textarea
                    id="ds-prompt"
                    rows={6}
                    className="ds-prompt-hero-textarea"
                    maxLength={600}
                    placeholder={spec.promptPlaceholder}
                    aria-label={spec.promptLabel}
                    value={prompt}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPrompt(val);
                      setPromptSource(val.trim() ? 'user' : 'empty');
                    }}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !busyPreview) {
                        e.preventDefault();
                        handlePrimaryAction();
                      }
                    }}
                  />
                </div>

                {/* 主画布底部轻操作栏：灵感乍现 + 撤销 + 字数与快捷键 */}
                <div className="ds-prompt-hero-foot">
                  <div className="ds-prompt-hero-actions">
                  {prompt && <button type="button" className="ds-spark-btn" onClick={()=>{setPrevPromptBeforeAi(prompt);setPrompt('');setPromptSource('empty')}}>清空</button>}
                    <button
                      type="button"
                      className="ds-spark-btn"
                      disabled={rewritingPrompt}
                      title={
                        prompt.trim() && promptSource === 'user'
                          ? '严格以你输入的创意为核心，结合商品库细节进行润色'
                          : '基于商品库解析细节，由 AI 随机提供创意方向与灵感'
                      }
                      onClick={() => void handleAiRewritePrompt()}
                    >
                      <Wand2 size={12} aria-hidden="true" />
                      <span>
                        {rewritingPrompt
                          ? '构思中…'
                          : prompt.trim() && promptSource === 'user'
                            ? 'AI 润色'
                            : '灵感乍现'}
                      </span>
                    </button>
                    {prevPromptBeforeAi !== null && (
                      <button
                        type="button"
                        className="ds-ghost-mini-btn"
                        title="撤销本次灵感乍现"
                        onClick={() => {
                          setPrompt(prevPromptBeforeAi);
                          setPromptSource(prevPromptBeforeAi.trim() ? 'user' : 'empty');
                          setPrevPromptBeforeAi(null);
                        }}
                      >
                        <RotateCcw size={11} aria-hidden="true" />
                        <span>撤销</span>
                      </button>
                    )}
                  </div>
                  <span className="ds-prompt-hero-count num" title="按 Cmd/Ctrl + Enter 快速生成">
                    {prompt.length > 0 ? `${prompt.length}/600` : '⌘↵ 生成'}
                  </span>
                </div>
              </div>

              {/* 极简创作形态双切（视频生成 | 3s Live 实况图，呼应光影云暖琥珀极光） */}
              {simple?<div className="fine-mode"><b>输出形式</b><ChoiceMenu name="输出形式" value={liveMode?'live':'film'} change={v=>toggleLiveMode(v==='live')} options={[{id:'film',title:'视频成片',note:'按所选时长生成'},{id:'live',title:'Live 实况图',note:'3 秒动态画面'}]}/></div>:<div className="ds-mode-pill-row" role="radiogroup" aria-label="创作形态切换">
                <button
                  type="button"
                  role="radio"
                  aria-checked={!liveMode}
                  className={`ds-mode-pill${!liveMode ? ' is-active' : ''}`}
                  onClick={() => toggleLiveMode(false)}
                >
                  <span>视频生成</span>
                  <small className="num">
                    {!liveMode ? `${duration}s` : `${prevDurationBeforeLiveRef.current}s`}
                  </small>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={liveMode}
                  className={`ds-mode-pill is-live-pill${liveMode ? ' is-active' : ''}`}
                  onClick={() => toggleLiveMode(true)}
                >
                  <Radio size={12} aria-hidden="true" />
                  <span>Live 实况图</span>
                  <small className="num">3s</small>
                </button>
              </div>}

              {simple&&<div className="sx-options">
                <div className="sx-seg">{SHOOT_STYLES.map(st=><button key={st.value} aria-pressed={shootStyle===st.value} onClick={()=>setShootStyle(st.value)}>{st.label}</button>)}</div>
                <div className="sx-quick">
                  <ChoiceMenu name="画面比例" value={ratio} change={v=>setRatio(v as AspectRatio)} options={RATIOS.map(r=>({id:r.value,title:r.value,note:r.hint}))}/>
                  <ChoiceMenu name="视频时长" value={String(duration)} change={v=>handleDurationChange(+v)} options={[...new Set([duration,5,10,15,20,30,45])].sort((a,b)=>a-b).map(n=>({id:String(n),title:n+" 秒",disabled:n>currentModel.maxSec,note:n>currentModel.maxSec?"当前模型暂不支持":({5:"动态特写",10:"单卖点展示",15:"日常种草",20:"场景展示",30:"完整测评",45:"剧情讲解"} as Record<number,string>)[n]}))}/>
                  <ChoiceMenu name="生成数量" value={String(count)} change={v=>setCount(+v as typeof count)} options={COUNTS.map(n=>({id:String(n),title:n+" 条"}))}/>
                </div>
                {count>1&&<label>变化方式<ChoiceMenu name="变化方式" value={strategy} change={v=>setStrategy(v as Strategy)} options={Object.entries(variations).map(([id,v])=>({id,title:id,note:v.slice(0,count).join(" · ")}))}/></label>}
              </div>}
              {/* 模式专属必配字段（仅在复刻 / 导演 / 短剧模式出现，简易出片零干扰） */}
              {mode === 'REMAKE' && (
                <div className="ss-field ds-mode-extra">
                  <div className="ss-label-row">
                    <span className="ss-label">
                      对标参考视频<span className="req">*</span>
                    </span>
                    <span className="ss-hint-inline">参考库或本机目录</span>
                  </div>
                  {selectedRef ? (
                    <div className="ss-ref-picked">
                      <span>参考库 · {selectedRef.name}</span>
                      <button
                        type="button"
                        className="ss-ref-clear"
                        onClick={() => setReferenceAssetId('')}
                      >
                        移除
                      </button>
                    </div>
                  ) : localFolder ? (
                    <div className="ss-ref-picked">
                      <span>
                        本机 · {localFolder.name}（{localFolder.count} 文件）
                      </span>
                      <button
                        type="button"
                        className="ss-ref-clear"
                        onClick={() => setLocalFolder(null)}
                      >
                        移除
                      </button>
                    </div>
                  ) : null}
                  <div className="ss-ref-actions">
                    <button
                      type="button"
                      className="ss-mini-btn"
                      onClick={() => setRefModalOpen(true)}
                    >
                      <Film size={12} aria-hidden="true" />
                      <span>挑参考视频</span>
                    </button>
                    <button
                      type="button"
                      className="ss-mini-btn"
                      onClick={() => folderInputRef.current?.click()}
                    >
                      <FolderOpen size={12} aria-hidden="true" />
                      <span>本机文件夹</span>
                    </button>
                  </div>
                  <GySelect
                    aria-label="复刻改编方向"
                    className="gy-select"
                    value={remakeStyle}
                    onChange={(e) => setRemakeStyle(e.target.value)}
                  >
                    {REMAKE_STYLES.map((st) => (
                      <option key={st} value={st}>
                        改编：{st}
                      </option>
                    ))}
                  </GySelect>
                </div>
              )}

              {mode === 'FRAMEWORK' && (
                <div className="ss-field ds-mode-extra">
                  <div className="ss-label-row">
                    <label className="ss-label" htmlFor="ds-audience">
                      目标人群与切入角度
                    </label>
                    <span className="ss-hint-inline">锚定前 3 秒钩子</span>
                  </div>
                  <input
                    id="ds-audience"
                    className="ss-text-input"
                    maxLength={140}
                    placeholder="例：25–35 岁一线通勤族 · 反常识对比实测切入"
                    value={audienceAngle}
                    onChange={(e) => setAudienceAngle(e.target.value)}
                  />
                </div>
              )}

              {mode === 'STORY' && (
                <div className="ss-field ds-mode-extra">
                  <div className="ss-label-row">
                    <label className="ss-label" htmlFor="ds-story-setup">
                      主角人设与反转冲突
                    </label>
                    <span className="ss-hint-inline">决定前 3 场剧情钩子</span>
                  </div>
                  <input
                    id="ds-story-setup"
                    className="ss-text-input"
                    maxLength={240}
                    placeholder="例：早八赶地铁鞋磨脚尴尬 → 搭档递出主推鞋一秒逆转"
                    value={storySetup}
                    onChange={(e) => setStorySetup(e.target.value)}
                  />
                </div>
              )}

              {/* 底部单表面细分割线上下文与参数坞（归属活动 + 品牌知识 + 高级设置唯一入口，零参数复读） */}
              <div className="ds-dock-list">
                <div className="ds-dock-item ds-dock-select-row">
                  <label className="ds-dock-left" htmlFor="ds-campaign">
                    <FolderKanban size={14} aria-hidden="true" />
                    <b>归属活动</b>
                  </label>
                  {simple?<ChoiceMenu name="归属活动" id="ds-campaign" search openInitially={params.get('panel')==='campaign'} value={campaignId} change={handleCampaignChange} options={[{id:'',title:'不绑定活动'},...editableCampaigns.map(c=>({id:c.id,title:c.name,note:c.period||c.products.length+' 款商品'}))]}/>:<select
                    id="ds-campaign"
                    className="ds-dock-native-select"
                    value={campaignId}
                    onChange={(e) => handleCampaignChange(e.target.value)}
                  >
                    <option value="">不绑定活动</option>
                    {editableCampaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>}
                </div>

                {campaignQuickProducts.length > 0 && (
                  <div className="ds-dock-quick-prods" aria-label="本活动商品快选">
                    {campaignQuickProducts.slice(0, 4).map((p) => {
                      const isPicked = pickedCatalogItems.some((x) => x.anchorId === p.anchorId);
                      return (
                        <button
                          key={p.key}
                          type="button"
                          className={`ds-dock-qchip${isPicked ? ' is-active' : ''}`}
                          aria-pressed={isPicked}
                          onClick={() => toggleQuickProduct(p)}
                        >
                          {p.group.productName}
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  className="ds-dock-item"
                  onClick={() => setKbModalOpen(true)}
                >
                  <span className="ds-dock-left">
                    <BookOpen size={14} aria-hidden="true" />
                    <b>品牌知识</b>
                  </span>
                  <span className="ds-dock-right">
                    <span className="ds-dock-val" title={knowledgeSummary}>
                      {knowledgeSummary}
                    </span>
                    <ChevronRight size={13} className="ds-dock-chev" aria-hidden="true" />
                  </span>
                </button>

                <button
                  type="button"
                  className={`ds-dock-item${advancedCustomCount > 0 ? ' is-custom' : ''}`}
                  aria-expanded={advancedOpen}
                  onClick={() => setAdvancedOpen(true)}
                >
                  <span className="ds-dock-left">
                    <SlidersHorizontal size={14} aria-hidden="true" />
                    <b>高级设置</b>
                    {advancedCustomCount > 0 && (
                      <span className="ds-dock-badge num" title={`已自定义 ${advancedCustomCount} 项`}>
                        {advancedCustomCount}
                      </span>
                    )}
                  </span>
                  <span className="ds-dock-right">
                    <span className="ds-dock-val num" title={advancedSummary}>
                      {simple?currentModel.name+' · '+resolution:advancedSummary}
                    </span>
                    <ChevronRight size={13} className="ds-dock-chev" aria-hidden="true" />
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* 隐藏本机文件夹选择器 */}
          <input
            ref={folderInputRef}
            type="file"
            multiple
            {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
            style={{ display: 'none' }}
            onChange={handleFolderPick}
          />

          {/* 左侧底部雕塑感主发起区（不重复啰嗦规格，只留模型与积分） */}
          <footer className="ss-rail-foot">
            {err && (
              <div className="ss-err" role="alert">
                {err}
              </div>
            )}

            <div className="ds-foot-inner">
              <div className="ss-cost-row">
                {simple?<ChoiceMenu name="生成策略" openInitially={params.get('panel')==='gate'} value={String(gate)} change={v=>setGate(Number(v))} options={[
{id:'0',title:'直接生成',note:'自动编排脚本与分镜'},
{id:'1',title:'先看脚本',note:'修改文案、镜头后再生成'},
{id:'2',title:'先看画面',note:'核对分镜参考图后再生成'}
]}/>:<span className="ds-foot-specs">{currentModel.name} · {resolution}</span>}
                <strong className="num">
                  {(reviewPromptFirst && !(simple && canvasView==='draft' && draft)) ? '脚本审核 0 积分' : `预计 ${count} 积分`}
                </strong>
              </div>

              <button
                type="button"
                className={`ss-cta${liveMode ? ' is-live-cta' : ''}`}
                disabled={busyPreview || (simple && !pickedCatalogItems.length)}
                onClick={handlePrimaryAction}
              >
                {liveMode ? <Radio size={15} aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
                <span>{simple && stage!=='before' && !busyPreview && !reviewPromptFirst && pickedCatalogItems.length ? '再生成一轮 · '+count+' 条' : primaryCtaLabel}</span>
              </button>
            </div>
          </footer>
        </aside>

        {/* 右侧 64% 一体化全生命周期画布：创作流（提示词+渲染卡片+历史成片） / 脚本审核 / 精修审片 */}
        <main className="ss-canvas" aria-label="创作画布与全生命周期成片流">
          {canvasView === 'draft' && draft ? (
            <section className="ds-review-panel" aria-label="提示词与出镜图审核台">
              <div className="ds-rev-nav-row">
                <button
                  type="button"
                  className="ds-back-feed-btn"
                  onClick={() => setCanvasView('feed')}
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                  <span>返回创作流</span>
                </button>
              </div>
              <div className="ds-review-bar">
                <div className="ds-review-bar-info">
                  <h2>
                    脚本分镜审核台 · {draft.shots.length} 镜（{draft.duration}s · {draft.ratio} ·{' '}
                    {draft.includeKeyframes ? '含出镜图' : '纯脚本'}）
                  </h2>
                  <p>
                    逐镜微调画面提示词与台词，确认无误后再并行产出 {count} 条成片。
                  </p>
                </div>
                <div className="ds-review-actions">
                  <button
                    type="button"
                    className="ss-act-btn"
                    onClick={() => setReviewRawMode((v) => !v)}
                  >
                    <FileText size={13} aria-hidden="true" />
                    <span>{reviewRawMode ? '切回分镜编辑' : '查看完整提示词'}</span>
                  </button>
                  <button
                    type="button"
                    className="ss-act-btn"
                    disabled={busyPreview}
                    onClick={() => void handlePreviewPrompt()}
                  >
                    <RefreshCw size={13} aria-hidden="true" />
                    <span>重新编排</span>
                  </button>
                  <button
                    type="button"
                    className="ds-confirm-btn"
                    disabled={busyPreview}
                    onClick={() => void handleGenerateVideos(true)}
                  >
                    <Check size={14} aria-hidden="true" />
                    <span>确认并出 {count} 条成片（{count} 积分）</span>
                  </button>
                </div>
              </div>

              {/* 品牌防竞品 Logo + 知识库合规条 */}
              <div
                className={`ds-guard-strip${draft.guardHits.length > 0 ? ' is-warn' : ''}`}
                role="status"
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  {draft.guardHits.length > 0 ? (
                    <ShieldAlert size={15} aria-hidden="true" />
                  ) : (
                    <ShieldCheck size={15} aria-hidden="true" />
                  )}
                  {draft.guardHits.length > 0 ? (
                    <span>
                      防串牌提醒：检测到{' '}
                      <strong>{draft.guardHits.map((g) => `「${g.word}」`).join('、')}</strong>
                      ，建议替换后再出片。
                    </span>
                  ) : (
                    <span>
                      {draft.brandExclusiveOnly !== false
                        ? '防竞品 Logo 护栏已生效（仅本品牌商品出镜）'
                        : '无标基础穿搭模式（已关闭品牌独占）'}
                      {' · '}
                      合规词已核对 {draft.guardCheckedCount} 条
                      {draft.sceneName ? ` · 场景：${draft.sceneName}` : ''}
                      {draft.bgmLabel ? ` · BGM：${draft.bgmLabel}` : ''}
                      {draft.voiceMode === 'SILENT' ? ' · 无声版' : ''}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  className="ds-link-inline"
                  onClick={() => void copyPromptText(compiledDraftText)}
                >
                  复制全部提示词
                </button>
              </div>

              {reviewRawMode ? (
                <div className="ds-raw-prompt-box">{compiledDraftText}</div>
              ) : (
                <div className="ds-shot-grid">
                  {draft.shots.map((shot) => {
                    const kfBusy = redrawingKey === shot.key;
                    return (
                      <article key={shot.key} className="ds-shot-card">
                        <div className="ds-shot-top">
                          <b>
                            镜 {shot.index} · {shot.title}
                          </b>
                          <span className="ds-shot-time">
                            {shot.startSec}–{shot.endSec}s
                          </span>
                        </div>

                        {draft.includeKeyframes && (
                          <div className="ds-kf-box">
                            {shot.keyframeAssetId ? (
                              <img
                                className={`ds-kf-thumb${draft.ratio === '16:9' || draft.ratio === '4:3' ? ' is-wide' : ''}`}
                                src={fileUrl(client.id, shot.keyframeAssetId)}
                                alt={`${shot.title}出镜图预览`}
                              />
                            ) : (
                              <div
                                className={`ds-kf-thumb${draft.ratio === '16:9' || draft.ratio === '4:3' ? ' is-wide' : ''}`}
                              />
                            )}
                            <div className="ds-kf-meta">
                              <small>
                                <strong>出镜图关键帧</strong>
                                {shot.redrawCount ? `（已重绘 ${shot.redrawCount} 次）` : ''}
                                <br />
                                {shot.keyframeStyle || '按商品主视觉与运镜构图'}
                              </small>
                              <button
                                type="button"
                                className="ss-mini-btn"
                                disabled={kfBusy}
                                onClick={() => void handleRedrawKeyframe(shot)}
                              >
                                <RefreshCw size={12} aria-hidden="true" />
                                <span>{kfBusy ? '重绘中…' : '重绘此镜出镜图'}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        <label className="ds-shot-field">
                          <span>运镜与光影提示</span>
                          <input
                            value={shot.cameraNote}
                            onChange={(e) => updateDraftShot(shot.key, { cameraNote: e.target.value })}
                          />
                        </label>

                        <label className="ds-shot-field">
                          <span>画面生成提示词</span>
                          <textarea
                            rows={3}
                            value={shot.visualPrompt}
                            onChange={(e) =>
                              updateDraftShot(shot.key, { visualPrompt: e.target.value })
                            }
                          />
                        </label>

                        <label className="ds-shot-field">
                          <span>{draft.voiceMode === 'SILENT' ? '无声画面备注' : '口播台词'}</span>
                          <textarea
                            rows={2}
                            value={shot.spokenText}
                            onChange={(e) =>
                              updateDraftShot(shot.key, { spokenText: e.target.value })
                            }
                          />
                        </label>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          ) : canvasView === 'review' && reviewActiveBatch ? (
            <ProductionReviewStage
              clientId={client.id}
              batches={reviewBatches}
              activeBatch={reviewActiveBatch}
              initialVideoId={focusedVideoId}
              onSelectBatch={(bid) => {
                if (bid === 'history-review') {
                  if (!focusedHistoryVideo && visibleHistoryVideos[0]) {
                    setFocusedHistoryVideo(visibleHistoryVideos[0]);
                  }
                } else {
                  setFocusedHistoryVideo(null);
                  setActiveBatchId(bid);
                }
              }}
              onRemix={simple?(video,at)=>{setInstruction('');setChange('换开头');setCopies(1);setRemix({video,at})}:undefined}
              onBackToFeed={() => setCanvasView('feed')}
              publishingId={publishingId}
              qcBusyId={qcBusyId}
              exportBusy={exportBusy}
              liveExportBusy={liveExportBusy}
              regenBusyKey={regenBusyKey}
              onTogglePublish={togglePublish}
              onBatchPublish={handleBatchPublish}
              onQcTag={handleQcTag}
              onExportJianying={handleExportJianying}
              onExportLive={handleExportLive}
              onRegenerateSegment={handleRegenerateSegment}
              onCopyPrompt={copyPromptText}
              onLoadBackToReview={loadVideoBackToReview}
              onOpenDetail={(vid) => navigate(`/library/${vid}`)}
            />
          ) : (
            simple&&stage!=='results'?<SimpleStage
              client={client.id} name={pickedCatalogItems[0]?.productName||''} cover={mainPhoto} photos={photoIds}
              stage={stage} demo={demo} instruction={customCompiledPrompt??autoCompiledPrompt} plans={plans} styleName={shootStyleLabel} brief={prompt} onPlan={(i,v)=>setNotes(old=>({...old,[variantKey+i]:v}))} custom={customCompiledPrompt!==null}
              outOfSync={promptOutOfSync} ratio={ratio} duration={duration} count={count} strategy={strategy}
              tasks={activeSimple} historyCount={visibleHistoryVideos.length}
              variants={variantText}
              onCover={selectPhoto} onCopy={()=>void copyPromptText(effectiveCompiledPrompt)}
              onEdit={next=>{if(customCompiledPrompt===null)setCustomPromptBaseSnapshot(autoCompiledPrompt);setCustomCompiledPrompt(next)}}
              reset={()=>{setCustomCompiledPrompt(null);setCustomPromptBaseSnapshot(null)}}
              show={setStage} cancel={handleCancelTask} history={()=>{setHistory(true);setStage('results')}}
              remix={idea=>{setPrompt(idea);setPromptSource('user');setCustomCompiledPrompt(null);setStage('before')}}
            /> :
            <StudioCanvasFeed
              currentOnly={simple&&!history&&simpleBatches.length>0}
              onReuseRound={simple?reuse:undefined}
              clientId={client.id}
              ratio={ratio}
              duration={duration}
              resolution={resolution}
              count={count}
              liveMode={liveMode}
              effectiveCompiledPrompt={effectiveCompiledPrompt}
              isCustomPrompt={customCompiledPrompt !== null}
              promptOutOfSync={promptOutOfSync}
              onChangeCompiledPrompt={(next) => {
                if (customCompiledPrompt === null) {
                  setCustomPromptBaseSnapshot(autoCompiledPrompt);
                }
                setCustomCompiledPrompt(next);
              }}
              onResetAutoPrompt={() => {
                setCustomCompiledPrompt(null);
                setCustomPromptBaseSnapshot(null);
                notify('已恢复随左侧参数自动同步生成指令');
              }}
              onCopyCompiledPrompt={() => void copyPromptText(effectiveCompiledPrompt)}
              tasks={simple?tasks.filter(t=>t.mode==='ONE_CLICK'):tasks}
              onCancelTask={handleCancelTask}
              onDismissTask={handleDismissTask}
              hasPendingDraft={Boolean(draft)}
              draftShotCount={draft?.shots.length ?? 0}
              onOpenDraftReview={() => setCanvasView('draft')}
              onDiscardDraft={() => setDraft(null)}
              batches={(simple?simpleBatches:batches).map((b) => ({
                batchId: b.batchId,
                roundNo: b.roundNo,
                createdAt: b.createdAt,
                projectId: b.project.id,
                variantNames:simple&&b.simpleSnapshot ? directions((b.simpleSnapshot as {strategy:Strategy}).strategy,b.meta.count):undefined,
                campaignId: b.project.campaignId,
                videos: b.videos,
                meta: b.meta,
              }))}
              historyVideos={visibleHistoryVideos}
              historyPending={videoLib.isPending}
              selectedCampaignName={selectedCampaign?.name ?? null}
              publishingId={publishingId}
              exportBusy={exportBusy}
              liveExportBusy={liveExportBusy}
              canLaunchNow={!busyPreview && pickedCatalogItems.length > 0}
              onQuickGenerate={handlePrimaryAction}
              onEnableLiveMode={() => {
                toggleLiveMode(true);
                notify('已切换为 3s Live 实况图模式，可在左侧调整条数后一键批量生成');
              }}
              onInspectVideo={handleInspectVideo}
              onTogglePublish={togglePublish}
              onBatchPublish={handleBatchPublish}
              onExportJianying={handleExportJianying}
              onExportLive={handleExportLive}
            />
          )}
        </main>
      </div>
      </div>

      {simple&&remix&&<dialog className="fine-remix" ref={el=>{if(el&&!el.open)el.showModal()}} aria-label="基于作品再创作" onCancel={()=>setRemix(null)}>
        <header><strong>基于作品再创作</strong><button onClick={()=>setRemix(null)} aria-label="关闭再创作">×</button></header>
        <section>{remix.video.product?.coverId&&<img src={fileUrl(client.id,remix.video.product.coverId)} alt=""/>}
          <div><b>{remix.video.projectName}</b><p>第 {remix.video.no} 版 · {remix.video.ratio} · {remix.video.duration}s</p></div></section>
        <label>修改时间点 · {remix.at.toFixed(1)} 秒<input type="range" min={0} max={remix.video.duration||15} step={0.1} value={remix.at} onChange={e=>setRemix({...remix,at:+e.target.value})}/></label>
        <b>这次想改变什么？</b>
        <nav>{['换开头','换人群','换场景','换卖点','自由修改'].map(k=><button key={k} aria-pressed={change===k} onClick={()=>setChange(k)}>{k}</button>)}</nav>
        <textarea value={instruction} maxLength={380} onChange={e=>setInstruction(e.target.value)} placeholder="描述希望调整的内容，例如开场用鞋底特写…"/>
        <footer><span>生成数量</span>{COUNTS.map(n=><button key={n} aria-pressed={copies===n} onClick={()=>setCopies(n)}>{n}</button>)}
        <button className="fine-apply" onClick={bringBack}>带入创作台 →</button></footer>
      </dialog>}
      {/* 隐藏式「高级设置」侧滑抽屉（默认收起，保持主画面精简居中） */}
      {advancedOpen && (
        <div
          className="ds-adv-backdrop"
          role="presentation"
          onClick={() => setAdvancedOpen(false)}
        >
          <aside
            className="ds-adv-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="高级设置"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="ds-adv-drawer-head">
              <div className="ds-adv-drawer-title">
                <SlidersHorizontal size={15} aria-hidden="true" />
                <b>高级设置</b>
              </div>
              <div className="ds-adv-drawer-acts">
                {advancedCustomCount > 0 && (
                  <button
                    type="button"
                    className="ds-undo-btn"
                    onClick={resetAdvancedDefaults}
                  >
                    <RotateCcw size={11} aria-hidden="true" />
                    <span>重置默认</span>
                  </button>
                )}
                <button
                  type="button"
                  className="ds-adv-close"
                  aria-label="关闭高级设置"
                  onClick={() => setAdvancedOpen(false)}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
            </header>

            <div className="ds-adv-drawer-body">
              <section className="ar-preset-panel">
                <div><input aria-label="预设名称" maxLength={30} placeholder="保存当前参数，例如千川口播" value={presetName} onChange={e=>setPresetName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)savePreset()}}/>
                <button disabled={!presetName.trim()} onClick={savePreset}>{presets.some(p=>p.name===presetName.trim())?'更新同名':'保存预设'}</button></div>
                {presets.map(({name,value})=><div key={name}>
                  <button className="ar-preset-row" aria-label={'套用 '+name} onClick={()=>applyPreset(value)}><b>{name}</b><span>{value.ratio} · {value.duration}s · {value.count} 条</span></button>
                  <button aria-label={'删除 '+name} onClick={()=>{if(window.confirm('删除预设「'+name+'」？'))persist(presets.filter(p=>p.name!==name))}}>×</button>
                </div>)}
              </section>
              {/* 分区一（置顶免滚动）：核心输出规格与条数 */}
              <section className="ds-adv-section">
                <header className="ds-adv-sec-head">
                  <span>核心规格与条数</span>
                </header>

                {/* 生成条数（默认 1 条，置顶让批量 3s Live 零滚动直达） */}
                <div className="ss-field">
                  <div className="ss-label-row">
                    <span className="ss-label">生成条数</span>
                  </div>
                  <div className="ss-seg is-5" role="radiogroup" aria-label="生成条数">
                    {COUNTS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={count === n}
                        className={`ss-seg-btn${count === n ? ' is-active' : ''}`}
                        onClick={() => setCount(n)}
                      >
                        {n} 条
                      </button>
                    ))}
                  </div>
                </div>

                {simple&&count>1&&<div className="sx-options"><label>批量变化<ChoiceMenu name="变化方式" value={strategy} change={v=>setStrategy(v as Strategy)} options={Object.entries(variations).map(([id,v])=>({id,title:id,note:v.slice(0,count).join(" · ")}))}/></label></div>}
                {/* 全画幅比例 */}
                <div className="ss-field">
                  <div className="ss-label-row">
                    <span className="ss-label">画幅比例</span>
                  </div>
                  <div className="ss-seg is-5" role="radiogroup" aria-label="画幅比例">
                    {RATIOS.map((r) => (
                      <button
                        key={r.value}
                        type="button"
                        role="radio"
                        aria-checked={ratio === r.value}
                        title={`${r.value} ${r.hint}`}
                        className={`ss-seg-btn${ratio === r.value ? ' is-active' : ''}`}
                        onClick={() => setRatio(r.value)}
                      >
                        {r.value}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 视频时长滑块（3秒起拉，3s 自动联动 Live 实况图导出） */}
                <div className="ss-field">
                  <div className="ss-label-row">
                    <span className="ss-label">视频时长</span>
                  </div>
                  <DurationSlider
                    value={duration}
                    maxAllowed={currentModel.maxSec}
                    onChange={handleDurationChange}
                    onSwitchToLongModel={() => setFamily('happy-wan')}
                  />
                </div>

                {/* 出片视频模型 + 清晰度 + 投放平台 */}
                <div className="ds-spec-trio">
                  <div className="ss-field">
                    <span className="ss-label">视频模型</span>
                    <ModelDropdown value={family} onChange={handleModelChange} />
                  </div>

                  <div className="ss-field">
                    <label className="ss-label" htmlFor="ds-resolution">
                      清晰度
                    </label>
                    {simple?<ChoiceMenu id="ds-resolution" name="清晰度" value={resolution} change={v=>setResolution(v as typeof resolution)} options={RESOLUTIONS.map(id=>({id,title:id}))}/>: <GySelect
                      id="ds-resolution"
                      className="gy-select"
                      value={resolution}
                      onChange={(e) => setResolution(e.target.value as (typeof RESOLUTIONS)[number])}
                    >
                      {RESOLUTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </GySelect>}
                  </div>

                  <div className="ss-field">
                    <label className="ss-label" htmlFor="ds-channel">
                      投放平台
                    </label>
                    {simple?<ChoiceMenu id="ds-channel" name="投放平台" value={channel} change={setChannel} options={PLATFORMS.map(id=>({id,title:id}))}/>: <GySelect
                      id="ds-channel"
                      className="gy-select"
                      value={channel}
                      onChange={(e) => setChannel(e.target.value)}
                    >
                      {PLATFORMS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </GySelect>}
                  </div>
                </div>
              </section>

              {/* 分区二：导演风格与视听资产 */}
              <section className="ds-adv-section">
                <header className="ds-adv-sec-head">
                  <span>导演风格与视听资产</span>
                </header>

                {/* 带货拍摄模式：AI 自动 / TVC / 口播 / 素人 / 实测 */}
                <div className="ss-field">
                  <div className="ss-label-row">
                    <span className="ss-label">拍摄模式</span>
                  </div>
                  <div className="ss-seg is-5" role="radiogroup" aria-label="带货拍摄模式">
                    {SHOOT_STYLES.map((st) => (
                      <button
                        key={st.value}
                        type="button"
                        role="radio"
                        aria-checked={shootStyle === st.value}
                        className={`ss-seg-btn${shootStyle === st.value ? ' is-active' : ''}`}
                        onClick={() => setShootStyle(st.value)}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 资产库 2×2 精控矩阵：模特库 + 场景库 */}
                <div className="ss-2col">
                  <div className="ss-field">
                    <div className="ss-label-row">
                      <span className="ss-label">模特库</span>
                      <span className="ss-hint-inline num">{models.length} 位</span>
                    </div>
                    <div
                      className={`ds-asset-pick-card${selectedModelAsset ? ' is-picked' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => setAssetPickerKind('model')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setAssetPickerKind('model');
                        }
                      }}
                    >
                      {selectedModelAsset ? (
                        <img
                          className="ds-asset-pick-thumb"
                          src={fileUrl(client.id, selectedModelAsset.id)}
                          alt={selectedModelAsset.name}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <span className="ds-asset-pick-ico">
                          <UserRound size={14} aria-hidden="true" />
                        </span>
                      )}
                      <div className="ds-asset-pick-info">
                        <b title={selectedModelAsset ? selectedModelAsset.name : 'AI 自动匹配'}>
                          {selectedModelAsset ? selectedModelAsset.name : 'AI 自动匹配'}
                        </b>
                      </div>
                      {selectedModelAsset ? (
                        <button
                          type="button"
                          className="ds-asset-pick-clear"
                          aria-label="恢复 AI 自动匹配模特"
                          onClick={(e) => {
                            e.stopPropagation();
                            setModelAssetId('');
                          }}
                        >
                          <X size={12} aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="ds-asset-pick-act">选择</span>
                      )}
                    </div>
                  </div>

                  <div className="ss-field">
                    <div className="ss-label-row">
                      <span className="ss-label">场景库</span>
                      <span className="ss-hint-inline num">{scenes.length} 处</span>
                    </div>
                    <div
                      className={`ds-asset-pick-card${selectedSceneAsset ? ' is-picked' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => setAssetPickerKind('scene')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setAssetPickerKind('scene');
                        }
                      }}
                    >
                      {selectedSceneAsset && selectedSceneAsset.mime.startsWith('image/') ? (
                        <img
                          className="ds-asset-pick-thumb"
                          src={fileUrl(client.id, selectedSceneAsset.id)}
                          alt={selectedSceneAsset.name}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <span className="ds-asset-pick-ico">
                          <ImageIcon size={14} aria-hidden="true" />
                        </span>
                      )}
                      <div className="ds-asset-pick-info">
                        <b title={selectedSceneAsset ? selectedSceneAsset.name : 'AI 自动匹配'}>
                          {selectedSceneAsset ? selectedSceneAsset.name : 'AI 自动匹配'}
                        </b>
                      </div>
                      {selectedSceneAsset ? (
                        <button
                          type="button"
                          className="ds-asset-pick-clear"
                          aria-label="恢复 AI 自动匹配场景"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSceneAssetId('');
                          }}
                        >
                          <X size={12} aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="ds-asset-pick-act">选择</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 资产库 2×2 精控矩阵：声音与音色库 + BGM 配乐 */}
                <div className="ss-2col">
                  <div className="ss-field">
                    <div className="ss-label-row">
                      <span className="ss-label">声音与音色</span>
                      <button
                        type="button"
                        className={`ds-inline-action-btn${isSilentMode ? ' is-on' : ''}`}
                        aria-pressed={isSilentMode}
                        title={isSilentMode ? '取消无声模式' : '一键切换为无声纯画面版本'}
                        onClick={() =>
                          setVoiceChoice((prev) => (prev === 'SILENT' ? 'AUTO' : 'SILENT'))
                        }
                      >
                        {isSilentMode ? '已无声' : '无声版'}
                      </button>
                    </div>
                    <div
                      className={`ds-asset-pick-card${voiceChoice !== 'AUTO' ? ' is-picked' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => setAssetPickerKind('voice')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setAssetPickerKind('voice');
                        }
                      }}
                    >
                      <span className="ds-asset-pick-ico">
                        {isSilentMode ? (
                          <VolumeX size={14} aria-hidden="true" />
                        ) : selectedVoiceAsset ? (
                          <Mic size={14} aria-hidden="true" />
                        ) : (
                          <Volume2 size={14} aria-hidden="true" />
                        )}
                      </span>
                      <div className="ds-asset-pick-info">
                        <b title={resolvedVoiceLabel}>{resolvedVoiceLabel}</b>
                      </div>
                      <span className="ds-asset-pick-act">选择</span>
                    </div>
                  </div>

                  <div className="ss-field">
                    <div className="ss-label-row">
                      <span className="ss-label">BGM 配乐</span>
                      <button
                        type="button"
                        className="ds-inline-action-btn"
                        disabled={isSilentMode}
                        title="粘贴抖音收藏音乐链接一键入库并选用"
                        onClick={() => setDouyinBgmOpen(true)}
                      >
                        抖音导入
                      </button>
                    </div>
                    <div
                      className={`ds-asset-pick-card${!isSilentMode && bgmChoice !== 'AUTO' ? ' is-picked' : ''}${isSilentMode ? ' is-disabled' : ''}`}
                      role="button"
                      tabIndex={isSilentMode ? -1 : 0}
                      aria-disabled={isSilentMode}
                      onClick={() => {
                        if (!isSilentMode) setAssetPickerKind('bgm');
                      }}
                      onKeyDown={(e) => {
                        if (!isSilentMode && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          setAssetPickerKind('bgm');
                        }
                      }}
                    >
                      <span className="ds-asset-pick-ico">
                        <Music2 size={14} aria-hidden="true" />
                      </span>
                      <div className="ds-asset-pick-info">
                        <b title={isSilentMode ? '无声模式下已关闭' : resolvedBgmLabel}>
                          {isSilentMode ? '无声已关闭' : resolvedBgmLabel}
                        </b>
                      </div>
                      <span className="ds-asset-pick-act">选择</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* 分区三：品牌护栏与先审门控 */}
              <section className="ds-adv-section">
                <header className="ds-adv-sec-head">
                  <span>品牌护栏与出片门控</span>
                </header>
                <div
                  className={`ds-guard-panel${brandExclusiveOnly ? ' is-on' : ''}`}
                  role="region"
                  aria-label="品牌护栏与防废片门控"
                >
                  <div className="ds-guard-top">
                    <div className="ds-guard-title-col">
                      <div className="ds-brand-guard-title">
                        <ShieldCheck size={14} aria-hidden="true" />
                        <span>仅允许本品牌商品出镜</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={brandExclusiveOnly}
                      aria-label="是否仅允许本品牌商品出镜（防竞品 Logo 混入）"
                      className={`ds-switch${brandExclusiveOnly ? ' is-on' : ''}`}
                      onClick={() => setBrandExclusiveOnly((v) => !v)}
                    >
                      <span className="ds-switch-thumb" />
                    </button>
                  </div>

                  <div className="ds-guard-sep" />

                  <div className="ds-guard-gates">
                    <label className="ds-gate-row">
                      <span className="ds-gate-left">
                        <input
                          type="checkbox"
                          checked={reviewPromptFirst}
                          onChange={(e) => setReviewPromptFirst(e.target.checked)}
                        />
                        <span>先出脚本提示词审核（0 积分）</span>
                      </span>
                      <span className="ds-gate-tag">
                        {reviewPromptFirst ? '先审后出' : '直接出片'}
                      </span>
                    </label>

                    {spec.allowKeyframes && reviewPromptFirst && (
                      <label className="ds-gate-row is-sub">
                        <span className="ds-gate-left">
                          <input
                            type="checkbox"
                            checked={includeKeyframes}
                            onChange={(e) => setIncludeKeyframes(e.target.checked)}
                          />
                          <span>同步生成分镜出镜图预览</span>
                        </span>
                        <span className="ds-gate-tag">可单镜重绘</span>
                      </label>
                    )}
                  </div>
                </div>
              </section>
            </div>

            <footer className="ds-adv-drawer-foot">
              <span className="ds-adv-foot-meta num">{advancedSummary}</span>
              <button
                type="button"
                className="ds-confirm-btn"
                onClick={() => setAdvancedOpen(false)}
              >
                <Check size={14} aria-hidden="true" />
                <span>完成设置</span>
              </button>
            </footer>
          </aside>
        </div>
      )}

      {/* 商品库 SPU / SKU 多选弹窗 */}
      {skuModalOpen && (
        <SpuSkuPickerModal
          initial={pickedCatalogItems}
          onClose={() => setSkuModalOpen(false)}
          onConfirm={(items) => {
            userClearedProductsRef.current = items.length === 0;
            setPickedCatalogItems(items);
            setSkuModalOpen(false);
          }}
        />
      )}

      {/* 知识库选择弹窗 */}
      {kbModalOpen && (
        <KnowledgePickerModal simple={simple}
          rules={rules}
          memes={memeList}
          guardWords={guardList}
          initial={knowledge}
          onClose={() => setKbModalOpen(false)}
          onConfirm={(next) => {
            setKnowledge(next);
            setKbModalOpen(false);
            notify(
              `已更新知识挂载：${next.ruleIds.length} 条规则 · ${next.memeIds.length} 条热梗 · 防串牌${next.applyGuardWords ? '已开启' : '已关闭'}`,
            );
          }}
        />
      )}

      {/* 参考视频库选择弹窗 */}
      {refModalOpen && (
        <ReferencePicker
          selectedId={referenceAssetId || null}
          onClose={() => setRefModalOpen(false)}
          onPick={(r) => {
            setReferenceAssetId(r.assetId);
            setLocalFolder(null);
            setRefModalOpen(false);
          }}
        />
      )}

      {/* 资产库弹窗选择（模特 / 场景 / 音色 / BGM） */}
      {assetPickerKind && (
        <StudioAssetPickerModal
          kind={assetPickerKind}
          assets={
            assetPickerKind === 'model'
              ? models
              : assetPickerKind === 'scene'
                ? scenes
                : assetPickerKind === 'voice'
                  ? voiceAssets
                  : bgmAssets
          }
          selectedValue={
            assetPickerKind === 'model'
              ? modelAssetId
              : assetPickerKind === 'scene'
                ? sceneAssetId
                : assetPickerKind === 'voice'
                  ? voiceChoice
                  : bgmChoice
          }
          presetVoices={PRESET_VOICES}
          onClose={() => setAssetPickerKind(null)}
          onOpenDouyinImport={
            assetPickerKind === 'bgm'
              ? () => {
                  setAssetPickerKind(null);
                  setDouyinBgmOpen(true);
                }
              : undefined
          }
          onConfirm={(nextVal) => {
            if (assetPickerKind === 'model') setModelAssetId(nextVal);
            else if (assetPickerKind === 'scene') setSceneAssetId(nextVal);
            else if (assetPickerKind === 'voice') setVoiceChoice(nextVal);
            else if (assetPickerKind === 'bgm') setBgmChoice(nextVal);
            setAssetPickerKind(null);
          }}
        />
      )}

      {/* 抖音收藏 BGM 一键导入弹窗 */}
      {douyinBgmOpen && (
        <DouyinBgmImportModal
          onClose={() => setDouyinBgmOpen(false)}
          onImported={(created) => {
            setBgmChoice(`ASSET:${created.id}`);
          }}
        />
      )}
    </section>
  );
}
