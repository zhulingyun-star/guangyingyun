import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Maximize2,
  Mic,
  Music2,
  Package,
  PanelLeftClose,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UploadCloud,
  UserRound,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { fileUrl, friendlyError, jobUrl, post, request } from '../../api';
import { useData, useWorkspace } from '../../components/UI';
import GySelect from '../../gy/Select';
import type { Asset, Preset } from '../../types';
import DouyinBgmImportModal, { isBgmAsset } from '../assetlib/DouyinBgmImportModal';
import SpuSkuPickerModal, { type PickedCatalogItem } from '../home/SpuSkuPickerModal';
import { useGuardWords, useMemes } from '../knowledge/lists';
import { useLibrary, type ProductItem } from '../products/data';
import { useCampaigns, useRefreshCampaigns } from '../projects/campaignData';
import { useRefreshProjects, type Mode, type ProjectItem } from '../projects/data';
import { ReferencePicker } from '../references';
import { useReferenceLibrary } from '../references/data';
import type { VideoItem } from '../library/data';
import KnowledgePickerModal, { type KnowledgeSelection } from './KnowledgePickerModal';
import StudioAssetPickerModal, {
  type PresetVoiceOption,
  type StudioAssetPickerKind,
} from './StudioAssetPickerModal';
import {
  DurationSlider,
  estimateShotsFor,
  ModelDropdown,
  VIDEO_MODELS,
  type VideoFamily,
} from './StudioControls';
import './simpleStudio.css';

export type StudioMode = Extract<Mode, 'ONE_CLICK' | 'FRAMEWORK' | 'REMAKE' | 'STORY'>;
export type AspectRatio = '9:16' | '3:4' | '1:1' | '4:3' | '16:9';
export type ShootStyle = 'AUTO' | 'TVC' | 'TALKING' | 'UGC' | 'TEST';
export type SubtitleStyle = 'AUTO' | 'DYNAMIC' | 'CLEAN' | 'NONE';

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
  starters: string[];
}

const MODE_SPECS: Record<StudioMode, ModeSpec> = {
  ONE_CLICK: {
    key: 'ONE_CLICK',
    title: '简易 · 极速出片',
    subtitle: '一屏选完所有要素 · 生成即展开右侧脚本与成片通道',
    defaultModel: 'seedance-2.5',
    defaultDuration: 15,
    defaultReviewFirst: false,
    allowKeyframes: false,
    defaultKeyframes: false,
    promptLabel: '创意大白话与核心卖点',
    promptPlaceholder: '例：早八通勤穿它走一万步不磨脚，前 3 秒痛点对比抓停，结尾引出限时福利…',
    starters: [
      '早八通勤百搭实测，前 3 秒痛点对比抓停',
      '开箱近景特写材质细节，结尾限时福利引导',
      '一物多穿多场景实拍，突出高性价比口碑',
    ],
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
    promptLabel: '导演创意与卖点重点',
    promptPlaceholder: '例：面向 25–35 岁一线城市通勤人群，用反常识测试切入，强调鞋底回弹与耐看廓形…',
    starters: [
      '反常识痛点实测开场，4 镜递进式结构拆解',
      '商业影棚布光质感特写 + 真实街头上脚对比',
      '老粉复购口碑背书 + 限时礼遇精准转化收口',
    ],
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
    promptLabel: '改编说明与保留亮点',
    promptPlaceholder: '例：保留原片前 3 秒卡点变装节奏，把画面主角换成我们的主推 SKU 并突出透气卖点…',
    starters: [
      '保留原片前 3 秒抓停动作，替换本品与街头背景',
      '沿用原片卡点转场结构，改写为本品痛点口播',
      '提速 15% 剪辑节奏，强化中段细节微距特写',
    ],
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
    promptLabel: '商品植入点与带货收口',
    promptPlaceholder: '例：中段搭档递出主推款一秒救场，自然带出舒适脚感与活动价，不生硬不跳戏…',
    starters: [
      '职场临时上台尴尬救场，自然反转种草主推款',
      '闺蜜/情侣出门审美分歧，上身瞬间真香反转',
      '早八迟到惊险赶地铁，顺带实测轻便与防滑性能',
    ],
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
const CHANNELS = ['千川爆量', '抖音自然流', '小红书种草', '直播间引流'] as const;

const SHOOT_STYLES: { value: ShootStyle; label: string; full: string }[] = [
  { value: 'AUTO', label: 'AI 自动', full: 'AI 自动择优' },
  { value: 'TVC', label: 'TVC', full: 'TVC 商业大片' },
  { value: 'TALKING', label: '口播', full: '口播带货' },
  { value: 'UGC', label: '素人', full: '素人种草' },
  { value: 'TEST', label: '实测', full: '痛点实测' },
];

const SUBTITLE_STYLES: { value: SubtitleStyle; label: string }[] = [
  { value: 'AUTO', label: 'AI 自动（推荐）' },
  { value: 'DYNAMIC', label: '爆量花字（强钩子）' },
  { value: 'CLEAN', label: '极简字幕（高级感）' },
  { value: 'NONE', label: '无花字（纯画面）' },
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

interface DirectBatch {
  batchId: string;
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

function ModeBadgeIcon({ mode }: { mode: StudioMode }) {
  if (mode === 'FRAMEWORK') return <SlidersHorizontal size={15} aria-hidden="true" />;
  if (mode === 'REMAKE') return <Film size={15} aria-hidden="true" />;
  if (mode === 'STORY') return <Clapperboard size={15} aria-hidden="true" />;
  return <Sparkles size={15} aria-hidden="true" />;
}

function ratioClassName(r: string): string {
  if (r === '16:9') return ' is-r-16-9';
  if (r === '4:3') return ' is-r-4-3';
  if (r === '1:1') return ' is-r-1-1';
  if (r === '3:4') return ' is-r-3-4';
  return ' is-r-9-16';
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
  const { client, notify } = useWorkspace();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [params] = useSearchParams();

  const { products, isPending: productsPending } = useLibrary();
  const { refs } = useReferenceLibrary();
  const campQuery = useCampaigns();
  const presetsQuery = useData<Preset[]>('presets');
  const guardWordsQuery = useGuardWords();
  const memesQuery = useMemes();
  const refreshProjects = useRefreshProjects();
  const refreshCampaigns = useRefreshCampaigns();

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

  // 工作台阶段：默认全屏配置（setup），点击生成/预览后左滑为 380px + 右侧脚本视频通道（produce）
  const [layoutPhase, setLayoutPhase] = useState<'setup' | 'produce'>('setup');

  // 核心配置状态（支持 SPU / SKU 多选）
  const [campaignId, setCampaignId] = useState<string>(() => params.get('campaign') ?? '');
  const [pickedCatalogItems, setPickedCatalogItems] = useState<PickedCatalogItem[]>([]);
  const userClearedProductsRef = useRef(false);
  const [prompt, setPrompt] = useState('');
  const [audienceAngle, setAudienceAngle] = useState('');
  const [remakeStyle, setRemakeStyle] = useState<string>(REMAKE_STYLES[0]);
  const [storySetup, setStorySetup] = useState('');

  // 规格参数：默认 9:16 抖音竖屏首位，并行生成 1–5 条下拉
  const [family, setFamily] = useState<VideoFamily>(spec.defaultModel);
  const [duration, setDuration] = useState<number>(spec.defaultDuration);
  const [ratio, setRatio] = useState<AspectRatio>('9:16');
  const [resolution, setResolution] = useState<(typeof RESOLUTIONS)[number]>('720p');
  const [count, setCount] = useState<(typeof COUNTS)[number]>(3);

  // 千川带货导演与资产库配置（全部默认 AI 自动，保证简易上手）
  const [shootStyle, setShootStyle] = useState<ShootStyle>('AUTO');
  const [modelAssetId, setModelAssetId] = useState<string>('');
  const [sceneAssetId, setSceneAssetId] = useState<string>('');
  const [voiceChoice, setVoiceChoice] = useState<string>('AUTO');
  const [bgmChoice, setBgmChoice] = useState<string>('AUTO');
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>('AUTO');
  const [channel, setChannel] = useState<string>(CHANNELS[0]);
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

  // 弹窗 & 生产态交互状态
  const [skuModalOpen, setSkuModalOpen] = useState(false);
  const [assetPickerKind, setAssetPickerKind] = useState<StudioAssetPickerKind | null>(null);
  const [refModalOpen, setRefModalOpen] = useState(false);
  const [douyinBgmOpen, setDouyinBgmOpen] = useState(false);
  const [stageView, setStageView] = useState<'blueprint' | 'review' | 'results'>('blueprint');
  const [reviewRawMode, setReviewRawMode] = useState(false);
  const [draft, setDraft] = useState<PreviewDraft | null>(null);
  const [redrawingKey, setRedrawingKey] = useState<string | null>(null);
  const [busyPreview, setBusyPreview] = useState(false);
  const [busyGenerate, setBusyGenerate] = useState(false);
  const [rewritingPrompt, setRewritingPrompt] = useState(false);
  const [rewriteAttempt, setRewriteAttempt] = useState(0);
  const [prevPromptBeforeAi, setPrevPromptBeforeAi] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [batches, setBatches] = useState<DirectBatch[]>([]);
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [openPromptIds, setOpenPromptIds] = useState<Record<string, boolean>>({});
  const folderInputRef = useRef<HTMLInputElement>(null);

  // 切换模式路由时恢复全屏配置态并同步默认模型/时长
  useEffect(() => {
    setFamily(spec.defaultModel);
    setDuration(spec.defaultDuration);
    setReviewPromptFirst(spec.defaultReviewFirst);
    setIncludeKeyframes(spec.defaultKeyframes);
    setDraft(null);
    setErr('');
    setLayoutPhase('setup');
    setStageView(batches.length ? 'results' : 'blueprint');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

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

  // 默认选中 URL 指定的商品或品牌首个商品
  useEffect(() => {
    if (userClearedProductsRef.current || pickedCatalogItems.length > 0 || !products.length) return;
    const urlProd = params.get('product');
    const matched = urlProd
      ? products.find((p) => p.anchorId === urlProd || p.key === urlProd)
      : products[0];
    if (matched) {
      setPickedCatalogItems([toSpuPickedItem(matched)]);
    }
  }, [products, pickedCatalogItems.length, params]);

  // 复刻模式自动预选首条参考视频
  useEffect(() => {
    if (mode !== 'REMAKE' || referenceAssetId || localFolder || !refs.length) return;
    setReferenceAssetId(refs[0].assetId);
  }, [mode, referenceAssetId, localFolder, refs]);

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
  const subtitleLabel =
    SUBTITLE_STYLES.find((s) => s.value === subtitleStyle)?.label ?? 'AI 自动（推荐）';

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
      subtitleStyle,
      brandExclusiveOnly,
      referenceAssetId: referenceAssetId || null,
      localFolderNote: localFolder ? `本机文件夹「${localFolder.name}」（${localFolder.count} 个文件）` : '',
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

  // 核心卖点与创意大白话 AI 改写
  const handleAiRewritePrompt = async () => {
    if (rewritingPrompt) return;
    setRewritingPrompt(true);
    setErr('');
    const snapshot = prompt;
    try {
      const res = await post<{ rewrittenPrompt: string; angleLabel: string }>(
        `/clients/${client.id}/direct-studio/rewrite-prompt`,
        {
          prompt,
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
      setRewriteAttempt((n) => n + 1);
      notify(`已按「${res.angleLabel}」完成 AI 改写，可继续点击换角度或一键撤销`);
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setRewritingPrompt(false);
    }
  };

  // 第 1 步（可选防废片审核）：左滑进入生产通道，生成提示词与可选分镜出镜图
  const handlePreviewPrompt = async () => {
    if (!validateBeforeRun()) return;
    setErr('');
    setLayoutPhase('produce');
    setBusyPreview(true);
    try {
      const res = await post<PreviewDraft>(`/clients/${client.id}/direct-studio/preview`, buildRequestPayload());
      setDraft({ ...res, ratio: normalizeRatio(res.ratio) });
      setStageView('review');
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

  // 第 2 步（或跳过审核直出）：左滑进入生产通道，正式并行生成 1–5 条视频成片
  const handleGenerateVideos = async (useAuditedDraft: boolean) => {
    if (!validateBeforeRun()) return;
    setErr('');
    setLayoutPhase('produce');
    setBusyGenerate(true);
    try {
      const payload = {
        ...buildRequestPayload(),
        reviewedPrompt: useAuditedDraft,
        promptDraft: useAuditedDraft && draft ? draft.shots : undefined,
      };
      const res = await post<Omit<DirectBatch, 'roundNo' | 'createdAt'>>(
        `/clients/${client.id}/direct-studio/generate`,
        payload,
      );
      const nextBatch: DirectBatch = {
        ...res,
        roundNo: batches.length + 1,
        createdAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
      };
      setBatches((prev) => [nextBatch, ...prev]);
      setActiveBatchId(nextBatch.batchId);
      setStageView('results');
      if (res.videos[0]) {
        setOpenPromptIds((prev) => ({ ...prev, [res.videos[0].id]: !useAuditedDraft }));
      }
      await Promise.all([
        refreshProjects(),
        refreshCampaigns(),
        cache.invalidateQueries({ queryKey: [client.id, 'video-library'] }),
      ]);
      notify(
        useAuditedDraft
          ? `已按审核后的提示词生成 ${res.videos.length} 条成片（消耗 ${res.chargedPoints} 积分）`
          : `已直出 ${res.videos.length} 条成片并附带完整提示词（消耗 ${res.chargedPoints} 积分）`,
      );
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusyGenerate(false);
    }
  };

  const handlePrimaryAction = () => {
    if (reviewPromptFirst) {
      void handlePreviewPrompt();
    } else {
      void handleGenerateVideos(false);
    }
  };

  const activeBatch = useMemo(
    () => batches.find((b) => b.batchId === activeBatchId) ?? batches[0] ?? null,
    [batches, activeBatchId],
  );

  const togglePublish = async (video: VideoItem, next: boolean) => {
    setPublishingId(video.id);
    try {
      await post(`/clients/${client.id}/jobs/${video.id}/publish-asset`, { published: next });
      setBatches((prev) =>
        prev.map((b) => ({
          ...b,
          videos: b.videos.map((v) =>
            v.id === video.id ? { ...v, publishedToAssetLib: next } : v,
          ),
        })),
      );
      await Promise.all([
        refreshCampaigns(),
        cache.invalidateQueries({ queryKey: [client.id, 'video-library'] }),
      ]);
      notify(next ? '已一键归入品牌公共资产库' : '已移出公共资产库（仍保留在活动项目内）');
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setPublishingId(null);
    }
  };

  const copyPromptText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('已复制本次生成的完整提示词到剪贴板');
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
    setLayoutPhase('produce');
    setStageView('review');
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

  const busyAny = busyPreview || busyGenerate;
  const fromCampaign = params.get('campaign');
  const backTo = fromCampaign ? `/campaigns/${fromCampaign}` : '/home';
  const backLabel = fromCampaign ? '返回活动项目' : '返回首页';
  const isSetup = layoutPhase === 'setup';

  const primaryCtaLabel = busyPreview
    ? '正在编排提示词与分镜…'
    : busyGenerate
      ? `正在并行生成 ${count} 条成片…`
      : reviewPromptFirst
        ? spec.allowKeyframes && includeKeyframes
          ? '生成脚本与出镜图（0 视频积分）'
          : '先生成提示词审核（0 视频积分）'
        : `立即直出 ${count} 条成片（${count} 积分）`;

  const currentRatioHint = RATIOS.find((r) => r.value === ratio)?.hint ?? '抖音竖屏';

  return (
    <section className={`dz-view ss-shell${isSetup ? ' is-setup' : ' is-produce'}`}>
      {/* 顶部锁定模式导航栏 */}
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
          <span className="ss-mode-sub">· {spec.subtitle}</span>
        </div>

        <div className="ss-top-right">
          <button
            type="button"
            className="ds-layout-toggle"
            onClick={() => setLayoutPhase((p) => (p === 'setup' ? 'produce' : 'setup'))}
          >
            {isSetup ? (
              <>
                <PanelLeftClose size={13} aria-hidden="true" />
                <span>
                  生产通道
                  {batches.length > 0
                    ? `（${batches.reduce((s, b) => s + b.videos.length, 0)}）`
                    : draft
                      ? '（待审）'
                      : ''}
                </span>
              </>
            ) : (
              <>
                <Maximize2 size={13} aria-hidden="true" />
                <span>展开全屏配置</span>
              </>
            )}
          </button>
          {selectedCampaign && (
            <Link className="ss-top-link" to={`/campaigns/${selectedCampaign.id}`}>
              <span>活动：{selectedCampaign.name}</span>
              <ExternalLink size={12} aria-hidden="true" />
            </Link>
          )}
          <Link className="ss-top-link" to="/asset-library?library=production">
            <span>资产库</span>
          </Link>
        </div>
      </header>

      {/* 双态主体：全屏配置台（setup） <-> 左滑 380px + 右侧脚本与视频生产通道（produce） */}
      <div className={`ss-split${isSetup ? ' is-setup' : ' is-produce'}`}>
        <aside className="ss-rail" aria-label={`${spec.title}参数配置台`}>
          {!isSetup && (
            <div className="ds-rail-mini-head">
              <span>参数配置（已收窄）</span>
              <button
                type="button"
                className="ss-mini-btn"
                onClick={() => setLayoutPhase('setup')}
              >
                <Maximize2 size={12} aria-hidden="true" />
                <span>展开全屏</span>
              </button>
            </div>
          )}

          <div className="ss-rail-scroll">
            <div className="ds-deck-grid">
              {/* ══════ 第 1 栏：商品源与创意内容 ══════ */}
              <div className="ds-deck-col">
                {isSetup && (
                  <div className="ds-col-head">
                    <span className="ds-col-index num">01</span>
                    <b>商品与创意</b>
                  </div>
                )}

                {/* 归属活动项目 */}
                <div className="ss-field">
                  <div className="ss-label-row">
                    <label className="ss-label" htmlFor="ds-campaign">
                      归属活动项目
                    </label>
                    <span className="ss-hint-inline">成片自动沉淀至该活动</span>
                  </div>
                  <GySelect
                    id="ds-campaign"
                    className="gy-select"
                    value={campaignId}
                    onChange={(e) => handleCampaignChange(e.target.value)}
                  >
                    <option value="">不绑定活动（仅归当前分团队）</option>
                    {editableCampaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.subTeamName}
                      </option>
                    ))}
                  </GySelect>
                </div>

                {/* 关联商品 SPU / SKU 多选 */}
                <div className="ss-field">
                  <div className="ss-label-row">
                    <span className="ss-label">
                      关联商品 SPU / SKU<span className="req">*</span>
                    </span>
                    <span className="ss-hint-inline num">
                      {productsPending
                        ? '加载商品库…'
                        : pickedCatalogItems.length > 0
                          ? `已选 ${pickedCatalogItems.length} 项`
                          : `共 ${products.length} 款`}
                    </span>
                  </div>

                  <div className="ss-product-row is-multi">
                    <div className="ss-product-head">
                      {pickedCatalogItems.length > 1 ? (
                        <div className="ss-thumb-stack" aria-hidden="true">
                          {pickedCatalogItems.slice(0, 3).map((item, idx) =>
                            item.coverId ? (
                              <img
                                key={item.id}
                                className="ss-stack-img"
                                style={{ zIndex: 3 - idx }}
                                src={fileUrl(client.id, item.coverId)}
                                alt=""
                              />
                            ) : (
                              <span
                                key={item.id}
                                className="ss-stack-img is-empty"
                                style={{ zIndex: 3 - idx }}
                              >
                                <Package size={12} />
                              </span>
                            ),
                          )}
                        </div>
                      ) : pickedCatalogItems[0]?.coverId ? (
                        <img
                          className="ss-product-thumb"
                          src={fileUrl(client.id, pickedCatalogItems[0].coverId)}
                          alt={pickedCatalogItems[0].productName}
                        />
                      ) : (
                        <span className="ss-product-thumb is-empty">
                          <Package size={16} aria-hidden="true" />
                        </span>
                      )}

                      <div className="ss-product-info">
                        <b>
                          {pickedCatalogItems.length === 0
                            ? '请选择关联商品 SPU / SKU'
                            : pickedCatalogItems.length === 1
                              ? pickedCatalogItems[0].level === 'SKU' && pickedCatalogItems[0].specLabel
                                ? `${pickedCatalogItems[0].productName} · ${pickedCatalogItems[0].specLabel}`
                                : pickedCatalogItems[0].productName
                              : `${pickedCatalogItems[0].productName} 等 ${pickedCatalogItems.length} 项`}
                        </b>
                        <small className="num">
                          {pickedCatalogItems.length === 0
                            ? '支持多选 SPU 与具体 SKU 规格'
                            : pickedCatalogItems.length === 1
                              ? `${pickedCatalogItems[0].level} ${pickedCatalogItems[0].skuCode || pickedCatalogItems[0].spuCode}${pickedProduct ? ` · ${pickedProduct.group.assets.length} 图` : ''}`
                              : `${pickedCatalogItems.filter((x) => x.level === 'SPU').length} SPU · ${pickedCatalogItems.filter((x) => x.level === 'SKU').length} SKU`}
                        </small>
                      </div>

                      <button
                        type="button"
                        className="ss-mini-btn"
                        onClick={() => setSkuModalOpen(true)}
                      >
                        {pickedCatalogItems.length > 0 ? '管理' : '选择'}
                      </button>
                    </div>

                    {pickedCatalogItems.length > 0 && (
                      <div className="ss-picked-list" aria-label="已选 SPU 与 SKU 列表">
                        {pickedCatalogItems.map((item) => (
                          <span key={item.id} className="ss-picked-item">
                            <span className="ss-picked-lvl">{item.level}</span>
                            <span
                              className="ss-picked-txt"
                              title={
                                item.level === 'SKU' && item.specLabel
                                  ? `${item.productName} · ${item.specLabel}`
                                  : item.productName
                              }
                            >
                              {item.level === 'SKU' && item.specLabel
                                ? `${item.productName} · ${item.specLabel}`
                                : item.productName}
                            </span>
                            <button
                              type="button"
                              className="ss-picked-rm"
                              aria-label={`移除 ${item.productName}`}
                              onClick={() => removePickedItem(item.id)}
                            >
                              <X size={11} aria-hidden="true" />
                            </button>
                          </span>
                        ))}
                        {pickedCatalogItems.length > 1 && (
                          <button
                            type="button"
                            className="ss-picked-clear"
                            onClick={() => {
                              userClearedProductsRef.current = true;
                              setPickedCatalogItems([]);
                            }}
                          >
                            清空
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {campaignQuickProducts.length > 0 && (
                    <div className="ss-sku-quick" aria-label="本活动已引入商品快选">
                      <span className="ss-sku-quick-lbl">活动多选：</span>
                      {campaignQuickProducts.slice(0, 4).map((p) => {
                        const isPicked = pickedCatalogItems.some((x) => x.anchorId === p.anchorId);
                        return (
                          <button
                            key={p.key}
                            type="button"
                            className={`ss-sku-quick-btn${isPicked ? ' is-active' : ''}`}
                            aria-pressed={isPicked}
                            onClick={() => toggleQuickProduct(p)}
                          >
                            {p.group.productName}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 模式专属必配字段 */}
                {mode === 'REMAKE' && (
                  <div className="ss-field">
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
                  <div className="ss-field">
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
                  <div className="ss-field">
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

                {/* 创意大白话 + AI 改写 */}
                <div className="ss-field ds-field-grow">
                  <div className="ss-label-row">
                    <label className="ss-label" htmlFor="ds-prompt">
                      {spec.promptLabel}
                    </label>
                    <div className="ds-prompt-tools">
                      {prevPromptBeforeAi !== null && (
                        <button
                          type="button"
                          className="ds-undo-btn"
                          title="撤销本次 AI 改写"
                          onClick={() => {
                            setPrompt(prevPromptBeforeAi);
                            setPrevPromptBeforeAi(null);
                          }}
                        >
                          <RotateCcw size={11} aria-hidden="true" />
                          <span>撤销</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="ds-ai-rewrite-btn"
                        disabled={rewritingPrompt}
                        title="根据当前商品、拍摄模式与卖点大白话，AI 一键改写为千川高转化脚本创意"
                        onClick={() => void handleAiRewritePrompt()}
                      >
                        <Wand2 size={11} aria-hidden="true" />
                        <span>{rewritingPrompt ? '改写中…' : 'AI 改写'}</span>
                      </button>
                      <span className="ss-hint-inline num">{prompt.length}/600</span>
                    </div>
                  </div>
                  <textarea
                    id="ds-prompt"
                    className="ss-textarea"
                    maxLength={600}
                    placeholder={spec.promptPlaceholder}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                  />
                  <div className="ss-quick-prompts">
                    {spec.starters.slice(0, 2).map((s) => (
                      <button
                        key={s}
                        type="button"
                        className="ss-prompt-chip"
                        onClick={() => setPrompt((prev) => (prev ? `${prev}；${s}` : s))}
                      >
                        + {s}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 知识库单行挂载 */}
                <div className="ss-field">
                  <div className="ds-kb-trigger-row">
                    <div className="ds-kb-trigger-info">
                      <BookOpen size={15} aria-hidden="true" />
                      <div>
                        <b>品牌知识库与合规词</b>
                        <small>{knowledgeSummary}</small>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="ss-mini-btn"
                      onClick={() => setKbModalOpen(true)}
                    >
                      选择
                    </button>
                  </div>
                </div>
              </div>

              {/* ══════ 第 2 栏：千川带货拍摄模式与视听资产库联动 ══════ */}
              <div className="ds-deck-col">
                {isSetup && (
                  <div className="ds-col-head">
                    <span className="ds-col-index num">02</span>
                    <b>拍摄模式与视听资产</b>
                    <span className="ds-col-tip">默认 AI 智能择优</span>
                  </div>
                )}

                {/* 拍摄模式：AI 自动 / TVC / 口播 / 素人 / 实测 */}
                <div className="ss-field">
                  <div className="ss-label-row">
                    <span className="ss-label">带货拍摄模式</span>
                    <span className="ss-hint-inline">{shootStyleLabel}</span>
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

                {/* 模特库 + 场景库（弹窗选择资产库对应资产） */}
                <div className="ss-2col">
                  <div className="ss-field">
                    <div className="ss-label-row">
                      <span className="ss-label">模特库</span>
                      <span className="ss-hint-inline num">共 {models.length} 位</span>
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
                          <UserRound size={15} aria-hidden="true" />
                        </span>
                      )}
                      <div className="ds-asset-pick-info">
                        <b title={selectedModelAsset ? selectedModelAsset.name : 'AI 自动匹配'}>
                          {selectedModelAsset ? selectedModelAsset.name : 'AI 自动匹配'}
                        </b>
                        <small>{selectedModelAsset ? '已选模特资产' : '点击从模特库挑选'}</small>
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
                      <span className="ss-hint-inline num">共 {scenes.length} 处</span>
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
                          <ImageIcon size={15} aria-hidden="true" />
                        </span>
                      )}
                      <div className="ds-asset-pick-info">
                        <b title={selectedSceneAsset ? selectedSceneAsset.name : 'AI 自动匹配'}>
                          {selectedSceneAsset ? selectedSceneAsset.name : 'AI 自动匹配'}
                        </b>
                        <small>{selectedSceneAsset ? '已选场景资产' : '点击从场景库挑选'}</small>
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

                {/* 声音与音色库（弹窗选择 + 试听 + 快捷无声切换） */}
                <div className="ss-field">
                  <div className="ss-label-row">
                    <span className="ss-label">声音与音色库</span>
                    <span className="ss-hint-inline num">
                      {isSilentMode ? '静音纯画面' : `音色库 ${voiceAssets.length} 款`}
                    </span>
                  </div>
                  <div className={`ds-asset-pick-row${voiceChoice !== 'AUTO' ? ' is-picked' : ''}`}>
                    <span className="ds-asset-pick-ico">
                      {isSilentMode ? (
                        <VolumeX size={15} aria-hidden="true" />
                      ) : selectedVoiceAsset ? (
                        <Mic size={15} aria-hidden="true" />
                      ) : (
                        <Volume2 size={15} aria-hidden="true" />
                      )}
                    </span>
                    <div className="ds-asset-pick-info">
                      <b title={resolvedVoiceLabel}>{resolvedVoiceLabel}</b>
                      <small>
                        {isSilentMode
                          ? '无口播无配乐输出'
                          : selectedVoiceAsset
                            ? '已选品牌音色库资产'
                            : '支持弹窗试听与切换音色库'}
                      </small>
                    </div>
                    <div className="ds-asset-pick-actions">
                      <button
                        type="button"
                        className={`ss-mini-btn ds-silent-toggle${isSilentMode ? ' is-on' : ''}`}
                        aria-pressed={isSilentMode}
                        title={isSilentMode ? '取消无声模式' : '切换为无声纯画面版本'}
                        onClick={() => setVoiceChoice((prev) => (prev === 'SILENT' ? 'AUTO' : 'SILENT'))}
                      >
                        {isSilentMode ? '已无声' : '无声版'}
                      </button>
                      <button
                        type="button"
                        className="ss-mini-btn"
                        onClick={() => setAssetPickerKind('voice')}
                      >
                        选择
                      </button>
                    </div>
                  </div>
                </div>

                {/* BGM 音乐库（弹窗试听选择 + 抖音收藏一键导入） */}
                <div className="ss-field">
                  <div className="ss-label-row">
                    <span className="ss-label">BGM 配乐</span>
                    <span className="ss-hint-inline num">曲库 {bgmAssets.length} 首</span>
                  </div>
                  <div
                    className={`ds-asset-pick-row${!isSilentMode && bgmChoice !== 'AUTO' ? ' is-picked' : ''}${isSilentMode ? ' is-disabled' : ''}`}
                  >
                    <span className="ds-asset-pick-ico">
                      <Music2 size={15} aria-hidden="true" />
                    </span>
                    <div className="ds-asset-pick-info">
                      <b title={isSilentMode ? '无声模式下已关闭配乐' : resolvedBgmLabel}>
                        {isSilentMode ? '无声模式下已关闭配乐' : resolvedBgmLabel}
                      </b>
                      <small>
                        {isSilentMode
                          ? '取消无声版后可从曲库挑选'
                          : selectedBgmAsset
                            ? selectedBgmAsset.metadata?.source === 'douyin-fav'
                              ? '抖音收藏入库 · 已选配乐'
                              : '品牌 BGM 曲库 · 已选配乐'
                            : '支持试听品牌曲库或抖音收藏导入'}
                      </small>
                    </div>
                    <div className="ds-asset-pick-actions">
                      <button
                        type="button"
                        className="ss-mini-btn"
                        disabled={isSilentMode}
                        onClick={() => setAssetPickerKind('bgm')}
                      >
                        选择
                      </button>
                      <button
                        type="button"
                        className="ss-mini-btn"
                        disabled={isSilentMode}
                        title="粘贴抖音收藏音乐链接一键入库并选用"
                        onClick={() => setDouyinBgmOpen(true)}
                      >
                        抖音导入
                      </button>
                    </div>
                  </div>
                </div>

                {/* 花字字幕 + 投放渠道 */}
                <div className="ss-2col">
                  <div className="ss-field">
                    <label className="ss-label" htmlFor="ds-subtitle">
                      花字与字幕
                    </label>
                    <GySelect
                      id="ds-subtitle"
                      className="gy-select"
                      value={subtitleStyle}
                      onChange={(e) => setSubtitleStyle(e.target.value as SubtitleStyle)}
                    >
                      {SUBTITLE_STYLES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </GySelect>
                  </div>

                  <div className="ss-field">
                    <label className="ss-label" htmlFor="ds-channel">
                      投放渠道
                    </label>
                    <GySelect
                      id="ds-channel"
                      className="gy-select"
                      value={channel}
                      onChange={(e) => setChannel(e.target.value)}
                    >
                      {CHANNELS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </GySelect>
                  </div>
                </div>

                {/* 非复刻模式的附加参考素材（单行收口，极省纵向空间） */}
                {mode !== 'REMAKE' && (
                  <div className="ss-field ds-ref-inline-row">
                    <span className="ss-label">参考素材（可选）</span>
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
                          本机 · {localFolder.name}（{localFolder.count}）
                        </span>
                        <button
                          type="button"
                          className="ss-ref-clear"
                          onClick={() => setLocalFolder(null)}
                        >
                          移除
                        </button>
                      </div>
                    ) : (
                      <div className="ss-ref-actions">
                        <button
                          type="button"
                          className="ss-mini-btn"
                          onClick={() => setRefModalOpen(true)}
                        >
                          <Film size={12} aria-hidden="true" />
                          <span>参考视频库</span>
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
                    )}
                  </div>
                )}
              </div>

              {/* ══════ 第 3 栏：画面规格、1-5条并行与品牌独占护栏 ══════ */}
              <div className="ds-deck-col">
                {isSetup && (
                  <div className="ds-col-head">
                    <span className="ds-col-index num">03</span>
                    <b>画面规格与品牌护栏</b>
                  </div>
                )}

                {/* 出片视频模型 */}
                <div className="ss-field">
                  <div className="ss-label-row">
                    <span className="ss-label">出片视频模型</span>
                    <span className="ss-hint-inline">下拉切换时长上限</span>
                  </div>
                  <ModelDropdown value={family} onChange={handleModelChange} />
                </div>

                {/* 视频时长滑块 */}
                <div className="ss-field">
                  <div className="ss-label-row">
                    <span className="ss-label">视频时长（拖动调节）</span>
                    <span className="ss-hint-inline">点击刻度快速吸附</span>
                  </div>
                  <DurationSlider
                    value={duration}
                    maxAllowed={currentModel.maxSec}
                    onChange={setDuration}
                    onSwitchToLongModel={() => setFamily('happy-wan')}
                  />
                </div>

                {/* 全画幅比例：抖音 9:16 默认首位，文字严格居中 */}
                <div className="ss-field">
                  <div className="ss-label-row">
                    <span className="ss-label">画幅比例（全画幅）</span>
                    <span className="ss-hint-inline num">
                      {ratio} · {currentRatioHint}
                    </span>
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

                {/* 清晰度 + 并行生成（均采用标准下拉，支持 1-5 条） */}
                <div className="ss-2col">
                  <div className="ss-field">
                    <label className="ss-label" htmlFor="ds-resolution">
                      清晰度
                    </label>
                    <GySelect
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
                    </GySelect>
                  </div>

                  <div className="ss-field">
                    <label className="ss-label" htmlFor="ds-count">
                      并行生成
                    </label>
                    <GySelect
                      id="ds-count"
                      className="gy-select"
                      value={String(count)}
                      onChange={(e) => setCount(Number(e.target.value) as (typeof COUNTS)[number])}
                    >
                      {COUNTS.map((n) => (
                        <option key={n} value={n}>
                          {n} 条并行
                        </option>
                      ))}
                    </GySelect>
                  </div>
                </div>

                {/* 底部治理组：品牌独占护栏 + 防废片门控（对齐三栏底部基线，消除留白空洞） */}
                <div className="ds-col-bottom-group">
                  <div
                    className={`ds-brand-guard-card${brandExclusiveOnly ? ' is-on' : ''}`}
                    role="region"
                    aria-label="品牌独占出镜护栏"
                  >
                    <div className="ds-brand-guard-head">
                      <div className="ds-brand-guard-title">
                        <ShieldCheck size={15} aria-hidden="true" />
                        <span>仅允许本品牌商品出镜</span>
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
                    <p className="ds-brand-guard-desc">
                      {brandExclusiveOnly
                        ? '已开启防竞品 Logo 混入：禁止画面出现其他品牌标志与竞品服饰（如做鞋款时混入竞品上衣）。'
                        : '已关闭品牌独占：关联商品若缺少全身穿搭图，允许搭配无 Logo 纯色基础款补全造型。'}
                    </p>
                  </div>

                  {/* 防废片门控（先审提示词 / 分镜出镜图） */}
                  <div className="ds-gate-box" aria-label="防废片流程节奏控制">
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

          {/* 底部统一行动条（全屏态横向居底，生产态收敛为 380px 底部操作条） */}
          <footer className="ss-rail-foot">
            {err && (
              <div className="ss-err" role="alert">
                {err}
              </div>
            )}

            <div className="ds-foot-inner">
              <div className="ss-cost-row">
                <span className="ds-foot-specs num">
                  {currentModel.name} · {duration}s · {ratio} · {resolution} · {count}条
                  {isSetup && (
                    <>
                      {' · '}
                      {shootStyleLabel} · {brandExclusiveOnly ? '防竞品Logo已开' : '无标基础穿搭'}
                      {isSilentMode ? ' · 无声版' : ''}
                    </>
                  )}
                </span>
                <strong className="num">
                  {reviewPromptFirst ? '脚本审核 0 积分' : `预计 ${count} 积分`}
                </strong>
              </div>

              <button
                type="button"
                className="ss-cta"
                disabled={busyAny || pickedCatalogItems.length === 0}
                onClick={handlePrimaryAction}
              >
                <Sparkles size={15} aria-hidden="true" />
                <span>{primaryCtaLabel}</span>
              </button>
            </div>
          </footer>
        </aside>

        {/* 右侧脚本与视频生产通道 */}
        <main className="ss-canvas" aria-label="脚本审核与视频生产通道" aria-hidden={isSetup}>
          <div className="ds-stage-nav">
            <div className="ds-stage-tabs" role="tablist" aria-label="生产通道阶段视图">
              <button
                type="button"
                role="tab"
                aria-selected={stageView === 'blueprint'}
                className={`ds-stage-tab${stageView === 'blueprint' ? ' is-active' : ''}`}
                onClick={() => setStageView('blueprint')}
              >
                配置摘要
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={stageView === 'review'}
                className={`ds-stage-tab${stageView === 'review' ? ' is-active' : ''}`}
                disabled={!draft}
                onClick={() => draft && setStageView('review')}
              >
                脚本与分镜审核{draft ? `（${draft.shots.length} 镜）` : ''}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={stageView === 'results'}
                className={`ds-stage-tab${stageView === 'results' ? ' is-active' : ''}`}
                disabled={!batches.length}
                onClick={() => batches.length && setStageView('results')}
              >
                成片通道（{batches.reduce((sum, b) => sum + b.videos.length, 0)}）
              </button>
            </div>
            {activeBatch && stageView === 'results' && (
              <div className="ss-res-meta">
                <Link className="ss-top-link" to={`/p/${activeBatch.project.id}`}>
                  <span>进入完整编导室</span>
                  <ExternalLink size={12} aria-hidden="true" />
                </Link>
              </div>
            )}
          </div>

          {busyAny ? (
            <div>
              <div className="ss-res-head" style={{ marginBottom: 14 }}>
                <div className="ss-res-meta">
                  <strong>
                    {busyPreview
                      ? '正在结合拍摄模式、视听资产与品牌防串牌护栏编排逐镜脚本…'
                      : `正在并行渲染 ${count} 条成片（${currentModel.name} · ${duration}s · ${ratio} · ${resolution}）…`}
                  </strong>
                </div>
              </div>
              <div className="ss-skeleton-grid">
                {Array.from({ length: busyPreview ? Math.min(3, estimateShotsFor(duration)) : count }).map(
                  (_, idx) => (
                    <div key={idx} className="ss-skel-card">
                      <div className="ss-skel-box" />
                      <div className="ss-skel-line" style={{ width: '72%' }} />
                      <div className="ss-skel-line" style={{ width: '48%' }} />
                    </div>
                  ),
                )}
              </div>
            </div>
          ) : stageView === 'review' && draft ? (
            <section className="ds-review-panel" aria-label="提示词与出镜图审核台">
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
                    disabled={busyAny}
                    onClick={() => void handlePreviewPrompt()}
                  >
                    <RefreshCw size={13} aria-hidden="true" />
                    <span>重新编排</span>
                  </button>
                  <button
                    type="button"
                    className="ds-confirm-btn"
                    disabled={busyAny}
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
          ) : stageView === 'results' && activeBatch ? (
            <>
              <div className="ss-res-head">
                <div className="ss-batch-tabs" role="tablist" aria-label="生成批次切换">
                  {batches.map((b) => (
                    <button
                      key={b.batchId}
                      type="button"
                      role="tab"
                      aria-selected={b.batchId === activeBatch.batchId}
                      className={`ss-batch-tab${b.batchId === activeBatch.batchId ? ' is-active' : ''}`}
                      onClick={() => setActiveBatchId(b.batchId)}
                    >
                      第 {b.roundNo} 轮 · {b.videos.length} 条 · {b.createdAt}
                    </button>
                  ))}
                </div>

                <div className="ss-res-meta">
                  <span>
                    {activeBatch.meta.family === 'happy-wan' ? 'Happy Wan' : 'Seedance 2.5'} ·{' '}
                    {activeBatch.meta.duration}s · {activeBatch.meta.ratio} ·{' '}
                    {activeBatch.meta.resolution}
                    {activeBatch.meta.brandExclusiveOnly !== false ? ' · 防竞品Logo已开' : ''}
                    {activeBatch.meta.voiceMode === 'SILENT' ? ' · 无声版' : ''}
                  </span>
                  {activeBatch.project.campaignId && (
                    <Link
                      className="ss-top-link"
                      to={`/campaigns/${activeBatch.project.campaignId}`}
                    >
                      <span>查看所属活动成片</span>
                    </Link>
                  )}
                </div>
              </div>

              <div className="ss-video-grid">
                {activeBatch.videos.map((v, idx) => {
                  const isPub = !!v.publishedToAssetLib;
                  const pubBusy = publishingId === v.id;
                  const letter = String.fromCharCode(65 + idx);
                  const promptOpen = !!openPromptIds[v.id];
                  const fullPrompt =
                    v.compiledPrompt ||
                    (v.segments ?? []).map((s) => `${s.title}：${s.text}`).join('\n');

                  return (
                    <article key={v.id} className="ss-vcard">
                      <div className={`ss-vcard-media${ratioClassName(v.ratio)}`}>
                        <video
                          src={jobUrl(client.id, v.id)}
                          poster={
                            v.product?.coverId ? fileUrl(client.id, v.product.coverId) : undefined
                          }
                          controls
                          playsInline
                          preload="metadata"
                        />
                      </div>

                      <div className="ss-vcard-body">
                        <div className="ss-vcard-top">
                          <b>
                            方案 {letter} · {v.note || v.projectName}
                          </b>
                          <span>
                            {v.ratio} · {v.duration}s · {v.resolution}
                          </span>
                        </div>

                        <div className="ss-vcard-meta">
                          {v.campaignName ? `归属：${v.campaignName}` : '未绑活动'} ·{' '}
                          {isPub ? '已归公共资产库' : '项目内沉淀'}
                          {v.appliedKnowledgeNames && v.appliedKnowledgeNames.length > 0 && (
                            <> · 知识：{v.appliedKnowledgeNames.slice(0, 2).join(' / ')}</>
                          )}
                        </div>

                        <div className="ds-prompt-drawer">
                          <div className="ds-prompt-drawer-head">
                            <button
                              type="button"
                              className="ds-prompt-toggle"
                              aria-expanded={promptOpen}
                              onClick={() =>
                                setOpenPromptIds((prev) => ({ ...prev, [v.id]: !promptOpen }))
                              }
                            >
                              {promptOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                              <span>本次生成提示词与分镜</span>
                            </button>
                            <div style={{ display: 'inline-flex', gap: 10 }}>
                              <button
                                type="button"
                                className="ds-link-inline"
                                onClick={() => void copyPromptText(fullPrompt)}
                              >
                                <Copy size={11} style={{ verticalAlign: '-1px', marginRight: 2 }} />
                                复制
                              </button>
                              <button
                                type="button"
                                className="ds-link-inline"
                                onClick={() => loadVideoBackToReview(v)}
                              >
                                载入微调再出
                              </button>
                            </div>
                          </div>
                          {promptOpen && <div className="ds-prompt-content">{fullPrompt}</div>}
                        </div>

                        <div className="ss-vcard-actions">
                          <button
                            type="button"
                            className={`ss-act-btn${isPub ? '' : ' is-primary'}`}
                            disabled={pubBusy}
                            onClick={() => void togglePublish(v, !isPub)}
                          >
                            <UploadCloud size={13} aria-hidden="true" />
                            <span>
                              {pubBusy
                                ? '处理中…'
                                : isPub
                                  ? '移出公共库'
                                  : '归入公共资产库'}
                            </span>
                          </button>

                          <button
                            type="button"
                            className="ss-act-btn"
                            onClick={() => navigate(`/library/${v.id}`)}
                          >
                            <span>详情 / 重绘</span>
                          </button>

                          <a
                            className="ss-act-btn"
                            href={jobUrl(client.id, v.id, 'mp4', true)}
                            download
                          >
                            <Download size={13} aria-hidden="true" />
                            <span>下载</span>
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="ss-blueprint">
              <div className={`ss-preview-frame${ratioClassName(ratio)}`}>
                {pickedProduct?.group.cover?.id ? (
                  <img
                    src={fileUrl(client.id, pickedProduct.group.cover.id)}
                    alt={pickedProduct.group.productName}
                  />
                ) : (
                  <Package size={32} color="#94a3b8" aria-hidden="true" />
                )}
                <span className="ss-preview-badge">
                  {ratio} · {duration}s · 约 {estimateShotsFor(duration)} 镜
                </span>
              </div>

              <div className="ss-bp-body">
                <div className="ss-bp-head">
                  <h2>
                    {pickedCatalogItems.length === 0
                      ? '等待选择关联商品 SPU / SKU'
                      : pickedCatalogItems.length === 1
                        ? pickedCatalogItems[0].level === 'SKU' && pickedCatalogItems[0].specLabel
                          ? `${pickedCatalogItems[0].productName} · ${pickedCatalogItems[0].specLabel}`
                          : pickedCatalogItems[0].productName
                        : `${pickedCatalogItems[0].productName} 等 ${pickedCatalogItems.length} 项 SPU / SKU`}
                  </h2>
                  <p>
                    {prompt.trim()
                      ? `创意要点：${prompt.trim()}`
                      : '点击左侧底部主按钮开始编排脚本或直接出片；也可随时点击「展开全屏配置」回到三栏一屏配置台。'}
                  </p>
                </div>

                <div className="ss-bp-specs">
                  <div className="ss-spec-item">
                    <span>拍摄模式与渠道</span>
                    <b>
                      {shootStyleLabel} · {channel}
                    </b>
                  </div>
                  <div className="ss-spec-item">
                    <span>画幅 · 清晰度 · 条数</span>
                    <b>
                      {ratio} · {resolution} · 并行 {count} 条
                    </b>
                  </div>
                  <div className="ss-spec-item">
                    <span>模特与场景</span>
                    <b>
                      {selectedModelAsset ? selectedModelAsset.name : 'AI 模特'} /{' '}
                      {selectedSceneAsset ? selectedSceneAsset.name : 'AI 场景'}
                    </b>
                  </div>
                  <div className="ss-spec-item">
                    <span>声音 · BGM · 花字</span>
                    <b>
                      {resolvedVoiceLabel} · {resolvedBgmLabel} · {subtitleLabel}
                    </b>
                  </div>
                  <div className="ss-spec-item">
                    <span>品牌独占出镜护栏</span>
                    <b>{brandExclusiveOnly ? '已开启（严禁竞品 Logo）' : '已关闭（允许无标基础款）'}</b>
                  </div>
                  <div className="ss-spec-item">
                    <span>已挂载知识库</span>
                    <b title={[...selectedRuleNames, ...selectedMemeNames].join('、') || knowledgeSummary}>
                      {selectedRuleNames.length || selectedMemeNames.length
                        ? [...selectedRuleNames, ...selectedMemeNames].slice(0, 2).join(' · ')
                        : knowledgeSummary}
                    </b>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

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
        <KnowledgePickerModal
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
