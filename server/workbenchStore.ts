import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  BrandKnowledgeItem,
  ByokPublicConfig,
  ClientWorkspace,
  FeishuSyncConfig,
  ForbiddenWordItem,
  HotMemeItem,
  HotMusicItem,
  InviteCodeRecord,
  LaunchRecordItem,
  LedgerEntry,
  ModelProfile,
  PlatformRuleItem,
  PointActionKey,
  PointPriceItem,
  ProjectFolder,
  ProjectItem,
  ReferenceVideoItem,
  RenderJobItem,
  SpuItem,
  UserProfile,
  UserRole,
  VoiceProfile,
  WinningGeneItem,
} from '../src/types/workbench';

const DATA_FILE = path.resolve(process.cwd(), '.workbench-data.json');
const KEY_FILE = path.resolve(process.cwd(), '.workbench-enc.key');

const IMG_AF1 = '/src/assets/images/product_af1_sneaker_1797188339645.jpg';
const IMG_JACKET = '/src/assets/images/product_commute_jacket_1797188337834.jpg';
const IMG_MODEL_F = '/src/assets/images/model_urban_fashion_1797188339651.jpg';
const IMG_MODEL_M = '/src/assets/images/model_street_athletic_1797188341557.jpg';
const IMG_DRAMA = '/src/assets/images/drama_hongguo_frame_1797188340867.jpg';

export const POINT_PRICING: PointPriceItem[] = [
  { key: 'SKU_AI_PARSE', label: 'AI 识别拆解 SPU / SKU', cost: 2, category: 'AI_ANALYSIS' },
  { key: 'ASSISTANT_CHAT', label: '电商数据助手 / 营销 Agent 对话', cost: 2, category: 'AI_ANALYSIS' },
  { key: 'PRO_DIRECTOR_CHAT', label: '专业模式编导对话 / 单镜修改', cost: 2, category: 'AI_ANALYSIS' },
  { key: 'SIMPLE_STORYBOARD', label: '简易模式大白话转千川分镜', cost: 3, category: 'AI_ANALYSIS' },
  { key: 'MODEL_LOOKBOOK_GEN', label: '自定义模特定妆 / 穿搭参考图', cost: 4, category: 'IMAGE_GEN' },
  { key: 'DRAMA_KEYFRAME_GEN', label: '短剧分镜关键帧定妆图生成', cost: 4, category: 'IMAGE_GEN' },
  { key: 'VIDEO_PARSE_REMAKE', label: '对标视频 / 抖音链接拆解复刻', cost: 5, category: 'AI_ANALYSIS' },
  { key: 'DRAMA_SCRIPT_GEN', label: '红果短剧大白话改编 / 热剧复刻剧本', cost: 5, category: 'AI_ANALYSIS' },
  { key: 'VIDEO_RENDER_SIMPLE', label: '简易模式千川成片渲染', cost: 20, category: 'VIDEO_RENDER' },
  { key: 'VIDEO_RENDER_PRO', label: '专业模式精细成片渲染', cost: 30, category: 'VIDEO_RENDER' },
  { key: 'VIDEO_RENDER_REMAKE', label: '复刻模式跨品类结构迁移出片', cost: 35, category: 'VIDEO_RENDER' },
  { key: 'VIDEO_RENDER_WHITEMODEL', label: '复刻模式白模局部主体替换出片', cost: 45, category: 'VIDEO_RENDER' },
  { key: 'VIDEO_RENDER_DRAMA', label: '红果风 AI 漫剧短剧分镜出片', cost: 60, category: 'VIDEO_RENDER' },
];

export function getPriceItem(key: PointActionKey): PointPriceItem {
  const found = POINT_PRICING.find((p) => p.key === key);
  if (!found) {
    return { key, label: 'AI 模型调用', cost: 2, category: 'AI_ANALYSIS' };
  }
  return found;
}

interface StoredByokSecret {
  provider: ByokPublicConfig['provider'];
  endpoint: string;
  modelName: string;
  keyMask: string;
  cipherHex: string;
  ivHex: string;
  tagHex: string;
  lastVerifiedAt: string | null;
}

interface StoredUser extends UserProfile {
  passwordHash: string;
  salt: string;
}

interface StoredClient extends Omit<ClientWorkspace, 'byokConfig'> {
  byokSecret: StoredByokSecret | null;
}

export interface WorkbenchDatabase {
  version: number;
  users: StoredUser[];
  clients: StoredClient[];
  invites: InviteCodeRecord[];
  folders: ProjectFolder[];
  projects: ProjectItem[];
  spus: SpuItem[];
  feishuConfigs: Record<string, FeishuSyncConfig>;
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
}

function getEncryptionKey(): Buffer {
  const envKey = process.env.WORKBENCH_ENC_KEY;
  if (envKey && envKey.length >= 32) {
    return crypto.createHash('sha256').update(envKey).digest();
  }
  if (fs.existsSync(KEY_FILE)) {
    const hex = fs.readFileSync(KEY_FILE, 'utf8').trim();
    if (hex.length === 64) return Buffer.from(hex, 'hex');
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(KEY_FILE, generated.toString('hex'), { mode: 0o600 });
  return generated;
}

export function encryptApiKey(plainKey: string): { cipherHex: string; ivHex: string; tagHex: string; mask: string } {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainKey, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const trimmed = plainKey.trim();
  const prefix = trimmed.slice(0, 4);
  const tail = trimmed.slice(-4);
  const mask = trimmed.length > 8 ? `${prefix}••••${tail}` : `••••${tail}`;
  return {
    cipherHex: encrypted.toString('hex'),
    ivHex: iv.toString('hex'),
    tagHex: tag.toString('hex'),
    mask,
  };
}

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash, salt: actualSalt };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function toPublicUser(u: StoredUser): UserProfile {
  const { passwordHash: _p, salt: _s, ...pub } = u;
  return pub;
}

export function toPublicClient(c: StoredClient): ClientWorkspace {
  const byokConfig: ByokPublicConfig = c.byokSecret
    ? {
        provider: c.byokSecret.provider,
        endpoint: c.byokSecret.endpoint,
        modelName: c.byokSecret.modelName,
        configured: true,
        keyMask: c.byokSecret.keyMask,
        lastVerifiedAt: c.byokSecret.lastVerifiedAt,
      }
    : {
        provider: 'SEEDANCE_VOLC',
        endpoint: 'https://ark.cn-beijing.volces.com/api/v3',
        modelName: 'doubao-seedance-1-5-pro',
        configured: false,
        keyMask: '',
        lastVerifiedAt: null,
      };
  const { byokSecret: _secret, ...rest } = c;
  return { ...rest, byokConfig };
}

function createSeedDatabase(): WorkbenchDatabase {
  const now = '2026-12-13T10:30:00Z';
  const adminPw = hashPassword('Demo@2026');
  const leadPw = hashPassword('Demo@2026');
  const makerPw = hashPassword('Demo@2026');
  const buyerPw = hashPassword('Demo@2026');
  const viewerPw = hashPassword('Demo@2026');

  const urByok = encryptApiKey('sk-volc-ur-brand-live-8849a2c1');

  return {
    version: 1,
    users: [
      {
        id: 'u-admin',
        name: '瑟提',
        phone: '13800138001',
        role: 'ADMIN',
        avatarText: '瑟提',
        clientIds: ['c-nike', 'c-ur'],
        status: 'ACTIVE',
        createdAt: '2026-11-01T09:00:00Z',
        passwordHash: adminPw.hash,
        salt: adminPw.salt,
      },
      {
        id: 'u-lead',
        name: '林川',
        phone: '13800138002',
        role: 'LEAD',
        avatarText: '林川',
        clientIds: ['c-nike', 'c-ur'],
        status: 'ACTIVE',
        createdAt: '2026-11-05T09:00:00Z',
        passwordHash: leadPw.hash,
        salt: leadPw.salt,
      },
      {
        id: 'u-maker',
        name: '陈一诺',
        phone: '13800138003',
        role: 'MAKER',
        avatarText: '一诺',
        clientIds: ['c-nike', 'c-ur'],
        status: 'ACTIVE',
        createdAt: '2026-11-12T09:00:00Z',
        passwordHash: makerPw.hash,
        salt: makerPw.salt,
      },
      {
        id: 'u-buyer',
        name: '周凯',
        phone: '13800138004',
        role: 'BUYER',
        avatarText: '周凯',
        clientIds: ['c-nike'],
        status: 'ACTIVE',
        createdAt: '2026-11-18T09:00:00Z',
        passwordHash: buyerPw.hash,
        salt: buyerPw.salt,
      },
      {
        id: 'u-viewer',
        name: '品牌方复核',
        phone: '13800138005',
        role: 'VIEWER',
        avatarText: '品牌',
        clientIds: ['c-nike'],
        status: 'ACTIVE',
        createdAt: '2026-12-01T09:00:00Z',
        passwordHash: viewerPw.hash,
        salt: viewerPw.salt,
      },
    ],
    clients: [
      {
        id: 'c-nike',
        name: 'Nike 鞋服组',
        industry: '运动鞋服 / 千川投流',
        billingMode: 'PLATFORM_POINTS',
        pointsBalance: 2480,
        freeConfirmLimit: 30,
        monthlyBudgetPoints: 10000,
        byokSecret: null,
        createdAt: '2026-10-15T08:00:00Z',
      },
      {
        id: 'c-ur',
        name: 'UR 都市女装组',
        industry: '时尚女装 / 自有算力',
        billingMode: 'BYOK_SOFTWARE',
        pointsBalance: 600,
        freeConfirmLimit: 50,
        monthlyBudgetPoints: 5000,
        byokSecret: {
          provider: 'SEEDANCE_VOLC',
          endpoint: 'https://ark.cn-beijing.volces.com/api/v3',
          modelName: 'doubao-seedance-1-5-pro',
          keyMask: urByok.mask,
          cipherHex: urByok.cipherHex,
          ivHex: urByok.ivHex,
          tagHex: urByok.tagHex,
          lastVerifiedAt: '2026-12-12T16:20:00Z',
        },
        createdAt: '2026-10-20T08:00:00Z',
      },
    ],
    invites: [
      {
        code: 'GY-DP-2026',
        role: 'MAKER',
        clientId: 'c-nike',
        createdBy: '瑟提',
        maxUses: 20,
        usedCount: 3,
        expiresAt: '2027-06-30T23:59:59Z',
        createdAt: '2026-12-01T10:00:00Z',
      },
      {
        code: 'GY-UR-LEAD',
        role: 'LEAD',
        clientId: 'c-ur',
        createdBy: '瑟提',
        maxUses: 5,
        usedCount: 1,
        expiresAt: '2027-06-30T23:59:59Z',
        createdAt: '2026-12-05T10:00:00Z',
      },
    ],
    folders: [
      { id: 'f-fw', clientId: 'c-nike', name: '秋冬服饰' },
      { id: 'f-1212', clientId: 'c-nike', name: '双12爆款' },
      { id: 'f-ur-winter', clientId: 'c-ur', name: '冬季大衣矩阵' },
    ],
    spus: [
      {
        id: 'spu-af1',
        clientId: 'c-nike',
        spuCode: 'NK-AF1-07',
        title: "Nike Air Force 1 '07 纯白经典板鞋",
        brand: 'Nike',
        category: '运动休闲鞋',
        source: 'FEISHU',
        coverUrl: IMG_AF1,
        coreSellingPoints: [
          '全粒面耐折皮革，日常通勤久穿不易塌陷',
          '内置 Air 气垫中底，隐形增高 3.5cm 拉长腿型',
          '纯白极简轮廓，卫裤/阔腿裤/工装裙一鞋三穿',
        ],
        targetAudience: '18-32岁都市通勤与街头穿搭男女',
        priceRange: '¥699 - ¥749',
        updatedAt: now,
        skus: [
          {
            id: 'sku-af1-w38',
            skuCode: 'CW2288-111-38',
            name: "AF1 '07 纯白 38码（女款爆品）",
            color: '经典纯白',
            size: '38',
            price: 699,
            stock: 420,
            sellingPoint: '显脚小、显腿细，春秋阔腿裤百搭王',
            imageUrl: IMG_AF1,
          },
          {
            id: 'sku-af1-w42',
            skuCode: 'CW2288-111-42',
            name: "AF1 '07 纯白 42码（男款主推）",
            color: '经典纯白',
            size: '42',
            price: 749,
            stock: 310,
            sellingPoint: '加厚鞋领护踝，街头机能/商务休闲无缝切换',
            imageUrl: IMG_AF1,
          },
          {
            id: 'sku-af1-cream39',
            skuCode: 'CW2288-119-39',
            name: "AF1 '07 奶油白生胶底 39码",
            color: '奶油白/生胶底',
            size: '39',
            price: 749,
            stock: 185,
            sellingPoint: '做旧复古微黄质感，秋冬美拉德穿搭神器',
            imageUrl: IMG_AF1,
          },
        ],
      },
      {
        id: 'spu-aj1',
        clientId: 'c-nike',
        spuCode: 'NK-AJ1-LOW',
        title: 'Nike Air Jordan 1 Low 复古低帮篮球板鞋',
        brand: 'Nike',
        category: '潮流板鞋',
        source: 'FEISHU',
        coverUrl: IMG_AF1,
        coreSellingPoints: [
          '低帮不压脚踝，秋冬配堆堆袜显层次',
          '后跟刺绣飞翼标识，镜头特写辨识度极强',
          '防滑人字纹大底，雨雪地面稳步防滑',
        ],
        targetAudience: '18-28岁潮牌爱好者与情侣穿搭客群',
        priceRange: '¥849 - ¥899',
        updatedAt: now,
        skus: [
          {
            id: 'sku-aj1-bw41',
            skuCode: '553558-132-41',
            name: 'AJ1 Low 黑白熊猫 41码',
            color: '黑白熊猫',
            size: '41',
            price: 849,
            stock: 260,
            sellingPoint: '高对比黑白拼接，前3秒特写极易抓眼球',
            imageUrl: IMG_AF1,
          },
          {
            id: 'sku-aj1-grey375',
            skuCode: '553558-040-375',
            name: 'AJ1 Low 烟灰低帮 37.5码',
            color: '水泥烟灰',
            size: '37.5',
            price: 899,
            stock: 140,
            sellingPoint: '低饱和高级灰，适配大衣与运动卫衣',
            imageUrl: IMG_AF1,
          },
        ],
      },
      {
        id: 'spu-ur-trench',
        clientId: 'c-ur',
        spuCode: 'UR-FW26-881',
        title: 'UR 2026 秋冬沙色短款立体剪裁风衣外套',
        brand: 'URBAN REVIVO',
        category: '都市女装外套',
        source: 'FEISHU',
        coverUrl: IMG_JACKET,
        coreSellingPoints: [
          '三防防风斜纹面料，小雨通勤一抖即干',
          '高腰微收短款版型，小个子穿出三七比例',
          '定制哑光牛角扣与可立领防风袢，高级老钱质感',
        ],
        targetAudience: '23-35岁一二线城市职场女性',
        priceRange: '¥459 - ¥499',
        updatedAt: now,
        skus: [
          {
            id: 'sku-ur-sand-s',
            skuCode: 'UR-881-SAND-S',
            name: '沙色短款风衣 S码（小个子主推）',
            color: '温润沙色',
            size: 'S',
            price: 459,
            stock: 520,
            sellingPoint: '155-163cm 上身立显腰线不压身高',
            imageUrl: IMG_JACKET,
          },
          {
            id: 'sku-ur-sand-m',
            skuCode: 'UR-881-SAND-M',
            name: '沙色短款风衣 M码（标准通勤款）',
            color: '温润沙色',
            size: 'M',
            price: 459,
            stock: 390,
            sellingPoint: '内搭羊绒衫无紧绷感，落肩不显壮',
            imageUrl: IMG_JACKET,
          },
        ],
      },
    ],
    feishuConfigs: {
      'c-nike': {
        clientId: 'c-nike',
        tableUrl: 'https://guangyingyun.feishu.cn/base/bascnNikeSku2026?table=tblSpuMain',
        appToken: 'bascnNikeSku2026',
        tableId: 'tblSpuMain',
        autoSync: true,
        lastSyncAt: '2026-12-13T08:15:00Z',
        lastSyncCount: 5,
      },
      'c-ur': {
        clientId: 'c-ur',
        tableUrl: 'https://guangyingyun.feishu.cn/base/bascnUrWinter2026?table=tblGarment',
        appToken: 'bascnUrWinter2026',
        tableId: 'tblGarment',
        autoSync: true,
        lastSyncAt: '2026-12-13T07:50:00Z',
        lastSyncCount: 2,
      },
    },
    brandKnowledge: [
      {
        id: 'bk-1',
        clientId: 'c-nike',
        title: 'Nike 鞋服千川投放视觉基调',
        category: 'VISUAL_SPEC',
        content: '画面以自然光街拍与干净棚拍为主，首 3 秒必须给到鞋面折痕/上脚落地特写，拒绝过度滤镜失真，保留 Swoosh 清晰轮廓。',
        updatedAt: '2026-12-10T10:00:00Z',
      },
      {
        id: 'bk-2',
        clientId: 'c-nike',
        title: '双12 促销心智话术框架',
        category: 'SELLING_FRAMEWORK',
        content: '采用「穿搭痛点反问 → 一鞋三穿实拍对比 → 脚感/增高特写证明 → 限时福利引导」四段式结构，整体控制在 22 秒内。',
        updatedAt: '2026-12-11T14:20:00Z',
      },
      {
        id: 'bk-3',
        clientId: 'c-ur',
        title: 'UR 都市通勤品牌调性准则',
        category: 'BRAND_TONE',
        content: '突出「松弛老钱感」与「小个子显高剪裁」，口播语速克制自信，避免大喊大叫叫卖风。',
        updatedAt: '2026-12-10T11:00:00Z',
      },
    ],
    forbiddenWords: [
      { id: 'fw-1', clientId: 'c-nike', word: '全网最低', severity: 'BLOCK', replacement: '年底直降好价', category: '广告法绝对化' },
      { id: 'fw-2', clientId: 'c-nike', word: '第一', severity: 'BLOCK', replacement: '人气口碑款', category: '广告法绝对化' },
      { id: 'fw-3', clientId: 'c-nike', word: '绝对不臭脚', severity: 'BLOCK', replacement: '透气内里久穿清爽', category: '夸大功效' },
      { id: 'fw-4', clientId: 'c-nike', word: '顶级', severity: 'WARN', replacement: '高阶质感', category: '审核敏感词' },
      { id: 'fw-5', clientId: 'c-ur', word: '全网最低', severity: 'BLOCK', replacement: '品牌会员专属礼遇', category: '广告法绝对化' },
      { id: 'fw-6', clientId: 'c-ur', word: '秒杀大牌', severity: 'BLOCK', replacement: '高定感剪裁体验', category: '拉踩违规' },
    ],
    platformRules: [
      {
        id: 'pr-1',
        platform: '千川信息流',
        title: '鞋服类目高完播黄金前 3 秒标准',
        hookSpec: '前 2.5 秒必须出现人物动态上脚或高反差对比画面，字幕字号占屏宽 65% 左右，避免静态白底图开场。',
        pacingSpec: '每 2.5–3.5 秒切换一次景别（全景穿搭 ↔ 局部鞋底/面料特写），总时长建议 18–26 秒。',
        complianceSpec: '禁止使用「绝对/第一/全网最低」及未授权明星肖像；促销口径需与落地页挂车一致。',
      },
      {
        id: 'pr-2',
        platform: '抖音自然流',
        title: '红果风剧情短剧软广转化规则',
        hookSpec: '前 3 秒强情绪冲突台词直接抓留存，第 8–12 秒通过人物换装/亮鞋自然完成产品露出，不生硬打断剧情。',
        pacingSpec: '双人正反打紧凑切镜，配强节奏鼓点转场，片尾 4 秒留钩子引导评论区或小黄车。',
        complianceSpec: '软广植入需真实反映商品外观，不可虚构不存在的功能参数。',
      },
    ],
    hotMemes: [
      {
        id: 'meme-1',
        title: '「这鞋/衣服是懂显高的」反差测尺梗',
        category: '穿搭反差',
        heatScore: 98,
        hookTemplate: '别再问 160 能不能穿了，上脚直接拉长比例，朋友以为我偷偷垫了内增高！',
        exampleLine: '同样是阔腿裤，换上这双 AF1 纯白，脚踝线条一下利落了。',
        applicableCategories: ['运动休闲鞋', '潮流板鞋', '都市女装外套'],
        updatedAt: '2026-12-13',
      },
      {
        id: 'meme-2',
        title: '「班味一键消除」周一到周五通勤变装',
        category: '职场共鸣',
        heatScore: 95,
        hookTemplate: '早八来不及想穿搭？抓起这件外套套上就出门，同事还以为我精挑细选半小时。',
        exampleLine: '周一见客户、周五下班约饭，一套全接住，彻底告别沉闷班味。',
        applicableCategories: ['都市女装外套', '运动休闲鞋'],
        updatedAt: '2026-12-13',
      },
      {
        id: 'meme-3',
        title: '「真香打脸」红果短剧式闺蜜/前任反转',
        category: '短剧剧情',
        heatScore: 97,
        hookTemplate: '“穿成这样也敢来同学聚会？”下一秒换装登场，全场瞬间安静。',
        exampleLine: '靠的不是堆砌大牌，而是这双一眼干净的经典白鞋和利落剪裁。',
        applicableCategories: ['全品类', '运动休闲鞋', '都市女装外套'],
        updatedAt: '2026-12-13',
      },
      {
        id: 'meme-4',
        title: '「踩屎感/耐折实测」暴力掰弯开箱梗',
        category: '实测种草',
        heatScore: 92,
        hookTemplate: '敢在镜头前直接对折 90 度还不留死折痕的板鞋，今天带你实测！',
        exampleLine: '全粒面鞋面回弹快，走路一天脚底也不发酸。',
        applicableCategories: ['运动休闲鞋', '潮流板鞋'],
        updatedAt: '2026-12-12',
      },
    ],
    hotMusic: [
      {
        id: 'bgm-1',
        title: 'Urban Catwalk 124BPM 利落卡点',
        bpm: 124,
        mood: '都市利落 / 强节奏换装',
        durationSec: 24,
        sceneTag: '一鞋三穿 / 街拍变装',
        heatScore: 96,
        beatPoints: '00:02.4 重鼓点切镜 · 00:07.8 变装卡点 · 00:15.2 特写推进',
        previewFreqs: [261.6, 329.6, 392.0, 523.3],
      },
      {
        id: 'bgm-2',
        title: '红果爽剧反转弦乐 + 重低音冲击',
        bpm: 132,
        mood: '强悬念 / 爽感打脸反转',
        durationSec: 30,
        sceneTag: 'AI 漫剧 / 红果短剧软广',
        heatScore: 98,
        beatPoints: '00:01.8 冲突停顿 · 00:08.5 反转升调 · 00:16.0 惊艳亮相',
        previewFreqs: [220.0, 261.6, 311.1, 440.0],
      },
      {
        id: 'bgm-3',
        title: 'Morning Espresso 轻快 Lo-Fi 通勤律动',
        bpm: 108,
        mood: '松弛高级 / 日常口播种草',
        durationSec: 22,
        sceneTag: '老钱风女装 / 极简开箱',
        heatScore: 91,
        beatPoints: '00:03.0 轻响指入画 · 00:10.5 柔光特写 · 00:18.0 结尾收口',
        previewFreqs: [293.7, 349.2, 440.0, 523.3],
      },
    ],
    models: [
      {
        id: 'm-1',
        clientId: 'c-nike',
        name: '林晚晴 · 都市高挑街拍模特',
        gender: '女',
        ageRange: '24-27岁',
        faceStyle: '清冷高级骨相 · 自然裸妆',
        vibe: '都市松弛感 / 运动轻奢',
        outfitTop: '燕麦色羊绒针织内搭 + 沙色短款风衣',
        outfitBottom: '垂感黑色高腰阔腿西裤',
        outfitShoes: "Nike Air Force 1 '07 纯白",
        outfitAccessory: '极简银色耳圈 + 黑色腋下包',
        authStatus: 'AUTHORIZED',
        authExpiry: '2027-12-31',
        avatarUrl: IMG_MODEL_F,
        lookbookPromptSummary: '自然城市街景柔光，170cm 比例，三七分动态迈步姿势，突出脚部纯白板鞋轮廓',
      },
      {
        id: 'm-2',
        clientId: 'c-nike',
        name: '陆远 · 街头潮酷运动男模',
        gender: '男',
        ageRange: '23-26岁',
        faceStyle: '立体阳光轮廓 · 利落短发',
        vibe: '美式复古街头 / 运动机能',
        outfitTop: '深灰重磅水洗连帽卫衣',
        outfitBottom: '炭黑色工装束脚长裤',
        outfitShoes: "Nike Air Force 1 '07 纯白 42码",
        outfitAccessory: '钛钢细项链 + 黑色棒球帽',
        authStatus: 'AUTHORIZED',
        authExpiry: '2027-10-31',
        avatarUrl: IMG_MODEL_M,
        lookbookPromptSummary: '灰调建筑阴影自然侧光，低角度仰拍突出鞋面立体感与街头动态张力',
      },
      {
        id: 'm-3',
        clientId: 'c-ur',
        name: '苏芮 · 职场通勤小个子示范',
        gender: '女',
        ageRange: '25-29岁',
        faceStyle: '温柔知性甜酷 · 淡雅职场妆',
        vibe: '干练职场 / 轻熟老钱风',
        outfitTop: 'UR 2026 沙色短款风衣外套',
        outfitBottom: '米白色直筒九分烟管裤',
        outfitShoes: '焦糖色方头短靴',
        outfitAccessory: '金色细表带腕表 + 托特包',
        authStatus: 'AUTHORIZED',
        authExpiry: '2027-12-31',
        avatarUrl: IMG_MODEL_F,
        lookbookPromptSummary: 'CBD 玻璃幕墙午后暖光，160cm 显高黄金比例示范，突出风衣腰线与三防垂坠感',
      },
    ],
    voices: [
      {
        id: 'v-1',
        clientId: 'c-nike',
        name: '活力穿搭闺蜜 · 晓萌',
        gender: '女',
        tone: '明快亲切 / 高种草感染力',
        speedLabel: '1.15x 信息流快节奏',
        scene: '千川种草 / 一鞋三穿口播',
        phaseNote: '当前支持脚本音色绑定与节奏试听，二期接入实时配音合成',
        sampleScript: '姐妹们，这双纯白 AF1 真的把腿型拉得太绝了，三条裤子换着穿都不出错！',
        pitchHz: 392,
      },
      {
        id: 'v-2',
        clientId: 'c-nike',
        name: '球鞋硬核测评 · 阿杰',
        gender: '男',
        tone: '沉稳干脆 / 实测可信度高',
        speedLabel: '1.05x 实测讲解',
        scene: '开箱实测 / 专业编导讲解',
        phaseNote: '当前支持脚本音色绑定与节奏试听，二期接入实时配音合成',
        sampleScript: '上脚第一感受就是中底回弹扎实，全粒面皮革耐折好打理。',
        pitchHz: 220,
      },
      {
        id: 'v-3',
        clientId: 'c-nike',
        name: '红果爽剧女主 · 沈知意',
        gender: '女',
        tone: '清冷带感 / 强戏剧张力',
        speedLabel: '1.10x 情绪反转对白',
        scene: '红果短剧 / 反转软广植入',
        phaseNote: '当前支持脚本音色绑定与节奏试听，二期接入实时配音合成',
        sampleScript: '你以为我还是三年前任人拿捏的样子？今天换上这一身，该看清现实的人是你。',
        pitchHz: 349,
      },
      {
        id: 'v-4',
        clientId: 'c-ur',
        name: '都市松弛美学 · 乔安',
        gender: '女',
        tone: '低沉知性 / 高级克制',
        speedLabel: '1.00x 质感叙事',
        scene: 'UR 女装大衣 / 通勤穿搭',
        phaseNote: '当前支持脚本音色绑定与节奏试听，二期接入实时配音合成',
        sampleScript: '好的剪裁不需要喧哗，微收腰线和三防斜纹，把早八通勤穿出从容。',
        pitchHz: 311,
      },
    ],
    references: [
      {
        id: 'ref-1',
        clientId: 'c-nike',
        title: '一鞋三穿通勤卡点变装（单条跑量 180W）',
        category: '运动鞋服',
        sourcePlatform: '千川榜单',
        sourceUrl: 'https://www.douyin.com/video/7448912031288101',
        durationSec: 21,
        hookType: '3秒痛点对比 + 强鼓点变装',
        coverUrl: IMG_MODEL_F,
        gmvTag: '单条 GMV ¥68.4万',
        ctrRate: '4.82%',
        beats: [
          { timeRange: '00:00 - 00:03', label: '强痛点定格', detail: '低角度特写换鞋瞬间，抛出「一双鞋搞定一周穿搭」反问' },
          { timeRange: '00:03 - 00:10', label: '三套造型快切', detail: '随 124BPM 鼓点连续切换卫裤/西裤/半裙 3 套日常穿搭' },
          { timeRange: '00:10 - 00:17', label: '细节耐折与增高证明', detail: '近景展示皮革折痕回弹与 3.5cm 隐形增高侧面线条' },
          { timeRange: '00:17 - 00:21', label: '福利转化收口', detail: '人物微笑走出画面，字幕强调尺码全与双12礼遇' },
        ],
        whiteModelMaskHint: '脚部鞋履 3D 锚点清晰，无大面积遮挡，适合白模局部主体替换',
      },
      {
        id: 'ref-2',
        clientId: 'c-nike',
        title: '跨品类爆款：美妆精华「实验室暴力实测」结构',
        category: '美妆个护（可跨品类迁移）',
        sourcePlatform: '抖音',
        sourceUrl: 'https://www.douyin.com/video/7449201189441205',
        durationSec: 24,
        hookType: '反常识实测开局 + 对比分屏',
        coverUrl: IMG_AF1,
        gmvTag: '单条 GMV ¥112万',
        ctrRate: '5.14%',
        beats: [
          { timeRange: '00:00 - 00:03', label: '反常识动作钩子', detail: '开场直接进行极限弯折/泼水实测，制造悬念停顿' },
          { timeRange: '00:03 - 00:11', label: '左右分屏对比', detail: '普通款 vs 本品实测结果同框对比，视觉说服力拉满' },
          { timeRange: '00:11 - 00:19', label: '真实上身/使用反馈', detail: '自然光近景展示 8 小时后的真实状态' },
          { timeRange: '00:19 - 00:24', label: '评论区引导转化', detail: '给出具体尺码/人群选购建议，降低下单犹豫' },
        ],
        whiteModelMaskHint: '桌面手持展示区稳定，可替换为鞋履或包袋主体进行实测复刻',
      },
      {
        id: 'ref-3',
        clientId: 'c-ur',
        title: '红果爆款短剧：职场打脸逆袭 30 秒高光切片',
        category: '都市短剧软广',
        sourcePlatform: '抖音',
        sourceUrl: 'https://www.douyin.com/video/7450112299018812',
        durationSec: 28,
        hookType: '强冲突开局 + 换装惊艳反转',
        coverUrl: IMG_DRAMA,
        gmvTag: '单条消耗 ¥42万 / ROI 3.6',
        ctrRate: '5.68%',
        beats: [
          { timeRange: '00:00 - 00:04', label: '强冲突讽刺开局', detail: '总监在会议室质疑女主气质，镜头推进捕捉微表情' },
          { timeRange: '00:04 - 00:12', label: '反转铺垫与换装', detail: '电梯门打开，女主身着沙色风衣利落登场，节奏重音落下' },
          { timeRange: '00:12 - 00:22', label: '产品丝滑特写植入', detail: '自然带出立领防风细节与显高剪裁，对方哑口无言' },
          { timeRange: '00:22 - 00:28', label: '爽感收尾挂车', detail: '金句台词收口，画面右下角自然引导同款获取' },
        ],
        whiteModelMaskHint: '上半身外套区域轮廓独立，支持服装品类白模局部替换',
      },
    ],
    projects: [
      {
        id: 'p-af1-remake',
        clientId: 'c-nike',
        folderId: 'f-1212',
        title: 'Nike Air Force 1 · 一鞋三穿复刻',
        mode: 'remake',
        pinned: true,
        skuId: 'sku-af1-w38',
        spuTitle: "Nike Air Force 1 '07 纯白经典板鞋",
        skuLabel: "AF1 '07 纯白 38码（女款爆品）",
        status: 'SCRIPT_READY',
        updatedAt: '12月10日',
        plainBrief: '复用千川一鞋三穿爆款结构，保留原模特走路节奏，替换成我方纯白 AF1 38码女款',
        selectedModelId: 'm-1',
        selectedVoiceId: 'v-1',
        selectedMemeId: 'meme-1',
        selectedMusicId: 'bgm-1',
        remakeSubMode: 'WHITE_MODEL',
        referenceVideoId: 'ref-1',
        remakeMasks: [
          {
            id: 'mask-1',
            label: '足部鞋履主体区（白模锁定）',
            xPct: 32,
            yPct: 68,
            wPct: 36,
            hPct: 24,
            replaceTarget: "Nike Air Force 1 '07 纯白 38码",
            lightingMatch: '自动匹配街拍午后侧光与地面投影',
          },
        ],
        shots: [
          {
            id: 's-1',
            index: 1,
            durationSec: 3,
            shotType: '低角度足部特写',
            visualDesc: '原视频步伐节奏不变，脚部区域精准替换为纯白 AF1 迈步落地，鞋头干净利落',
            narration: '还在纠结冬天买哪双百搭鞋？看这双上脚就知道为什么常年断码。',
            onScreenText: '一鞋三穿 · 显腿细神器',
            cameraMove: '低机位跟随推进',
            aiPromptFolded: 'Low-angle tracking shot, pure white leather low-top sneaker stepping onto urban pavement, crisp sunlight shadow matching reference motion mask.',
          },
          {
            id: 's-2',
            index: 2,
            durationSec: 6,
            shotType: '全身卡点变装',
            visualDesc: '随 124BPM 重鼓点依次切过黑阔腿裤、灰卫裤、格纹裙三套穿搭，鞋型始终吸睛',
            narration: '阔腿裤藏肉显高，卫裤慵懒随性，连通勤大衣都能稳稳接住。',
            onScreenText: '3套日常穿搭 无缝切换',
            cameraMove: '节奏硬切 + 轻微推镜',
            aiPromptFolded: 'Three rhythmic outfit match-cuts keeping identical foot trajectory and pure white sneaker silhouette, natural daylight street fashion photography.',
          },
          {
            id: 's-3',
            index: 3,
            durationSec: 6,
            shotType: '侧面增高与皮革特写',
            visualDesc: '模特轻踮脚尖展示全粒面皮革质感与 3.5cm 中底线条',
            narration: '内置气垫走一天都不累脚，悄悄拉长小腿比例。',
            onScreenText: '隐形增高 3.5cm · 耐折不塌',
            cameraMove: '缓慢环绕微距',
            aiPromptFolded: 'Close-up macro orbiting pure white leather sneaker sole and stitched swoosh detail, soft studio rim light.',
          },
          {
            id: 's-4',
            index: 4,
            durationSec: 5,
            shotType: '中景回眸收口',
            visualDesc: '模特微笑回眸走向镜头外，画面干净留白供字幕与小黄车展示',
            narration: '双12现货尺码齐全，直接点下方小黄车锁定你的黄金码。',
            onScreenText: '现货直发 · 下方小黄车',
            cameraMove: '缓拉定格',
            aiPromptFolded: 'Medium full shot of confident fashion model turning back with relaxed smile on sunny city boulevard, clean negative space.',
          },
        ],
      },
      {
        id: 'p-aj1-simple',
        clientId: 'c-nike',
        folderId: 'f-fw',
        title: 'Nike Air Jordan 1 Low · 简易',
        mode: 'simple',
        pinned: false,
        skuId: 'sku-aj1-bw41',
        spuTitle: 'Nike Air Jordan 1 Low 复古低帮篮球板鞋',
        skuLabel: 'AJ1 Low 黑白熊猫 41码',
        status: 'COMPLETED',
        updatedAt: '12月13日',
        plainBrief: '给男生推荐黑白熊猫 AJ1 低帮，强调冬天配工装裤帅气、不压脚踝、防滑耐穿',
        selectedModelId: 'm-2',
        selectedVoiceId: 'v-2',
        selectedMemeId: 'meme-4',
        selectedMusicId: 'bgm-1',
        shots: [
          {
            id: 'aj-1',
            index: 1,
            durationSec: 4,
            shotType: '俯拍开箱上脚',
            visualDesc: '男生单手拎起黑白熊猫 AJ1 低帮，直接落地踩稳，高对比配色抓眼球',
            narration: '男生秋冬鞋柜可以不多，但这双黑白低帮闭眼穿都不会过时。',
            onScreenText: '黑白熊猫 · 低帮不压身高',
            cameraMove: '急推俯拍',
            aiPromptFolded: 'Overhead rapid push-in shot of black and white low-top basketball sneaker dropping onto concrete floor, crisp street lighting.',
          },
          {
            id: 'aj-2',
            index: 2,
            durationSec: 6,
            shotType: '街头动态全身',
            visualDesc: '炭黑工装裤搭配 AJ1 Low 迈步过街，露出后跟精致刺绣飞翼',
            narration: '低帮剪裁利落不卡裤脚，工装裤牛仔裤随便搭都有街头质感。',
            onScreenText: '工装裤天菜 · 辨识度拉满',
            cameraMove: '侧跟平滑推轨',
            aiPromptFolded: 'Side tracking street shot of male model in charcoal cargo pants walking in black-white low sneakers, crisp heel embroidery detail.',
          },
          {
            id: 'aj-3',
            index: 3,
            durationSec: 5,
            shotType: '防滑鞋底微距',
            visualDesc: '湿润石板路稳步急停，特写人字纹防滑大底抓地力',
            narration: '人字纹大底雨天也不打滑，日常通勤打球压马路一双搞定。',
            onScreenText: '防滑耐磨 · 一鞋多穿',
            cameraMove: '低角度微距定格',
            aiPromptFolded: 'Macro close-up of herringbone rubber outsole gripping damp city pavement, cinematic shallow depth of field.',
          },
        ],
      },
      {
        id: 'p-af1-pro',
        clientId: 'c-nike',
        folderId: 'f-1212',
        title: "Nike Air Force 1 '07 · 专业编导",
        mode: 'pro',
        pinned: false,
        skuId: 'sku-af1-w38',
        spuTitle: "Nike Air Force 1 '07 纯白经典板鞋",
        skuLabel: "AF1 '07 纯白 38码（女款爆品）",
        status: 'SCRIPT_READY',
        updatedAt: '12月13日',
        plainBrief: '针对双12高客单转化，先给3个创意方向，选中通勤反差方向细化分镜',
        selectedModelId: 'm-1',
        selectedVoiceId: 'v-1',
        creativeDirections: [
          {
            id: 'cd-1',
            title: '方向 A：早八通勤班味消除对比',
            angle: '职场穿搭共鸣 + 一鞋三穿',
            hookLine: '早八只有 5 分钟出门？套上这双纯白 AF1，随便搭都像精心打扮过。',
            estimatedCtr: '预估点击率 4.6%',
            selected: true,
          },
          {
            id: 'cd-2',
            title: '方向 B：3.5cm 隐形增高测尺实证',
            angle: '小个子刚需痛点 + 强视觉对比',
            hookLine: '同样 160 身高，换双鞋视觉腿长直接差出一截！',
            estimatedCtr: '预估点击率 5.1%',
          },
          {
            id: 'cd-3',
            title: '方向 C：全粒面皮革耐折开箱实测',
            angle: '硬核品质打消高客单顾虑',
            hookLine: '穿了一整个秋冬还不塌陷发黄的纯白板鞋，秘密全在鞋面皮革里。',
            estimatedCtr: '预估点击率 4.2%',
          },
        ],
        chatMessages: [
          {
            id: 'cm-1',
            role: 'user',
            content: '帮我给 AF1 纯白 38码出双12千川投流方向，重点打一二线通勤女生，想结合近期高跑量基因。',
            refs: ["@AF1 '07 纯白 38码", '@班味一键消除'],
            createdAt: '10:12',
          },
          {
            id: 'cm-2',
            role: 'assistant',
            content: '已结合品牌规范与历史 4.8% CTR 跑量基因，在右侧为你生成 3 个差异化创意方向，并默认按「方向 A：早八通勤班味消除」铺好 4 镜结构化脚本。点击任意镜头，或直接告诉我「把第 2 镜改成办公室对比」即可实时精修。',
            createdAt: '10:12',
          },
        ],
        shots: [
          {
            id: 'ps-1',
            index: 1,
            durationSec: 3,
            shotType: '玄关俯拍特写',
            visualDesc: '早上 8 点玄关暖光，女生快速踩进纯白 AF1，干净鞋面与深色西裤形成鲜明利落对比',
            narration: '早八来不及挑穿搭？抓起这双纯白 AF1 踩上就出门。',
            onScreenText: '早八通勤 · 3秒出门神鞋',
            cameraMove: '快节奏下摇推镜',
            aiPromptFolded: 'Warm morning entryway light, woman slipping into crisp pure white leather sneaker with dark tailored trousers, sharp motion cut.',
          },
          {
            id: 'ps-2',
            index: 2,
            durationSec: 6,
            shotType: 'CBD 街拍全身',
            visualDesc: '模特手拿冰美式大步走过写字楼广场，风衣下摆摆动，纯白厚底拉长腿部线条',
            narration: '自带 3.5 厘米隐形增高，配西裤干练、配阔腿裤松弛，一下消除沉闷班味。',
            onScreenText: '隐形增高 3.5cm · 松弛感拉满',
            cameraMove: '正面后拉跟拍',
            aiPromptFolded: 'Pull-back tracking shot of stylish urban woman walking past glass office plaza holding iced coffee, trench coat flowing, crisp white sneakers.',
          },
          {
            id: 'ps-3',
            index: 3,
            durationSec: 5,
            shotType: '面料细节微距',
            visualDesc: '特写鞋头细密透气孔与柔韧皮革折弯瞬间，展示耐穿易打理特性',
            narration: '全粒面耐折皮面湿巾一擦就亮，下班约饭逛街走一万步也不累脚。',
            onScreenText: '一擦即净 · 气垫护脚底',
            cameraMove: '微距横移',
            aiPromptFolded: 'Macro pan across perforated white leather toe box flexing smoothly with instant recovery, clean natural highlight.',
          },
          {
            id: 'ps-4',
            index: 4,
            durationSec: 5,
            shotType: '咖啡厅落座转化',
            visualDesc: '女主在落地窗咖啡厅优雅交叠双腿，纯白板鞋自然处于视觉焦点',
            narration: '双12女款黄金码库存紧张，点左下角小黄车先抢再说。',
            onScreenText: '女款 36-39 黄金码现货',
            cameraMove: '缓慢推近鞋面',
            aiPromptFolded: 'Sunlit cafe window medium shot, legs casually crossed showcasing pure white low-top sneakers in crisp focus.',
          },
        ],
      },
      {
        id: 'p-hongguo-drama',
        clientId: 'c-nike',
        folderId: 'f-1212',
        title: '红果短剧风 · 聚会逆袭软广',
        mode: 'drama',
        pinned: false,
        skuId: 'sku-af1-w38',
        spuTitle: "Nike Air Force 1 '07 纯白经典板鞋",
        skuLabel: "AF1 '07 纯白 38码（女款爆品）",
        status: 'SCRIPT_READY',
        updatedAt: '12月13日',
        plainBrief: '前男友和现女友在咖啡厅嘲讽女主穿搭寒酸，女主换上风衣和纯白 AF1 惊艳反转，自然种草板鞋',
        selectedModelId: 'm-1',
        selectedVoiceId: 'v-3',
        selectedMemeId: 'meme-3',
        selectedMusicId: 'bgm-2',
        dramaSubMode: 'PLAIN_TO_HONGGUO',
        dramaTitle: '《三年前你嫌我土，今天高攀不起》',
        dramaSceneStyle: '红果都市轻奢实拍风 · 暖金映画质感',
        dramaPlacementNote: '第 2 镜电梯门开启落地特写 + 第 3 镜步步生风自然露出纯白 AF1，不生硬口播',
        dramaCharacters: [
          { name: '沈知意（女主）', role: '逆袭职场总监', modelId: 'm-1', trait: '清冷飒爽、气场全开' },
          { name: '陆泽（前任）', role: '势利眼配角', modelId: 'm-2', trait: '先倨后恭、表情反转强烈' },
        ],
        shots: [
          {
            id: 'ds-1',
            index: 1,
            durationSec: 4,
            shotType: '近景情绪冲突',
            visualDesc: '高级餐厅门口，前任轻蔑上下打量，气氛拉紧，强冲突台词 2 秒抓留存',
            narration: '“穿得这么素也敢来行业酒会？别拉低我圈子的档次。”',
            onScreenText: '三年前被嘲土气，今天直接封神',
            cameraMove: '急速推近反打',
            aiPromptFolded: 'Cinematic vertical short drama shot, tense confrontation at luxury hotel lounge entrance, warm tungsten backlight, dramatic expression.',
            keyframeUrl: IMG_DRAMA,
            keyframeLocked: true,
            keyframeComposition: '9:16 竖屏特写，暖金背光突出戏剧压迫感，人物位于画面左三分线',
          },
          {
            id: 'ds-2',
            index: 2,
            durationSec: 5,
            shotType: '低角度足部入画反转',
            visualDesc: '旋转门光影切过，女主踩着一尘不染的纯白 AF1 稳步跨入红毯，重鼓点落下',
            narration: '下一秒，全场目光全被她脚下这抹极简纯白和利落比例锁死。',
            onScreenText: '极简即高级 · 一眼惊艳',
            cameraMove: '低机位慢动作升格上摇',
            aiPromptFolded: 'Slow-motion low-angle tilt up from pristine pure white leather sneaker stepping across marble foyer into flowing beige trench coat.',
            keyframeUrl: IMG_MODEL_F,
            keyframeLocked: true,
            keyframeComposition: '低角度仰拍，焦平面锁定纯白鞋面，背景虚化金色灯海',
          },
          {
            id: 'ds-3',
            index: 3,
            durationSec: 6,
            shotType: '双人正反打打脸高潮',
            visualDesc: '主办方主动迎上称呼「沈总」，前任瞬间僵住；镜头顺滑扫过女主松弛高挑的整体穿搭',
            narration: '真正的高级从来不是堆满 Logo，一双耐看显腿长的经典纯白板鞋就够赢。',
            onScreenText: '松弛老钱感 · 显高不费力',
            cameraMove: '中景滑轨环绕',
            aiPromptFolded: 'Dynamic vertical drama medium orbit, confident female executive greeted respectfully while ex-boyfriend looks stunned, warm cinematic grading.',
            keyframeUrl: IMG_DRAMA,
            keyframeLocked: false,
            keyframeComposition: '双人前景虚化构图，突出女主自信神态与整体轻奢穿搭',
          },
          {
            id: 'ds-4',
            index: 4,
            durationSec: 5,
            shotType: '女主特写 + 软广转化',
            visualDesc: '女主回眸一笑留白，画面轻盈浮现同款纯白 AF1 尺码卡片引导',
            narration: '同款女主逆袭战靴就在左下角，这个冬天把松弛感穿在脚上。',
            onScreenText: '女主同款纯白 AF1 · 点击解锁',
            cameraMove: '缓慢推近微笑定格',
            aiPromptFolded: 'Glamorous closing portrait of female lead smiling confidently in golden ambient light, clean lower third space for e-commerce card.',
            keyframeComposition: '9:16 竖屏肖像构图，下三分之一留白适配抖音挂车卡片',
          },
        ],
      },
      {
        id: 'p-ur-simple',
        clientId: 'c-ur',
        folderId: 'f-ur-winter',
        title: 'UR 沙色短款风衣 · 小个子通勤',
        mode: 'simple',
        pinned: true,
        skuId: 'sku-ur-sand-s',
        spuTitle: 'UR 2026 秋冬沙色短款立体剪裁风衣外套',
        skuLabel: '沙色短款风衣 S码（小个子主推）',
        status: 'SCRIPT_READY',
        updatedAt: '12月13日',
        plainBrief: '拍 160 小个子穿这件沙色短风衣显高不压身高，重点拍三防泼水和早八出门质感',
        selectedModelId: 'm-3',
        selectedVoiceId: 'v-4',
        selectedMemeId: 'meme-2',
        selectedMusicId: 'bgm-3',
        shots: [
          {
            id: 'ur-s1',
            index: 1,
            durationSec: 4,
            shotType: '全身比例对比',
            visualDesc: '160cm 女模穿上沙色短款风衣转身，高腰线立显大长腿',
            narration: '小个子穿风衣总像偷穿大人衣服？选对这个短款高腰剪裁就彻底翻身。',
            onScreenText: '158cm 穿出 168 既视感',
            cameraMove: '缓慢由下至上摇镜',
            aiPromptFolded: 'Full body vertical fashion shot of petite woman in tailored sand cropped trench coat turning smoothly on bright city street.',
          },
          {
            id: 'ur-s2',
            index: 2,
            durationSec: 6,
            shotType: '面料防泼水实测',
            visualDesc: '水珠滴落在沙色斜纹风衣表面瞬间滚落不留水渍',
            narration: '三防防风斜纹面料，早晚小雨通勤一抖即干，完全不挑内搭。',
            onScreenText: '三防抗皱 · 小雨一抖即干',
            cameraMove: '微距特写',
            aiPromptFolded: 'Macro close-up of water droplets rolling cleanly off matte sand twill trench fabric, soft daylight.',
          },
        ],
      },
    ],
    renderJobs: [
      {
        id: 'job-9001',
        clientId: 'c-nike',
        projectId: 'p-aj1-simple',
        projectTitle: 'Nike Air Jordan 1 Low · 简易',
        mode: 'simple',
        skuId: 'sku-aj1-bw41',
        skuName: 'AJ1 Low 黑白熊猫 41码',
        status: 'SUCCEEDED',
        progress: 100,
        pointsCharged: 20,
        refunded: false,
        billingMode: 'PLATFORM_POINTS',
        coverUrl: IMG_MODEL_M,
        durationSec: 15,
        resolution: '1080×1920 (9:16)',
        reviewStatus: 'APPROVED',
        reviewNote: '前 3 秒开箱抓眼，可进剪映配音精剪后直接上千川计划',
        srtContent: `1\n00:00:00,000 --> 00:00:04,000\n男生秋冬鞋柜可以不多，但这双黑白低帮闭眼穿都不会过时。\n\n2\n00:00:04,000 --> 00:00:10,000\n低帮剪裁利落不卡裤脚，工装裤牛仔裤随便搭都有街头质感。\n\n3\n00:00:10,000 --> 00:00:15,000\n人字纹大底雨天也不打滑，日常通勤打球压马路一双搞定。\n`,
        shotsSummary: ['00:00-00:04 俯拍开箱上脚', '00:04-00:10 街头动态全身', '00:10-00:15 防滑鞋底微距'],
        createdAt: '2026-12-13T09:15:00Z',
      },
      {
        id: 'job-9002',
        clientId: 'c-nike',
        projectId: 'p-af1-remake',
        projectTitle: 'Nike Air Force 1 · 一鞋三穿复刻',
        mode: 'remake',
        skuId: 'sku-af1-w38',
        skuName: "AF1 '07 纯白 38码（女款爆品）",
        status: 'SUCCEEDED',
        progress: 100,
        pointsCharged: 45,
        refunded: false,
        billingMode: 'PLATFORM_POINTS',
        coverUrl: IMG_MODEL_F,
        durationSec: 20,
        resolution: '1080×1920 (9:16)',
        reviewStatus: 'PENDING',
        reviewNote: '',
        srtContent: `1\n00:00:00,000 --> 00:00:03,000\n还在纠结冬天买哪双百搭鞋？看这双上脚就知道为什么常年断码。\n\n2\n00:00:03,000 --> 00:00:09,000\n阔腿裤藏肉显高，卫裤慵懒随性，连通勤大衣都能稳稳接住。\n\n3\n00:00:09,000 --> 00:00:15,000\n内置气垫走一天都不累脚，悄悄拉长小腿比例。\n\n4\n00:00:15,000 --> 00:00:20,000\n双12现货尺码齐全，直接点下方小黄车锁定你的黄金码。\n`,
        shotsSummary: ['00:00-00:03 白模足部替换特写', '00:03-00:09 三套造型卡点变装', '00:09-00:15 隐形增高微距', '00:15-00:20 回眸挂车收口'],
        createdAt: '2026-12-13T09:48:00Z',
      },
      {
        id: 'job-9003',
        clientId: 'c-ur',
        projectId: 'p-ur-simple',
        projectTitle: 'UR 沙色短款风衣 · 小个子通勤',
        mode: 'simple',
        skuId: 'sku-ur-sand-s',
        skuName: '沙色短款风衣 S码（小个子主推）',
        status: 'SUCCEEDED',
        progress: 100,
        pointsCharged: 0,
        refunded: false,
        billingMode: 'BYOK_SOFTWARE',
        coverUrl: IMG_JACKET,
        durationSec: 18,
        resolution: '1080×1920 (9:16)',
        reviewStatus: 'APPROVED',
        reviewNote: '客户自有 API 渲染完成，已同步投放组',
        srtContent: `1\n00:00:00,000 --> 00:00:04,000\n小个子穿风衣总像偷穿大人衣服？选对这个短款高腰剪裁就彻底翻身。\n\n2\n00:00:04,000 --> 00:00:10,000\n三防防风斜纹面料，早晚小雨通勤一抖即干，完全不挑内搭。\n`,
        shotsSummary: ['00:00-00:04 全身比例对比', '00:04-00:10 三防泼水微距实测'],
        createdAt: '2026-12-13T08:40:00Z',
      },
    ],
    ledger: [
      {
        id: 'led-1',
        clientId: 'c-nike',
        userId: 'u-admin',
        userName: '瑟提',
        type: 'TOPUP',
        action: 'ADMIN_TOPUP',
        actionLabel: '对公签约充值入账',
        amount: 2600,
        balanceAfter: 2600,
        note: 'Nike 鞋服组 12 月首期投流积分包',
        createdAt: '2026-12-10T09:00:00Z',
      },
      {
        id: 'led-2',
        clientId: 'c-nike',
        userId: 'u-maker',
        userName: '陈一诺',
        type: 'DEDUCT',
        action: 'VIDEO_RENDER_SIMPLE',
        actionLabel: '简易模式千川成片渲染',
        amount: -20,
        balanceAfter: 2580,
        projectId: 'p-aj1-simple',
        jobId: 'job-9001',
        note: 'AJ1 Low 黑白熊猫 41码成片',
        createdAt: '2026-12-13T09:15:00Z',
      },
      {
        id: 'led-3',
        clientId: 'c-nike',
        userId: 'u-maker',
        userName: '陈一诺',
        type: 'DEDUCT',
        action: 'VIDEO_RENDER_WHITEMODEL',
        actionLabel: '复刻模式白模局部主体替换出片',
        amount: -45,
        balanceAfter: 2535,
        projectId: 'p-af1-remake',
        jobId: 'job-9002',
        note: "AF1 '07 纯白 38码白模替换",
        createdAt: '2026-12-13T09:48:00Z',
      },
      {
        id: 'led-4',
        clientId: 'c-nike',
        userId: 'u-lead',
        userName: '林川',
        type: 'DEDUCT',
        action: 'DRAMA_SCRIPT_GEN',
        actionLabel: '红果短剧大白话改编 / 热剧复刻剧本',
        amount: -5,
        balanceAfter: 2530,
        projectId: 'p-hongguo-drama',
        note: '红果聚会逆袭软广剧本生成',
        createdAt: '2026-12-13T10:02:00Z',
      },
      {
        id: 'led-5',
        clientId: 'c-nike',
        userId: 'u-maker',
        userName: '陈一诺',
        type: 'DEDUCT',
        action: 'VIDEO_RENDER_DRAMA',
        actionLabel: '红果风 AI 漫剧短剧分镜出片',
        amount: -60,
        balanceAfter: 2470,
        projectId: 'p-hongguo-drama',
        note: '上游超时失败测试前扣费',
        createdAt: '2026-12-13T10:08:00Z',
      },
      {
        id: 'led-6',
        clientId: 'c-nike',
        userId: 'u-maker',
        userName: '陈一诺',
        type: 'REFUND',
        action: 'VIDEO_RENDER_DRAMA',
        actionLabel: '红果风 AI 漫剧短剧分镜出片（失败退回）',
        amount: 60,
        balanceAfter: 2530,
        projectId: 'p-hongguo-drama',
        note: '上游视频通道超时，系统已自动全额退回积分',
        createdAt: '2026-12-13T10:09:00Z',
      },
      {
        id: 'led-7',
        clientId: 'c-nike',
        userId: 'u-buyer',
        userName: '周凯',
        type: 'DEDUCT',
        action: 'VIDEO_PARSE_REMAKE',
        actionLabel: '对标视频 / 抖音链接拆解复刻',
        amount: -5,
        balanceAfter: 2525,
        note: '拆解千川鞋服爆款卡点结构',
        createdAt: '2026-12-13T10:15:00Z',
      },
      {
        id: 'led-8',
        clientId: 'c-nike',
        userId: 'u-maker',
        userName: '陈一诺',
        type: 'DEDUCT',
        action: 'VIDEO_RENDER_WHITEMODEL',
        actionLabel: '复刻模式白模局部主体替换出片',
        amount: -45,
        balanceAfter: 2480,
        note: '双12 测款二号变体白模替换',
        createdAt: '2026-12-13T10:25:00Z',
      },
      {
        id: 'led-9',
        clientId: 'c-ur',
        userId: 'u-lead',
        userName: '林川',
        type: 'BYOK_CALL',
        action: 'VIDEO_RENDER_SIMPLE',
        actionLabel: '自有 API 出片（不扣平台积分）',
        amount: 0,
        balanceAfter: 600,
        projectId: 'p-ur-simple',
        jobId: 'job-9003',
        note: '走 UR 客户自有 Seedance 密钥通道',
        createdAt: '2026-12-13T08:40:00Z',
      },
    ],
    launchRecords: [
      {
        id: 'lr-1',
        clientId: 'c-nike',
        adName: '双12_AF1纯白_一鞋三穿白模复刻_01',
        skuName: "AF1 '07 纯白 38码",
        mode: 'remake',
        spend: 18420,
        impressions: 612000,
        ctr: 4.86,
        retention3s: 61.4,
        roas: 3.92,
        hookUsed: '3秒足部落地特写 + 阔腿裤显高反问',
        verdict: 'WINNER',
        promotedToGene: true,
        date: '2026-12-12',
      },
      {
        id: 'lr-2',
        clientId: 'c-nike',
        adName: '双12_AF1纯白_红果聚会打脸软广_02',
        skuName: "AF1 '07 纯白 38码",
        mode: 'drama',
        spend: 12650,
        impressions: 438000,
        ctr: 5.42,
        retention3s: 66.8,
        roas: 4.25,
        hookUsed: '红果强冲突讽刺开局 + 旋转门换装惊艳登场',
        verdict: 'WINNER',
        promotedToGene: false,
        date: '2026-12-13',
      },
      {
        id: 'lr-3',
        clientId: 'c-nike',
        adName: '秋冬_AJ1黑白熊猫_工装街拍简易_04',
        skuName: 'AJ1 Low 黑白熊猫 41码',
        mode: 'simple',
        spend: 6420,
        impressions: 245000,
        ctr: 3.18,
        retention3s: 48.2,
        roas: 2.34,
        hookUsed: '俯拍单手开箱落地',
        verdict: 'STEADY',
        promotedToGene: false,
        date: '2026-12-12',
      },
      {
        id: 'lr-4',
        clientId: 'c-nike',
        adName: '秋冬_AF1纯白_棚拍平铺讲解_09',
        skuName: "AF1 '07 纯白 42码",
        mode: 'simple',
        spend: 3180,
        impressions: 158000,
        ctr: 1.42,
        retention3s: 29.1,
        roas: 1.08,
        hookUsed: '静态白底棚拍参数介绍',
        verdict: 'FATIGUED',
        promotedToGene: false,
        date: '2026-12-11',
      },
      {
        id: 'lr-5',
        clientId: 'c-ur',
        adName: '冬季_UR沙色风衣_160小个子测尺_01',
        skuName: '沙色短款风衣 S码',
        mode: 'simple',
        spend: 9820,
        impressions: 356000,
        ctr: 4.45,
        retention3s: 57.6,
        roas: 3.68,
        hookUsed: '158cm 显高比例对比 + 三防泼水实测',
        verdict: 'WINNER',
        promotedToGene: true,
        date: '2026-12-12',
      },
    ],
    winningGenes: [
      {
        id: 'gene-1',
        clientId: 'c-nike',
        title: '低角度迈步落地 + 一鞋三穿阔腿裤显高',
        sourceAdName: '双12_AF1纯白_一鞋三穿白模复刻_01',
        ctr: 4.86,
        roas: 3.92,
        hookPattern: '前 2.5 秒低角度足部动态落地，配 124BPM 鼓点连续切换 3 套通勤裤装',
        category: '运动休闲鞋',
        createdAt: '2026-12-12',
      },
      {
        id: 'gene-2',
        clientId: 'c-ur',
        title: '小个子高腰线反差 + 三防面料泼水实证',
        sourceAdName: '冬季_UR沙色风衣_160小个子测尺_01',
        ctr: 4.45,
        roas: 3.68,
        hookPattern: '前 3 秒抛出小个子穿风衣痛点，紧接水珠滚落微距建立品质信任',
        category: '都市女装外套',
        createdAt: '2026-12-12',
      },
    ],
  };
}

let cachedDb: WorkbenchDatabase | null = null;

export function getDb(): WorkbenchDatabase {
  if (cachedDb) return cachedDb;
  if (fs.existsSync(DATA_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as WorkbenchDatabase;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.clients)) {
        cachedDb = parsed;
        return cachedDb;
      }
    } catch {
      // re-seed if corrupted
    }
  }
  cachedDb = createSeedDatabase();
  saveDb();
  return cachedDb;
}

export function saveDb(): void {
  if (!cachedDb) return;
  fs.writeFileSync(DATA_FILE, JSON.stringify(cachedDb, null, 2), 'utf8');
}

export function isAdminOrLead(role: UserRole): boolean {
  return role === 'ADMIN' || role === 'LEAD';
}

export function checkForbiddenWords(db: WorkbenchDatabase, clientId: string, text: string): ForbiddenWordItem[] {
  const normalized = text.trim();
  if (!normalized) return [];
  return db.forbiddenWords.filter(
    (fw) => fw.clientId === clientId && fw.severity === 'BLOCK' && normalized.includes(fw.word),
  );
}

export function chargePointsAtomic(params: {
  db: WorkbenchDatabase;
  clientId: string;
  user: StoredUser;
  action: PointActionKey;
  note: string;
  projectId?: string;
  jobId?: string;
}):
  | { ok: true; charged: number; billingMode: 'PLATFORM_POINTS' | 'BYOK_SOFTWARE'; balanceAfter: number; ledgerId: string }
  | { ok: false; status: number; error: string } {
  const client = params.db.clients.find((c) => c.id === params.clientId);
  if (!client) {
    return { ok: false, status: 404, error: '未找到对应的客户工作空间' };
  }
  const priceItem = getPriceItem(params.action);

  if (client.billingMode === 'BYOK_SOFTWARE') {
    if (!client.byokSecret) {
      return {
        ok: false,
        status: 400,
        error: '当前客户已切换为「自有 API 软件版」，请先在团队管理 → 计费与算力通道中配置企业模型密钥',
      };
    }
    const ledgerId = `led-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    params.db.ledger.unshift({
      id: ledgerId,
      clientId: client.id,
      userId: params.user.id,
      userName: params.user.name,
      type: 'BYOK_CALL',
      action: params.action,
      actionLabel: `${priceItem.label}（自有 API）`,
      amount: 0,
      balanceAfter: client.pointsBalance,
      projectId: params.projectId,
      jobId: params.jobId,
      note: params.note,
      createdAt: new Date().toISOString(),
    });
    saveDb();
    return { ok: true, charged: 0, billingMode: 'BYOK_SOFTWARE', balanceAfter: client.pointsBalance, ledgerId };
  }

  if (client.pointsBalance < priceItem.cost) {
    return {
      ok: false,
      status: 402,
      error: `当前客户积分不足（需 ${priceItem.cost} 积分，剩余 ${client.pointsBalance} 积分），请联系管理员充值或切换自有 API`,
    };
  }

  client.pointsBalance -= priceItem.cost;
  const ledgerId = `led-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
  params.db.ledger.unshift({
    id: ledgerId,
    clientId: client.id,
    userId: params.user.id,
    userName: params.user.name,
    type: 'DEDUCT',
    action: params.action,
    actionLabel: priceItem.label,
    amount: -priceItem.cost,
    balanceAfter: client.pointsBalance,
    projectId: params.projectId,
    jobId: params.jobId,
    note: params.note,
    createdAt: new Date().toISOString(),
  });
  saveDb();
  return {
    ok: true,
    charged: priceItem.cost,
    billingMode: 'PLATFORM_POINTS',
    balanceAfter: client.pointsBalance,
    ledgerId,
  };
}

export function refundPointsAtomic(params: {
  db: WorkbenchDatabase;
  clientId: string;
  user: StoredUser;
  action: PointActionKey;
  amount: number;
  reason: string;
  projectId?: string;
  jobId?: string;
}): number {
  const client = params.db.clients.find((c) => c.id === params.clientId);
  if (!client || params.amount <= 0) return client?.pointsBalance ?? 0;
  const priceItem = getPriceItem(params.action);
  client.pointsBalance += params.amount;
  params.db.ledger.unshift({
    id: `led-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    clientId: client.id,
    userId: params.user.id,
    userName: params.user.name,
    type: 'REFUND',
    action: params.action,
    actionLabel: `${priceItem.label}（失败退回）`,
    amount: params.amount,
    balanceAfter: client.pointsBalance,
    projectId: params.projectId,
    jobId: params.jobId,
    note: params.reason,
    createdAt: new Date().toISOString(),
  });
  saveDb();
  return client.pointsBalance;
}

export function validateAllowedUrl(rawUrl: string, kind: 'feishu' | 'douyin'): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: '请输入合法的 https:// 链接地址' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: '安全策略仅允许 https:// 加密链接' };
  }
  const host = parsed.hostname.toLowerCase();
  // Block loopback, localhost, and private RFC1918 / link-local IP literals
  const isIpOrLocal =
    host === 'localhost' ||
    host === '::1' ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^\[.*\]$/.test(host);
  if (isIpOrLocal) {
    return { ok: false, error: '不允许访问本地或内网地址' };
  }

  const allowedSuffixes =
    kind === 'feishu'
      ? ['feishu.cn', 'larksuite.com']
      : ['douyin.com', 'iesdouyin.com', 'v.douyin.com'];

  const matched = allowedSuffixes.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  if (!matched) {
    return {
      ok: false,
      status: 400,
      error:
        kind === 'feishu'
          ? '仅支持飞书官方多维表格域名（*.feishu.cn / *.larksuite.com）'
          : '仅支持抖音官方视频分享域名（*.douyin.com / *.iesdouyin.com）',
    } as { ok: false; error: string };
  }
  return { ok: true, url: parsed.toString() };
}
