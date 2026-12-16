export type UserRole = 'ADMIN' | 'LEAD' | 'MAKER' | 'BUYER' | 'VIEWER';

export type BillingMode = 'PLATFORM_POINTS' | 'BYOK_SOFTWARE';

export type VideoMode = 'simple' | 'pro' | 'remake' | 'drama';

export type PointActionKey =
  | 'SKU_AI_PARSE'
  | 'ASSISTANT_CHAT'
  | 'PRO_DIRECTOR_CHAT'
  | 'SIMPLE_STORYBOARD'
  | 'MODEL_LOOKBOOK_GEN'
  | 'DRAMA_KEYFRAME_GEN'
  | 'VIDEO_PARSE_REMAKE'
  | 'DRAMA_SCRIPT_GEN'
  | 'VIDEO_RENDER_SIMPLE'
  | 'VIDEO_RENDER_PRO'
  | 'VIDEO_RENDER_REMAKE'
  | 'VIDEO_RENDER_WHITEMODEL'
  | 'VIDEO_RENDER_DRAMA';

export interface PointPriceItem {
  key: PointActionKey;
  label: string;
  cost: number;
  category: 'AI_ANALYSIS' | 'IMAGE_GEN' | 'VIDEO_RENDER';
}

export interface ByokPublicConfig {
  provider: 'SEEDANCE_VOLC' | 'SILICONFLOW' | 'CUSTOM_OPENAI_COMPAT';
  endpoint: string;
  modelName: string;
  configured: boolean;
  keyMask: string;
  lastVerifiedAt: string | null;
}

export interface ClientWorkspace {
  id: string;
  name: string;
  industry: string;
  billingMode: BillingMode;
  pointsBalance: number;
  freeConfirmLimit: number;
  monthlyBudgetPoints: number;
  byokConfig: ByokPublicConfig;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  avatarText: string;
  clientIds: string[];
  status: 'ACTIVE' | 'DISABLED';
  createdAt: string;
}

export interface InviteCodeRecord {
  code: string;
  role: UserRole;
  clientId: string;
  createdBy: string;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  createdAt: string;
}

export interface LedgerEntry {
  id: string;
  clientId: string;
  userId: string;
  userName: string;
  type: 'DEDUCT' | 'REFUND' | 'TOPUP' | 'BYOK_CALL';
  action: PointActionKey | 'ADMIN_TOPUP';
  actionLabel: string;
  amount: number;
  balanceAfter: number;
  projectId?: string;
  jobId?: string;
  note: string;
  createdAt: string;
}

export interface SkuItem {
  id: string;
  skuCode: string;
  name: string;
  color: string;
  size: string;
  price: number;
  stock: number;
  sellingPoint: string;
  imageUrl: string;
}

export interface SpuItem {
  id: string;
  clientId: string;
  spuCode: string;
  title: string;
  brand: string;
  category: string;
  source: 'FEISHU' | 'CSV' | 'MANUAL';
  coverUrl: string;
  coreSellingPoints: string[];
  targetAudience: string;
  priceRange: string;
  skus: SkuItem[];
  updatedAt: string;
}

export interface FeishuSyncConfig {
  clientId: string;
  tableUrl: string;
  appToken: string;
  tableId: string;
  autoSync: boolean;
  lastSyncAt: string | null;
  lastSyncCount: number;
}

export interface BrandKnowledgeItem {
  id: string;
  clientId: string;
  title: string;
  category: 'BRAND_TONE' | 'SELLING_FRAMEWORK' | 'VISUAL_SPEC';
  content: string;
  updatedAt: string;
}

export interface ForbiddenWordItem {
  id: string;
  clientId: string;
  word: string;
  severity: 'BLOCK' | 'WARN';
  replacement: string;
  category: string;
}

export interface PlatformRuleItem {
  id: string;
  platform: '千川信息流' | '抖音自然流' | '随心推';
  title: string;
  hookSpec: string;
  pacingSpec: string;
  complianceSpec: string;
}

export interface HotMemeItem {
  id: string;
  title: string;
  category: string;
  heatScore: number;
  hookTemplate: string;
  exampleLine: string;
  applicableCategories: string[];
  updatedAt: string;
}

export interface HotMusicItem {
  id: string;
  title: string;
  bpm: number;
  mood: string;
  durationSec: number;
  sceneTag: string;
  heatScore: number;
  beatPoints: string;
  previewFreqs: number[];
}

export interface ModelProfile {
  id: string;
  clientId: string;
  name: string;
  gender: '女' | '男';
  ageRange: string;
  faceStyle: string;
  vibe: string;
  outfitTop: string;
  outfitBottom: string;
  outfitShoes: string;
  outfitAccessory: string;
  authStatus: 'AUTHORIZED' | 'PENDING';
  authExpiry: string;
  avatarUrl: string;
  lookbookPromptSummary: string;
}

export interface VoiceProfile {
  id: string;
  clientId: string;
  name: string;
  gender: '女' | '男';
  tone: string;
  speedLabel: string;
  scene: string;
  phaseNote: string;
  sampleScript: string;
  pitchHz: number;
}

export interface StoryboardShot {
  id: string;
  index: number;
  durationSec: number;
  shotType: string;
  visualDesc: string;
  narration: string;
  onScreenText: string;
  cameraMove: string;
  aiPromptFolded: string;
  keyframeUrl?: string;
  keyframeLocked?: boolean;
  keyframeComposition?: string;
}

export interface CreativeDirection {
  id: string;
  title: string;
  angle: string;
  hookLine: string;
  estimatedCtr: string;
  selected?: boolean;
}

export interface DirectorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  refs?: string[];
  createdAt: string;
}

export interface RemakeMaskRegion {
  id: string;
  label: string;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  replaceTarget: string;
  lightingMatch: string;
}

export interface ProjectFolder {
  id: string;
  clientId: string;
  name: string;
}

export interface ProjectItem {
  id: string;
  clientId: string;
  folderId: string;
  title: string;
  mode: VideoMode;
  pinned: boolean;
  skuId: string;
  spuTitle: string;
  skuLabel: string;
  status: 'DRAFT' | 'SCRIPT_READY' | 'RENDERING' | 'COMPLETED';
  updatedAt: string;
  plainBrief: string;
  selectedModelId?: string;
  selectedVoiceId?: string;
  selectedMemeId?: string;
  selectedMusicId?: string;
  shots: StoryboardShot[];
  creativeDirections?: CreativeDirection[];
  chatMessages?: DirectorMessage[];
  remakeSubMode?: 'CROSS_CATEGORY' | 'WHITE_MODEL';
  referenceVideoId?: string;
  remakeMasks?: RemakeMaskRegion[];
  dramaSubMode?: 'PLAIN_TO_HONGGUO' | 'REPLICATE_DOUYIN_DRAMA';
  dramaTitle?: string;
  dramaCharacters?: { name: string; role: string; modelId?: string; trait: string }[];
  dramaSceneStyle?: string;
  dramaPlacementNote?: string;
}

export interface ReferenceVideoItem {
  id: string;
  clientId: string;
  title: string;
  category: string;
  sourcePlatform: '抖音' | '千川榜单' | '本地上传';
  sourceUrl: string;
  durationSec: number;
  hookType: string;
  coverUrl: string;
  gmvTag: string;
  ctrRate: string;
  beats: { timeRange: string; label: string; detail: string }[];
  whiteModelMaskHint: string;
}

export interface RenderJobItem {
  id: string;
  clientId: string;
  projectId: string;
  projectTitle: string;
  mode: VideoMode;
  skuId: string;
  skuName: string;
  status: 'QUEUED' | 'RENDERING' | 'SUCCEEDED' | 'FAILED';
  progress: number;
  pointsCharged: number;
  refunded: boolean;
  billingMode: BillingMode;
  coverUrl: string;
  durationSec: number;
  resolution: string;
  reviewStatus: 'PENDING' | 'APPROVED' | 'CHANGES_REQUESTED';
  reviewNote: string;
  failReason?: string;
  srtContent: string;
  shotsSummary: string[];
  createdAt: string;
}

export interface LaunchRecordItem {
  id: string;
  clientId: string;
  adName: string;
  skuName: string;
  mode: VideoMode;
  spend: number;
  impressions: number;
  ctr: number;
  retention3s: number;
  roas: number;
  hookUsed: string;
  verdict: 'WINNER' | 'STEADY' | 'FATIGUED';
  promotedToGene: boolean;
  date: string;
}

export interface WinningGeneItem {
  id: string;
  clientId: string;
  title: string;
  sourceAdName: string;
  ctr: number;
  roas: number;
  hookPattern: string;
  category: string;
  createdAt: string;
}

export interface WorkbenchBootstrap {
  user: UserProfile;
  clients: ClientWorkspace[];
  activeClient: ClientWorkspace;
  pricing: PointPriceItem[];
  folders: ProjectFolder[];
  projects: ProjectItem[];
  spus: SpuItem[];
  feishuConfig: FeishuSyncConfig;
  brandKnowledge: BrandKnowledgeItem[];
  forbiddenWords: ForbiddenWordItem[];
  platformRules: PlatformRuleItem[];
  hotMemes: HotMemeItem[];
  hotMusic: HotMusicItem[];
  models: ModelProfile[];
  voices: VoiceProfile[];
  references: ReferenceVideoItem[];
  renderJobs: RenderJobItem[];
  ledger: LedgerEntry[];
  launchRecords: LaunchRecordItem[];
  winningGenes: WinningGeneItem[];
  members: UserProfile[];
  invites: InviteCodeRecord[];
}
