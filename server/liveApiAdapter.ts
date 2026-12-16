import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEMO_DIR = path.resolve(__dirname, '../ai-saas-source/fronted/public/demo');

function hashPassword(password: string, salt = crypto.randomBytes(16).toString('hex')): string {
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

type Role = 'ADMIN' | 'LEAD' | 'BUYER' | 'MAKER' | 'VIEWER';
type MemberStatus = 'ACTIVE' | 'PENDING' | 'DISABLED';

const ROLE_LABEL: Record<Role, string> = {
  ADMIN: '管理员',
  LEAD: '项目负责人',
  BUYER: '投手/复盘',
  MAKER: '内容制作',
  VIEWER: '只读',
};

interface MemberAccount {
  username: string;
  passwordHash: string;
  displayName: string;
  role: Role;
  status: MemberStatus;
  owner: boolean;
  allClients: boolean;
  clientIds: string[];
  createdAt: string;
  lastLoginAt: string | null;
  revision: number;
  outputWeek: number;
  outputTotal: number;
  pointsWeek: number;
}

interface FolderRec {
  id: string;
  name: string;
  parentId: string | null;
}

interface ClientRec {
  id: string;
  name: string;
  category: string;
  createdAt: string;
}

interface AssetRec {
  id: string;
  clientId: string;
  name: string;
  kind: string;
  sku: string;
  tags: string;
  mime: string;
  sizeBytes: number;
  metadata: Record<string, unknown>;
  createdAt: string;
  demoFile: string;
}

interface SubTeamRec {
  id: string;
  clientId: string;
  name: string;
  description: string;
  leadUsername: string | null;
  memberUsernames: string[];
  createdAt: string;
  updatedAt: string;
}

interface CampaignRec {
  id: string;
  clientId: string;
  name: string;
  status: 'PLANNING' | 'ACTIVE' | 'COMPLETED';
  period: string;
  description: string;
  subTeamId: string | null;
  productAnchorIds: string[];
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

interface ProjectRec {
  id: string;
  clientId: string;
  campaignId?: string | null;
  subTeamId?: string | null;
  name: string;
  revision: number;
  mode: 'REMAKE' | 'FRAMEWORK' | 'ONE_CLICK' | 'STORY' | 'OTHER';
  pinned: boolean;
  flow: boolean;
  legacyPath: string;
  folderId: string | null;
  productAnchorId: string;
  referenceAssetId: string | null;
  ratio: string;
  resolution: string;
  duration: number;
  videoFamily: string;
  closing: string;
  status: string;
  storyboardConfirmed: boolean;
  storyboardSaved: boolean;
  updatedAt: string;
  createdAt: string;
  creator: string;
  creatorName: string;
  settings: {
    ratio: string;
    resolution: string;
    personaId: string;
    personaName: string;
    approach: string;
    facts: string;
    duration: number;
    oneClick?: {
      personaName: string;
      duration: number;
      src: 'idea' | 'copy';
      copy: string;
      creative: string;
      people: string;
      voice: string;
      tempo: string;
      look: string;
    };
  };
}

function nowIso() {
  return new Date().toISOString().replace(/\.\d+Z$/, '');
}

function safeDemoPath(filename: string): string {
  const full = path.join(DEMO_DIR, path.basename(filename));
  if (fs.existsSync(full)) return full;
  return path.join(DEMO_DIR, 'shoe.jpg');
}

export function createLiveApiRouter() {
  const router = express.Router();

  const TEST_USER = process.env.APP_DEMO_USERNAME || 'guangyingyunceshi';
  const TEST_PASS = process.env.APP_DEMO_PASSWORD || 'guangyingyun';
  const ALLOW_PUBLIC_REGISTER = process.env.ALLOW_PUBLIC_REGISTER === 'true';

  const accountsStore: MemberAccount[] = [
    {
      username: TEST_USER,
      passwordHash: hashPassword(TEST_PASS),
      displayName: '瑟提',
      role: 'ADMIN',
      status: 'ACTIVE',
      owner: true,
      allClients: true,
      clientIds: ['c-nike', 'c-ur'],
      createdAt: '2026-11-18T08:00:00',
      lastLoginAt: nowIso(),
      revision: 1,
      outputWeek: 8,
      outputTotal: 34,
      pointsWeek: 240,
    },
    {
      username: 'linxiao',
      passwordHash: hashPassword(TEST_PASS),
      displayName: '林晓',
      role: 'LEAD',
      status: 'ACTIVE',
      owner: false,
      allClients: false,
      clientIds: ['c-nike'],
      createdAt: '2026-11-20T09:00:00',
      lastLoginAt: '2026-12-13T09:15:00',
      revision: 1,
      outputWeek: 6,
      outputTotal: 21,
      pointsWeek: 185,
    },
    {
      username: 'zhouyi',
      passwordHash: hashPassword(TEST_PASS),
      displayName: '周一',
      role: 'BUYER',
      status: 'ACTIVE',
      owner: false,
      allClients: false,
      clientIds: ['c-nike'],
      createdAt: '2026-11-25T10:30:00',
      lastLoginAt: '2026-12-12T19:40:00',
      revision: 1,
      outputWeek: 3,
      outputTotal: 14,
      pointsWeek: 92,
    },
    {
      username: 'kaitlyn',
      passwordHash: hashPassword(TEST_PASS),
      displayName: '凯特琳',
      role: 'MAKER',
      status: 'ACTIVE',
      owner: false,
      allClients: false,
      clientIds: ['c-nike'],
      createdAt: '2026-11-28T11:00:00',
      lastLoginAt: '2026-12-12T16:10:00',
      revision: 1,
      outputWeek: 4,
      outputTotal: 16,
      pointsWeek: 110,
    },
  ];

  const teamEvents: { actor: string; action: string; target: string; detail: string; createdAt: string }[] = [
    { actor: '瑟提', action: 'ASSIGN_CLIENTS', target: '林晓', detail: '分配客户空间：Nike 鞋服组', createdAt: '2026-12-12T10:00:00' },
    { actor: '瑟提', action: 'CREATE_MEMBER', target: '周一', detail: '开通投手/复盘账号', createdAt: '2026-11-25T10:30:00' },
  ];

  const recordAudit = (actor: string, action: string, target: string, detail: string) => {
    teamEvents.unshift({ actor, action, target, detail: detail.slice(0, 500), createdAt: nowIso() });
    if (teamEvents.length > 200) teamEvents.length = 200;
  };

  let activeUsername: string | null = TEST_USER;
  const loginFailures = new Map<string, number[]>();

  const getActiveAccount = (): MemberAccount | null => {
    if (!activeUsername) return null;
    return accountsStore.find((a) => a.username === activeUsername) ?? null;
  };

  const toMe = (a: MemberAccount) => ({
    username: a.username,
    displayName: a.displayName || a.username,
    role: a.role,
    roleLabel: ROLE_LABEL[a.role],
    status: a.status,
    owner: a.owner,
    canManage: a.role === 'ADMIN' && a.status !== 'DISABLED',
  });

  const canAccessClient = (a: MemberAccount, cid: string): boolean => {
    if (a.status === 'DISABLED') return false;
    if (a.role === 'ADMIN' || a.allClients) return clients.some((c) => c.id === cid);
    return a.clientIds.includes(cid);
  };

  const checkRoleDenial = (role: Role, method: string, rest: string): string | null => {
    const isRead = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
    if (isRead) {
      if (/^knowledge\/api-keys(\/.*)?$/.test(rest) && role !== 'ADMIN' && role !== 'LEAD') {
        return '客户 API 密钥仅管理员和项目负责人可查看';
      }
      return null;
    }
    if (/^billing\/recharge$/.test(rest) && role !== 'ADMIN') {
      return '渠道积分充值与额度调配仅管理员可操作';
    }
    if (/^sub-teams(\/.*)?$/.test(rest) && role !== 'ADMIN') {
      return '分团队管理与视频资产互见权限仅管理员可配置。解决方案：请联系品牌管理员协助调整分团队或资产可见范围。';
    }
    if (role === 'VIEWER') return '只读账号只能查看，不能修改';
    if (role === 'MAKER') {
      if (/^jobs\/[^/]+\/(verdict|reviews)$/.test(rest)) return '内容制作不能审片，请让投手或项目负责人来审';
      if (/^(jobs\/[^/]+\/performance(\/.*)?|performance-imports(\/.*)?|metrics\/import)$/.test(rest))
        return '内容制作只能查看投放数据，不能填写或导入';
      if (/^analytics(\/.*)?$/.test(rest)) return '内容制作只能看投流看板，不能导入、管理千川账户或处理投放建议';
      if (/^billing\/settings$/.test(rest)) return '费用额度设置仅管理员和项目负责人可修改';
      if (/^(presets|guard-words|memes|knowledge\/documents|knowledge\/api-keys)(\/.*)?$/.test(rest))
        return '客户知识与密钥只有管理员和项目负责人能改';
    }
    if (role === 'BUYER') {
      if (/^billing\/settings$/.test(rest)) return '费用额度设置仅管理员和项目负责人可修改';
      if (/^(presets|guard-words|memes|knowledge\/documents|knowledge\/api-keys)(\/.*)?$/.test(rest))
        return '客户知识与密钥只有管理员和项目负责人能改';
    }
    return null;
  };

  const currentUser = {
    get username() {
      return getActiveAccount()?.username ?? TEST_USER;
    },
    get displayName() {
      return getActiveAccount()?.displayName ?? '瑟提';
    },
  };

  const clients: ClientRec[] = [
    { id: 'c-nike', name: 'Nike 鞋服组', category: '服饰鞋包', createdAt: '2026-11-18T08:00:00' },
    { id: 'c-ur', name: 'UR 都市女装组', category: '服饰鞋包', createdAt: '2026-11-24T09:30:00' },
  ];

  const assets: AssetRec[] = [
    {
      id: 'a-af1-1',
      clientId: 'c-nike',
      name: "Nike Air Force 1 '07 纯白主图",
      kind: 'PRODUCT',
      sku: 'CW2288-111',
      tags: '鞋靴,经典白,主推',
      mime: 'image/jpeg',
      sizeBytes: 248120,
      metadata: { productName: "Nike Air Force 1 '07", productGroupId: 'g-af1', groupId: 'g-af1', cover: true, coverAssetId: 'a-af1-1' },
      createdAt: '2026-12-01T10:00:00',
      demoFile: 'shoe.jpg',
    },
    {
      id: 'a-af1-2',
      clientId: 'c-nike',
      name: "Nike Air Force 1 '07 侧面细节",
      kind: 'PRODUCT',
      sku: 'CW2288-111',
      tags: '鞋靴,细节',
      mime: 'image/jpeg',
      sizeBytes: 192440,
      metadata: { productName: "Nike Air Force 1 '07", productGroupId: 'g-af1', groupId: 'g-af1' },
      createdAt: '2026-12-01T10:05:00',
      demoFile: 'outfit.jpg',
    },
    {
      id: 'a-aj1-1',
      clientId: 'c-nike',
      name: 'Nike Air Jordan 1 Low 熊猫配色',
      kind: 'PRODUCT',
      sku: '553558-132',
      tags: '鞋靴,复古,街拍',
      mime: 'image/jpeg',
      sizeBytes: 215800,
      metadata: { productName: 'Nike Air Jordan 1 Low', productGroupId: 'g-aj1', groupId: 'g-aj1', cover: true, coverAssetId: 'a-aj1-1' },
      createdAt: '2026-12-03T11:20:00',
      demoFile: 'shoe.jpg',
    },
    {
      id: 'a-down-1',
      clientId: 'c-nike',
      name: 'Nike Sportswear Therma-FIT 羽绒服',
      kind: 'PRODUCT',
      sku: 'FB7672-010',
      tags: '秋冬服饰,保暖,通勤',
      mime: 'image/jpeg',
      sizeBytes: 289310,
      metadata: { productName: 'Nike Therma-FIT 轻量羽绒服', productGroupId: 'g-down', groupId: 'g-down', cover: true, coverAssetId: 'a-down-1' },
      createdAt: '2026-12-04T09:10:00',
      demoFile: 'fashion.jpg',
    },
    // 扩充人像库（覆盖全年龄段与人物类型，支持自定义外观与穿搭标签）
    {
      id: 'a-model-lin',
      clientId: 'c-nike',
      name: '林晓 · Z世代日系通勤女模',
      kind: 'MODEL',
      sku: '',
      tags: '女,Z世代(18-25),生活博主,通勤,168cm',
      mime: 'image/jpeg',
      sizeBytes: 184220,
      metadata: { gender: '女', ageGroup: 'Z世代(18-25)', persona: '生活博主', style: '日系通勤', height: '168cm', outfit: '卡其风衣 + 直筒牛仔裤', appearance: '黑长直、自然淡妆、亲和笑容' },
      createdAt: '2026-12-02T14:00:00',
      demoFile: 'model-lin.jpg',
    },
    {
      id: 'a-model-zhou',
      clientId: 'c-nike',
      name: '周洋 · 街头运动男模',
      kind: 'MODEL',
      sku: '',
      tags: '男,Z世代(18-25),运动达人,街头,182cm',
      mime: 'image/jpeg',
      sizeBytes: 196110,
      metadata: { gender: '男', ageGroup: 'Z世代(18-25)', persona: '运动达人', style: '街头运动', height: '182cm', outfit: '机能冲锋衣 + 束脚卫裤', appearance: '清爽短发、阳光运动轮廓' },
      createdAt: '2026-12-02T14:30:00',
      demoFile: 'model-zhou.jpg',
    },
    {
      id: 'a-model-su',
      clientId: 'c-nike',
      name: '苏晴 · 都市轻熟职场白领',
      kind: 'MODEL',
      sku: '',
      tags: '女,都市轻熟(26-35),职场白领,通勤,166cm',
      mime: 'image/jpeg',
      sizeBytes: 188400,
      metadata: { gender: '女', ageGroup: '都市轻熟(26-35)', persona: '职场白领', style: '极简干练', height: '166cm', outfit: '米白西装外套 + 垂感西裤', appearance: '利落低马尾、知性气质' },
      createdAt: '2026-12-03T10:15:00',
      demoFile: 'model-lin-neutral.jpg',
    },
    {
      id: 'a-model-chen',
      clientId: 'c-nike',
      name: '陈暖 · 精致宝妈种草官',
      kind: 'MODEL',
      sku: '',
      tags: '女,精致宝妈(30-40),宝妈种草,居家,164cm',
      mime: 'image/jpeg',
      sizeBytes: 179300,
      metadata: { gender: '女', ageGroup: '精致宝妈(30-40)', persona: '宝妈种草', style: '温柔居家', height: '164cm', outfit: '软糯针织衫 + 休闲宽腿裤', appearance: '柔和中长发、极具信任感' },
      createdAt: '2026-12-04T11:20:00',
      demoFile: 'model-lin.jpg',
    },
    {
      id: 'a-model-lu',
      clientId: 'c-nike',
      name: '陆明 · 专业实测拆箱师',
      kind: 'MODEL',
      sku: '',
      tags: '男,都市轻熟(26-35),专业测评师,棚拍,178cm',
      mime: 'image/jpeg',
      sizeBytes: 192000,
      metadata: { gender: '男', ageGroup: '都市轻熟(26-35)', persona: '专业测评师', style: '理性极客', height: '178cm', outfit: '纯色圆领卫衣 + 极简手表', appearance: '黑框眼镜、条理清晰有说服力' },
      createdAt: '2026-12-05T09:40:00',
      demoFile: 'model-zhou.jpg',
    },
    {
      id: 'a-model-kid',
      clientId: 'c-nike',
      name: '乐乐 · 活力校园童模',
      kind: 'MODEL',
      sku: '',
      tags: '童模,童模/青少年(6-17),运动达人,校园',
      mime: 'image/jpeg',
      sizeBytes: 168500,
      metadata: { gender: '童模', ageGroup: '童模/青少年(6-17)', persona: '运动达人', style: '活力校园', height: '132cm', outfit: '撞色运动套装 + 魔术贴跑鞋', appearance: '元气笑脸、活泼灵动' },
      createdAt: '2026-12-06T13:10:00',
      demoFile: 'model-lin-neutral.jpg',
    },
    {
      id: 'a-model-elder',
      clientId: 'c-nike',
      name: '林阿姨 · 品质银发体验官',
      kind: 'MODEL',
      sku: '',
      tags: '女,银发长辈(50+),生活博主,品质养老',
      mime: 'image/jpeg',
      sizeBytes: 174200,
      metadata: { gender: '女', ageGroup: '银发长辈(50+)', persona: '生活博主', style: '优雅舒适', height: '162cm', outfit: '羊绒开衫 + 轻量健步鞋', appearance: '银灰短卷发、优雅亲切' },
      createdAt: '2026-12-07T15:30:00',
      demoFile: 'model-lin.jpg',
    },
    {
      id: 'a-model-guofeng',
      clientId: 'c-nike',
      name: '沈清 · 新中式国风主播',
      kind: 'MODEL',
      sku: '',
      tags: '女,Z世代(18-25),国风主播,国潮,169cm',
      mime: 'image/jpeg',
      sizeBytes: 185900,
      metadata: { gender: '女', ageGroup: 'Z世代(18-25)', persona: '国风主播', style: '新中式国潮', height: '169cm', outfit: '立领盘扣外套 + 现代阔腿裤', appearance: '古典鹅蛋脸、温婉大方' },
      createdAt: '2026-12-08T11:00:00',
      demoFile: 'model-lin-neutral.jpg',
    },
    // 穿搭 / 场景 / 模板 / 声音 / 品牌自有 IP
    {
      id: 'a-garment-1',
      clientId: 'c-nike',
      name: '美式廓形牛仔裤搭配参考',
      kind: 'GARMENT',
      sku: '',
      tags: '下装,搭配,秋冬',
      mime: 'image/jpeg',
      sizeBytes: 162000,
      metadata: {},
      createdAt: '2026-12-05T15:00:00',
      demoFile: 'shirt.jpg',
    },
    {
      id: 'a-scene-1',
      clientId: 'c-nike',
      name: '早高峰城市地铁口 · 清晨自然光',
      kind: 'SCENE',
      sku: '',
      tags: '街拍,通勤,清晨',
      mime: 'image/jpeg',
      sizeBytes: 210400,
      metadata: { lighting: '清晨冷暖对比自然光', lens: '35mm 手持跟拍' },
      createdAt: '2026-12-06T08:20:00',
      demoFile: 'outfit.jpg',
    },
    {
      id: 'a-scene-2',
      clientId: 'c-nike',
      name: '极简奶油白商业影棚 · 柔光棚拍',
      kind: 'SCENE',
      sku: '',
      tags: '棚拍,TVC,高级质感',
      mime: 'image/jpeg',
      sizeBytes: 196200,
      metadata: { lighting: '漫反射顶光 + 轮廓背光', lens: '50mm 定焦商业机位' },
      createdAt: '2026-12-07T10:15:00',
      demoFile: 'shoe.jpg',
    },
    {
      id: 'a-scene-3',
      clientId: 'c-nike',
      name: '都市咖啡馆外摆街角 · 午后暖阳',
      kind: 'SCENE',
      sku: '',
      tags: '街拍,素人种草,休闲',
      mime: 'image/jpeg',
      sizeBytes: 204800,
      metadata: { lighting: '午后自然斜射暖光', lens: '28mm 实拍生活感' },
      createdAt: '2026-12-08T15:30:00',
      demoFile: 'fashion.jpg',
    },
    {
      id: 'a-voice-1',
      clientId: 'c-nike',
      name: '清亮带货女声 · 1.15x 高转化',
      kind: 'VOICE',
      sku: '',
      tags: '女声,实测口播,千川爆量',
      mime: 'audio/wav',
      sizeBytes: 128000,
      metadata: { subKind: 'VOICE', tone: '清亮干脆', speed: '1.15x', style: '口播带货' },
      createdAt: '2026-12-06T11:00:00',
      demoFile: 'shoe.jpg',
    },
    {
      id: 'a-voice-2',
      clientId: 'c-nike',
      name: '沉稳实测男声 · 质感测评',
      kind: 'VOICE',
      sku: '',
      tags: '男声,实测口播,专业测评',
      mime: 'audio/wav',
      sizeBytes: 132000,
      metadata: { subKind: 'VOICE', tone: '沉稳可信', speed: '1.05x', style: '痛点实测' },
      createdAt: '2026-12-07T09:40:00',
      demoFile: 'shoe.jpg',
    },
    {
      id: 'a-voice-3',
      clientId: 'c-nike',
      name: '亲和闺蜜种草 · 自然日常口吻',
      kind: 'VOICE',
      sku: '',
      tags: '女声,素人种草,真实口播',
      mime: 'audio/wav',
      sizeBytes: 118000,
      metadata: { subKind: 'VOICE', tone: '自然亲和', speed: '1.0x', style: '素人种草' },
      createdAt: '2026-12-08T16:10:00',
      demoFile: 'shoe.jpg',
    },
    {
      id: 'a-bgm-1',
      clientId: 'c-nike',
      name: '千川快切卡点鼓点（热榜节奏）',
      kind: 'VOICE',
      sku: '',
      tags: 'BGM,抖音收藏,卡点爆量',
      mime: 'audio/wav',
      sizeBytes: 145000,
      metadata: {
        subKind: 'BGM',
        source: 'douyin-fav',
        mood: '快节奏爆量',
        bpm: 124,
        durationSec: 28,
        douyinUrl: 'https://v.douyin.com/qianchuan-beat-01/',
      },
      createdAt: '2026-12-07T14:20:00',
      demoFile: 'shoe.jpg',
    },
    {
      id: 'a-bgm-2',
      clientId: 'c-nike',
      name: '极简轻奢 TVC 氛围钢琴',
      kind: 'VOICE',
      sku: '',
      tags: 'BGM,TVC广告,高级质感',
      mime: 'audio/wav',
      sizeBytes: 152000,
      metadata: {
        subKind: 'BGM',
        source: 'preset',
        mood: '高级质感',
        bpm: 92,
        durationSec: 32,
      },
      createdAt: '2026-12-07T18:05:00',
      demoFile: 'shoe.jpg',
    },
    {
      id: 'a-bgm-3',
      clientId: 'c-nike',
      name: '都市早八轻快 CityPop（抖音热歌）',
      kind: 'VOICE',
      sku: '',
      tags: 'BGM,抖音收藏,日常种草',
      mime: 'audio/wav',
      sizeBytes: 138000,
      metadata: {
        subKind: 'BGM',
        source: 'douyin-fav',
        mood: '轻快通勤',
        bpm: 112,
        durationSec: 25,
        douyinUrl: 'https://v.douyin.com/citypop-morning-08/',
      },
      createdAt: '2026-12-08T19:00:00',
      demoFile: 'shoe.jpg',
    },
    {
      id: 'a-bgm-4',
      clientId: 'c-nike',
      name: '反转短剧悬疑转爽感配乐',
      kind: 'VOICE',
      sku: '',
      tags: 'BGM,爽感短剧,剧情反转',
      mime: 'audio/wav',
      sizeBytes: 149000,
      metadata: {
        subKind: 'BGM',
        source: 'preset',
        mood: '剧情反转',
        bpm: 118,
        durationSec: 36,
      },
      createdAt: '2026-12-09T09:15:00',
      demoFile: 'shoe.jpg',
    },
    {
      id: 'a-tpl-1',
      clientId: 'c-nike',
      name: '千川双12大促首帧爆款套版',
      kind: 'TEMPLATE',
      sku: '',
      tags: '封面,大促,高点击',
      mime: 'image/jpeg',
      sizeBytes: 154000,
      metadata: { ratio: '9:16', safeZone: '抖音安全区已校准' },
      createdAt: '2026-12-06T09:00:00',
      demoFile: 'shoe.jpg',
    },
    {
      id: 'a-ip-1',
      clientId: 'c-nike',
      name: '疾风小豹 · 品牌自有运动 IP',
      kind: 'IP',
      sku: '',
      tags: '角色,设定,外观,运动潮酷',
      mime: 'image/jpeg',
      sizeBytes: 235000,
      metadata: {
        ipName: '疾风小豹',
        owner: 'Nike 品牌视觉组',
        variants: 3,
        personality: '元气毒舌、实测较真、喜欢用数据说话',
        catchphrase: '「脚感骗不了人，暴走一万步见真章！」',
        visualRules: '始终佩戴橙白护腕，鞋款主体必须与 SPU 白底图保持 100% 一致',
        forbidden: '不做夸大跳跃特效，不遮挡鞋侧 Swoosh 标识',
      },
      createdAt: '2026-12-08T14:20:00',
      demoFile: 'model-zhou.jpg',
    },
    {
      id: 'a-ip-2',
      clientId: 'c-nike',
      name: '招财羊 · 节日企划联名 IP',
      kind: 'IP',
      sku: '',
      tags: '角色,设定,节日企划',
      mime: 'image/jpeg',
      sizeBytes: 221000,
      metadata: {
        ipName: '招财羊',
        owner: '营销创意中心',
        variants: 4,
        personality: '软萌接地气、精打细算、帮粉丝砍价省钱',
        catchphrase: '「羊毛要薅在刀刃上，这双闭眼入不踩雷！」',
        visualRules: '圆润毛绒质感，可穿戴本季主推外套/卫衣迷你同款',
        forbidden: '不出现竞品配色与低质扁平渲染',
      },
      createdAt: '2026-12-09T10:30:00',
      demoFile: 'fashion.jpg',
    },
    {
      id: 'a-ref-1',
      clientId: 'c-nike',
      name: '一鞋三穿早秋通勤转场爆款',
      kind: 'REFERENCE',
      sku: '',
      tags: '转场,鞋服,高完播',
      mime: 'video/mp4',
      sizeBytes: 12450000,
      metadata: { hook: '对比型', duration: 22 },
      createdAt: '2026-12-06T09:15:00',
      demoFile: 'outfit.jpg',
    },
    {
      id: 'a-ref-2',
      clientId: 'c-nike',
      name: '办公室冷气吐槽反转种草短剧',
      kind: 'REFERENCE',
      sku: '',
      tags: '短剧,办公室,强反转',
      mime: 'video/mp4',
      sizeBytes: 15800000,
      metadata: { hook: '痛点型', duration: 28 },
      createdAt: '2026-12-07T16:40:00',
      demoFile: 'fashion.jpg',
    },
    // UR client
    {
      id: 'a-ur-1',
      clientId: 'c-ur',
      name: 'UR 法式收腰羊毛大衣主图',
      kind: 'PRODUCT',
      sku: 'WG42S1EN2001',
      tags: '女装,大衣,双12',
      mime: 'image/jpeg',
      sizeBytes: 240100,
      metadata: { productName: 'UR 法式收腰羊毛大衣', productGroupId: 'g-ur-coat', groupId: 'g-ur-coat', cover: true, coverAssetId: 'a-ur-1' },
      createdAt: '2026-12-05T10:00:00',
      demoFile: 'fashion.jpg',
    },
  ];

  const productFolders: Record<string, FolderRec[]> = {
    'c-nike': [
      { id: 'pf-shoes', name: '经典鞋靴', parentId: null },
      { id: 'pf-winter', name: '秋冬外套', parentId: null },
    ],
    'c-ur': [{ id: 'pf-ur-1', name: '冬季主推', parentId: null }],
  };

  const productFolderMap: Record<string, string | null> = {
    'g-af1': 'pf-shoes',
    'g-aj1': 'pf-shoes',
    'g-down': 'pf-winter',
    'g-ur-coat': 'pf-ur-1',
  };

  const productSpecs: Record<string, Record<string, unknown>> = {
    'g-af1': {
      brand: 'Nike',
      spuCode: 'SPU-AF1-07',
      category: '鞋子',
      gender: '男女同款',
      material: '头层牛皮革 + 橡胶防滑大底',
      origin: '官方仓现货直发',
      skus: [
        { spec: '纯白 · 38 码', color: '纯白', size: '38', imageId: 'a-af1-1', sku: 'CW2288-111-38', price: '749', promoPrice: '599', promoEnd: '2026-12-15', stock: '现货', note: '主推规格', sellingPoint: '微厚底显腿长，日常通勤百搭', images: '4', videos: '2' },
        { spec: '纯白 · 42 码', color: '纯白', size: '42', imageId: 'a-af1-2', sku: 'CW2288-111-42', price: '749', promoPrice: '599', promoEnd: '2026-12-15', stock: '现货', note: '男码热销', sellingPoint: '内置 Air 缓震气垫，久走不累脚', images: '3', videos: '1' },
      ],
      intro: '经典低帮空军一号，内置 Air 气垫缓震，头层皮革耐穿易打理，四季百搭。',
      points: ['内置 Air 缓震气垫，通勤暴走不累脚', '经典微厚底显腿长，牛仔/卫裤一鞋三穿', '鞋面防泼水易擦洗，雨天不发黄'],
      painScene: '早高峰赶地铁走一万步脚底酸痛，普通小白鞋穿一周就塌陷变皱',
      tones: ['干脆利落', '实测对比'],
      rule: '禁止宣称绝对增高厘米数与医疗级护足功效',
    },
    'g-aj1': {
      brand: 'Nike',
      spuCode: 'SPU-AJ1-LOW',
      category: '鞋子',
      gender: '男女同款',
      material: '荔枝纹牛皮革 + 织物鞋舌',
      skus: [
        { spec: '黑白熊猫 · 41 码', color: '黑白熊猫', size: '41', imageId: 'a-aj1-1', sku: '553558-132-41', price: '849', promoPrice: '689', promoEnd: '2026-12-15', stock: '现货', note: '主推规格', sellingPoint: '高对比熊猫配色，出街辨识度高' },
      ],
      intro: '复古低帮篮球鞋轮廓，黑白高对比配色，街头出片率极高。',
      points: ['低帮利落剪裁，露出脚踝更显比例', '经典黑白配色，街头通勤无缝切换'],
      painScene: '秋冬深色穿搭太沉闷，需要一双有记忆点的百搭鞋款',
    },
    'g-down': {
      brand: 'Nike',
      spuCode: 'SPU-TF-DOWN',
      category: '上衣',
      gender: '男女同款',
      material: '防泼水梭织面料 + 85%白鸭绒',
      skus: [
        { spec: '曜石黑 · M 码', color: '曜石黑', size: 'M', imageId: 'a-down-1', sku: 'FB7672-010-M', price: '1299', promoPrice: '899', promoEnd: '2026-12-15', stock: '现货', note: '主推规格', sellingPoint: '轻量锁温不压肩，进出地铁不闷热' },
      ],
      intro: 'Therma-FIT 锁温科技轻量羽绒服，整件轻盈不压肩，防风防泼水。',
      points: ['轻量锁温不臃肿', '防风防泼水面料'],
      painScene: '冬天通勤穿得像熊，进地铁热出汗出地铁冻透',
    },
    'g-ur-coat': {
      brand: 'UR',
      spuCode: 'SPU-UR-COAT',
      category: '上衣',
      gender: '女款',
      material: '60%绵羊毛双面呢',
      skus: [
        { spec: '燕麦驼 · S 码', color: '燕麦驼', size: 'S', imageId: 'a-ur-1', sku: 'WG42S1EN2001-S', price: '999', promoPrice: '699', promoEnd: '2026-12-18', stock: '现货', note: '主推规格', sellingPoint: '法式高腰剪裁，小个子显高不压身高' },
      ],
      intro: '法式双面呢收腰大衣，高腰线版型利落显瘦。',
      points: ['高腰线收腰剪裁', '60%绵羊毛保暖挺括'],
      painScene: '冬季长款大衣容易压个子显臃肿',
    },
  };

  interface FeishuConfig {
    appToken: string;
    tableId: string;
    autoSync: boolean;
    lastSyncAt: string | null;
    syncedCount: number;
    mapping: { nameCol: string; spuCol: string; skuCol: string; colorSizeCol: string; priceCol: string; pointsCol: string };
  }
  const feishuConfigs: Record<string, FeishuConfig> = {
    'c-nike': {
      appToken: 'bascnNikeDemo2026',
      tableId: 'tblSkuMaster01',
      autoSync: true,
      lastSyncAt: '2026-12-13T09:30:00',
      syncedCount: 3,
      mapping: { nameCol: '商品名称', spuCol: 'SPU款号', skuCol: 'SKU编码', colorSizeCol: '颜色尺码', priceCol: '大促到手价', pointsCol: '短视频核心卖点' },
    },
  };

  // A-7: 云信号池与官方 Key 中转切换配置（管理员可见可切）
  const relayConfig = {
    primaryChannel: 'CLOUD_POOL' as 'CLOUD_POOL' | 'OFFICIAL_KEY',
    autoFailover: true,
    timeoutSec: 25,
    maxRetries: 2,
    channels: [
      { id: 'CLOUD_POOL', name: '云信自建号池中转', status: 'HEALTHY', latencyMs: 310, successRate: 99.1, activeNodes: 14, note: '成本低、并发高，优先承接日常出片与拆镜' },
      { id: 'OFFICIAL_KEY', name: '官方直连 API Key 备用通道', status: 'STANDBY', latencyMs: 420, successRate: 99.9, activeNodes: 4, note: '云信号池超时或限流时自动无缝切换，保障大促不断流' },
    ],
    lastSwitchAt: '2026-12-12T18:20:00',
    lastSwitchReason: '例行健康巡检通过，当前由云信号池主承载',
  };

  interface VideoFeedbackRec {
    id: string;
    jobId: string;
    projectId: string;
    versionNo: number;
    status: 'USABLE' | 'NEEDS_EDIT' | 'REJECTED';
    satisfied: string[];
    issues: string[];
    note: string;
    by: string;
    at: string;
  }
  const videoFeedbacks: Record<string, VideoFeedbackRec[]> = {
    'job-p-af1-remake-v1': [
      {
        id: 'fb-seed-1',
        jobId: 'job-p-af1-remake-v1',
        projectId: 'p-af1-remake',
        versionNo: 1,
        status: 'USABLE',
        satisfied: ['前3秒钩子吸睛', '商品外观还原准'],
        issues: [],
        note: '客户确认可直接投放双12千川主力户，建议后续再出一版办公室场景。',
        by: 'Nike 品牌对接人',
        at: '2026-12-11T16:30:00',
      },
    ],
  };

  interface VersionRec {
    id: string;
    no: number;
    jobNo: number;
    status: string;
    message: string;
    progress: number;
    submitted: boolean;
    hasOutput: boolean;
    exportState?: 'NONE' | 'EXPORTED' | 'ARCHIVED';
    publishedToAssetLib?: boolean;
    publishedAt?: string | null;
    publishedBy?: string | null;
    createdAt: string;
    updatedAt: string;
    ratio: string;
    resolution: string;
    duration: number;
    note: string;
    basedOn: string | null;
    carriedReasons: string[];
    segments: { key: string; title: string; text: string }[];
    compiledPrompt?: string;
    appliedKnowledgeNames?: string[];
    guardWarnings?: string[];
    verdict: { rating: 'GOOD' | 'BAD' | null; reason: string; use: 'USABLE' | 'DISCARDED' | null; revision: number; by: string; at: string } | null;
  }
  const projectVersions: Record<string, VersionRec[]> = {};
  const projectFlowState: Record<string, {
    shots?: { id: string; start: number; end: number; origCamera: string; origVisual: string; origLines: string[]; camera: string; visual: string; lines: string[]; task: string }[];
    directions?: { id: string; selected: boolean; title: string; hook: string; why: string; confirmed: boolean; shots: { id: string; start: number; end: number; origCamera: string; origVisual: string; origLines: string[]; camera: string; visual: string; lines: string[]; task: string }[] }[];
    storyMessages?: { id: string; seq: number; role: 'user' | 'assistant'; content: string; scriptRevision: number; changes: string[]; by: string; createdAt: string; suggestions?: string[] }[];
    storyScriptTitle?: string;
    storyLogline?: string;
  }> = {};

  // ---------- Sub-Teams & Cross-Team Video Visibility (Default Isolated) ----------
  const subTeams: SubTeamRec[] = [
    {
      id: 'st-nike-men',
      clientId: 'c-nike',
      name: '男鞋大促组',
      description: '负责 Nike 男鞋双十二大促、鞋靴爆款复刻与千川测投成片。',
      leadUsername: 'linxiao',
      memberUsernames: [TEST_USER, 'linxiao', 'zhouyi'],
      createdAt: '2026-11-22T09:00:00',
      updatedAt: '2026-12-12T11:00:00',
    },
    {
      id: 'st-nike-apparel',
      clientId: 'c-nike',
      name: '服饰内容组',
      description: '负责秋冬羽绒服、通勤外套穿搭种草与品牌自然流短视频。',
      leadUsername: 'kaitlyn',
      memberUsernames: [TEST_USER, 'kaitlyn'],
      createdAt: '2026-11-25T10:30:00',
      updatedAt: '2026-12-10T16:20:00',
    },
    {
      id: 'st-nike-drama',
      clientId: 'c-nike',
      name: '短剧投放组',
      description: '负责剧情反转带货短剧策划、脚本测试与高转化素材放量。',
      leadUsername: 'zhouyi',
      memberUsernames: [TEST_USER, 'zhouyi'],
      createdAt: '2026-12-01T14:00:00',
      updatedAt: '2026-12-11T18:10:00',
    },
    {
      id: 'st-ur-main',
      clientId: 'c-ur',
      name: '女装大促组',
      description: '负责 UR 都市女装双十二及新品上新全案视频制作。',
      leadUsername: TEST_USER,
      memberUsernames: [TEST_USER],
      createdAt: '2026-11-26T09:00:00',
      updatedAt: '2026-12-11T10:00:00',
    },
  ];

  // 默认团队间隔离：未配置对子的两个分团队互不可见对方的活动项目与未归入公共库的成片
  const subTeamVisibilityPairs: Record<string, string[]> = {
    'c-nike': [],
    'c-ur': [],
  };

  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const parsePairs = (cid: string): [string, string][] =>
    (subTeamVisibilityPairs[cid] ?? [])
      .map((k) => k.split('|'))
      .filter((p): p is [string, string] => p.length === 2 && p[0] !== p[1]);

  const getOwnSubTeamIds = (acc: MemberAccount, cid: string): Set<string> =>
    new Set(subTeams.filter((t) => t.clientId === cid && t.memberUsernames.includes(acc.username)).map((t) => t.id));

  const getVisibleSubTeamIds = (acc: MemberAccount, cid: string): 'ALL' | Set<string> => {
    if (acc.role === 'ADMIN') return 'ALL';
    const own = getOwnSubTeamIds(acc, cid);
    const visible = new Set<string>(own);
    for (const [a, b] of parsePairs(cid)) {
      if (own.has(a)) visible.add(b);
      if (own.has(b)) visible.add(a);
    }
    return visible;
  };

  const canViewSubTeam = (acc: MemberAccount | null, cid: string, subTeamId?: string | null): boolean => {
    if (!acc) return false;
    if (acc.role === 'ADMIN') return true;
    if (!subTeamId) return true;
    const vis = getVisibleSubTeamIds(acc, cid);
    return vis === 'ALL' || vis.has(subTeamId);
  };

  const canEditSubTeamScope = (acc: MemberAccount | null, cid: string, subTeamId?: string | null): boolean => {
    if (!acc || acc.status === 'DISABLED' || acc.role === 'VIEWER') return false;
    if (acc.role === 'ADMIN') return true;
    if (!subTeamId) return true;
    return getOwnSubTeamIds(acc, cid).has(subTeamId);
  };

  const subTeamNameOf = (cid: string, subTeamId?: string | null) =>
    subTeamId ? (subTeams.find((t) => t.clientId === cid && t.id === subTeamId)?.name ?? null) : null;

  // ---------- Activity Campaigns (活动项目容器) ----------
  const campaigns: CampaignRec[] = [
    {
      id: 'camp-nike-d12-men',
      clientId: 'c-nike',
      name: 'Nike 男鞋双十二大促项目',
      status: 'ACTIVE',
      period: '2026.12.01 – 2026.12.15',
      description: '围绕双十二男鞋爆量节点，集中引入 AF1 与 AJ1 Low 双主力鞋款 SKU，并行产出复刻、简易与专业多模式投放视频。',
      subTeamId: 'st-nike-men',
      productAnchorIds: ['a-af1-1', 'a-aj1-1'],
      createdBy: TEST_USER,
      createdByName: '瑟提',
      createdAt: '2026-12-01T09:00:00',
      updatedAt: '2026-12-13T10:15:00',
    },
    {
      id: 'camp-nike-winter-apparel',
      clientId: 'c-nike',
      name: 'Nike 秋冬羽绒服保暖上新',
      status: 'ACTIVE',
      period: '2026.12.05 – 2026.12.31',
      description: '针对冬季通勤防寒节点，引入轻量羽绒服与通勤鞋款搭配 SKU，通过反转短剧与穿搭实测沉淀本活动专属成片。',
      subTeamId: 'st-nike-apparel',
      productAnchorIds: ['a-down-1', 'a-af1-1'],
      createdBy: 'kaitlyn',
      createdByName: '凯特琳',
      createdAt: '2026-12-05T10:00:00',
      updatedAt: '2026-12-12T17:45:00',
    },
    {
      id: 'camp-ur-d12',
      clientId: 'c-ur',
      name: 'UR 双十二羊毛大衣爆量企划',
      status: 'ACTIVE',
      period: '2026.12.01 – 2026.12.18',
      description: '双十二都市女装主推羊毛大衣活动项目，集中管理多风格千川与自然流视频成片。',
      subTeamId: 'st-ur-main',
      productAnchorIds: ['a-ur-1'],
      createdBy: TEST_USER,
      createdByName: '瑟提',
      createdAt: '2026-12-01T10:00:00',
      updatedAt: '2026-12-12T15:30:00',
    },
  ];

  const projectFolders: Record<string, FolderRec[]> = {
    'c-nike': [
      { id: 'f-winter', name: '秋冬服饰', parentId: null },
      { id: 'f-d12', name: '双12爆款', parentId: null },
    ],
    'c-ur': [{ id: 'f-ur-d12', name: '双12大促', parentId: null }],
  };

  const projects: ProjectRec[] = [
    {
      id: 'p-af1-remake',
      clientId: 'c-nike',
      campaignId: 'camp-nike-d12-men',
      subTeamId: 'st-nike-men',
      name: 'Nike Air Force 1 · 一鞋三穿',
      revision: 4,
      mode: 'REMAKE',
      pinned: true,
      flow: true,
      legacyPath: '/studio/p-af1-remake',
      folderId: 'f-winter',
      productAnchorId: 'a-af1-1',
      referenceAssetId: 'a-ref-1',
      ratio: '9:16',
      resolution: '1080p',
      duration: 20,
      videoFamily: 'seedance-2.5',
      closing: 'CTA',
      status: 'DELIVERED',
      storyboardConfirmed: true,
      storyboardSaved: true,
      updatedAt: '2026-12-10T14:22:00',
      createdAt: '2026-12-08T10:00:00',
      creator: TEST_USER,
      creatorName: '瑟提',
      settings: {
        ratio: '9:16',
        resolution: '1080p',
        personaId: 'per-1',
        personaName: '城市通勤白领',
        approach: '保留原片三段转场节奏，将主体替换为 AF1 纯白款并突出暴走缓震卖点',
        facts: '内置 Air 气垫，微厚底显腿长，双12到手 ¥599',
        duration: 20,
      },
    },
    {
      id: 'p-aj1-simple',
      clientId: 'c-nike',
      campaignId: 'camp-nike-d12-men',
      subTeamId: 'st-nike-men',
      name: 'Nike Air Jordan 1 Low · 简易',
      revision: 2,
      mode: 'ONE_CLICK',
      pinned: false,
      flow: true,
      legacyPath: '/studio/p-aj1-simple',
      folderId: 'f-d12',
      productAnchorId: 'a-aj1-1',
      referenceAssetId: null,
      ratio: '9:16',
      resolution: '1080p',
      duration: 15,
      videoFamily: 'seedance-2.5',
      closing: 'AI',
      status: 'REVIEW',
      storyboardConfirmed: true,
      storyboardSaved: true,
      updatedAt: '2026-12-13T10:15:00',
      createdAt: '2026-12-12T16:20:00',
      creator: 'linxiao',
      creatorName: '林晓',
      settings: {
        ratio: '9:16',
        resolution: '1080p',
        personaId: 'per-2',
        personaName: '街头穿搭爱好者',
        approach: '开场脚部特写切入，3秒内对比普通板鞋比例差异',
        facts: '经典黑白熊猫配色，低帮显脚踝',
        duration: 15,
        oneClick: {
          personaName: '街头穿搭爱好者',
          duration: 15,
          src: 'idea',
          copy: '',
          creative: '突出秋冬街头穿搭不沉闷的视觉对比',
          people: '年轻男女出镜',
          voice: '干脆女声口播',
          tempo: '快节奏卡点',
          look: '真人口播 + 上脚实拍',
        },
      },
    },
    {
      id: 'p-af1-simple-1',
      clientId: 'c-nike',
      campaignId: 'camp-nike-d12-men',
      subTeamId: 'st-nike-men',
      name: "Nike Air Force 1 '07 · 专业实测",
      revision: 1,
      mode: 'FRAMEWORK',
      pinned: false,
      flow: true,
      legacyPath: '/studio/p-af1-simple-1',
      folderId: 'f-winter',
      productAnchorId: 'a-af1-1',
      referenceAssetId: null,
      ratio: '9:16',
      resolution: '720p',
      duration: 15,
      videoFamily: 'happy-wan',
      closing: 'CTA',
      status: 'SCRIPT_READY',
      storyboardConfirmed: false,
      storyboardSaved: true,
      updatedAt: '2026-12-13T09:40:00',
      createdAt: '2026-12-13T09:00:00',
      creator: TEST_USER,
      creatorName: '瑟提',
      settings: {
        ratio: '9:16',
        resolution: '720p',
        personaId: 'per-1',
        personaName: '城市通勤白领',
        approach: '泼水测试+暴走测试直观展示',
        facts: '头层皮革防泼水，内置 Air 气垫',
        duration: 15,
      },
    },
    {
      id: 'p-af1-simple-2',
      clientId: 'c-nike',
      campaignId: 'camp-nike-d12-men',
      subTeamId: 'st-nike-men',
      name: "Nike Air Force 1 '07 · 双12倒计时",
      revision: 1,
      mode: 'ONE_CLICK',
      pinned: false,
      flow: true,
      legacyPath: '/studio/p-af1-simple-2',
      folderId: 'f-d12',
      productAnchorId: 'a-af1-1',
      referenceAssetId: null,
      ratio: '9:16',
      resolution: '1080p',
      duration: 15,
      videoFamily: 'seedance-2.5',
      closing: 'AI',
      status: 'DRAFT',
      storyboardConfirmed: false,
      storyboardSaved: false,
      updatedAt: '2026-12-13T08:12:00',
      createdAt: '2026-12-13T08:00:00',
      creator: 'linxiao',
      creatorName: '林晓',
      settings: {
        ratio: '9:16',
        resolution: '1080p',
        personaId: 'per-1',
        personaName: '城市通勤白领',
        approach: '',
        facts: '',
        duration: 15,
      },
    },
    {
      id: 'p-down-story',
      clientId: 'c-nike',
      campaignId: 'camp-nike-winter-apparel',
      subTeamId: 'st-nike-apparel',
      name: 'Therma-FIT 羽绒服 · 初雪反转短剧',
      revision: 2,
      mode: 'STORY',
      pinned: false,
      flow: true,
      legacyPath: '/studio/p-down-story',
      folderId: 'f-winter',
      productAnchorId: 'a-down-1',
      referenceAssetId: 'a-ref-2',
      ratio: '9:16',
      resolution: '1080p',
      duration: 30,
      videoFamily: 'seedance-2.5',
      closing: 'CTA',
      status: 'REVIEW',
      storyboardConfirmed: true,
      storyboardSaved: true,
      updatedAt: '2026-12-12T17:45:00',
      createdAt: '2026-12-09T11:10:00',
      creator: 'kaitlyn',
      creatorName: '凯特琳',
      settings: {
        ratio: '9:16',
        resolution: '1080p',
        personaId: 'per-1',
        personaName: '城市通勤白领',
        approach: '闺蜜吐槽反转，轻量羽绒服反杀传统厚棉服',
        facts: 'Therma-FIT 轻量锁温，防泼水',
        duration: 30,
      },
    },
    {
      id: 'p-ur-pro',
      clientId: 'c-ur',
      campaignId: 'camp-ur-d12',
      subTeamId: 'st-ur-main',
      name: 'UR 羊毛大衣 · 双12千川爆量企划',
      revision: 1,
      mode: 'FRAMEWORK',
      pinned: true,
      flow: true,
      legacyPath: '/studio/p-ur-pro',
      folderId: 'f-ur-d12',
      productAnchorId: 'a-ur-1',
      referenceAssetId: null,
      ratio: '9:16',
      resolution: '1080p',
      duration: 20,
      videoFamily: 'seedance-2.5',
      closing: 'CTA',
      status: 'SCRIPT_READY',
      storyboardConfirmed: false,
      storyboardSaved: true,
      updatedAt: '2026-12-12T15:30:00',
      createdAt: '2026-12-11T10:00:00',
      creator: TEST_USER,
      creatorName: '瑟提',
      settings: {
        ratio: '9:16',
        resolution: '1080p',
        personaId: '',
        personaName: '都市轻熟女性',
        approach: '收腰显瘦对比开场',
        facts: '高支羊毛混纺，立体收腰剪裁',
        duration: 20,
      },
    },
  ];

  const favorites: Record<string, string[]> = {
    'c-nike': ['a-af1-1', 'a-model-lin'],
    'c-ur': ['a-ur-1'],
  };

  const guardWords: Record<string, { id: string; word: string; kind: 'PLATFORM' | 'BRAND' | 'USER'; note: string; createdBy: string; createdAt: string }[]> = {
    'c-nike': [
      { id: 'gw-1', word: '全网最低', kind: 'PLATFORM', note: '千川极限词红线', createdBy: '瑟提', createdAt: '2026-12-01T10:00:00' },
      { id: 'gw-2', word: 'Adidas / 阿迪达斯', kind: 'BRAND', note: '竞品防串牌词', createdBy: '林晓', createdAt: '2026-12-03T14:20:00' },
      { id: 'gw-3', word: '增高5厘米', kind: 'USER', note: '未实测功能承诺禁用', createdBy: '瑟提', createdAt: '2026-12-06T09:15:00' },
    ],
    'c-ur': [{ id: 'gw-u1', word: '第一大牌', kind: 'PLATFORM', note: '广告法禁用词', createdBy: '瑟提', createdAt: '2026-12-02T11:00:00' }],
  };

  const presets: Record<string, { id: string; name: string; kind: string; content: string; enabled: boolean; category: string; level: string; recalls: number; updatedAt: string }[]> = {
    'c-nike': [
      { id: 'pr-1', name: '前 3 秒黄金完播法则', kind: 'RULE', content: '前 3 秒必须出现商品主视觉或强冲突动作，字幕字数不超过 12 字。', enabled: true, category: 'ALGO', level: 'MUST', recalls: 24, updatedAt: '2026-12-10T10:00:00' },
      { id: 'pr-2', name: 'Nike 品牌视觉口径', kind: 'RULE', content: '镜头语言保持利落、自然光质感，不出现低质大红促销贴片。', enabled: true, category: 'BRAND', level: 'MUST', recalls: 19, updatedAt: '2026-12-08T14:20:00' },
      { id: 'pr-3', name: '双12 行动引导话术', kind: 'RULE', content: '尾帧口播使用「点左下角小黄车查看尺码与现货库存」，避免催单压迫感。', enabled: true, category: 'OPS', level: 'ON', recalls: 11, updatedAt: '2026-12-11T09:15:00' },
    ],
    'c-ur': [],
  };

  const memes: Record<
    string,
    {
      id: string;
      name: string;
      meaning: string;
      fit: string;
      tags: string[];
      revision: number;
      createdBy: string;
      updatedAt: string;
      heat?: number;
      trendPct?: number;
    }[]
  > = {
    'c-nike': [
      {
        id: 'm-1',
        name: '早八人续命穿搭',
        meaning: '强调 30 秒出门不用思考搭配的懒人神鞋/外套场景',
        fit: '适合一鞋三穿、羽绒服通勤开场钩子与短剧职场对话',
        tags: ['通勤', '一鞋三穿', '鞋子'],
        revision: 1,
        createdBy: '林晓',
        updatedAt: '2026-12-12T10:30:00',
        heat: 960000,
        trendPct: 42,
      },
      {
        id: 'm-2',
        name: '今年第一场雪怎么穿',
        meaning: '初雪氛围对比“别人冻发抖 vs 我轻装上阵”',
        fit: '适合冬季羽绒服、加绒卫衣与保暖鞋款的降温情绪转化',
        tags: ['季节热点', '羽绒服', '短剧'],
        revision: 1,
        createdBy: '瑟提',
        updatedAt: '2026-12-11T15:20:00',
        heat: 830000,
        trendPct: 28,
      },
      {
        id: 'm-3',
        name: '反向消费只买耐穿的',
        meaning: '用实测耐磨、防泼水打消犹豫，强调一双穿三年',
        fit: '适合材质细节特写、实测口播与高客单理性人群转化',
        tags: ['消费趋势', '实测', '鞋服'],
        revision: 1,
        createdBy: '周一',
        updatedAt: '2026-12-10T11:40:00',
        heat: 680000,
        trendPct: 19,
      },
    ],
    'c-ur': [
      {
        id: 'm-u1',
        name: '松弛感冬日大衣',
        meaning: '不费力的法式通勤氛围，一镜转场走出门气场',
        fit: '适合羊毛大衣上身走秀与办公室换装场景',
        tags: ['通勤', '大衣', '松弛感'],
        revision: 1,
        createdBy: '瑟提',
        updatedAt: '2026-12-11T09:00:00',
        heat: 520000,
        trendPct: 24,
      },
    ],
  };

  const hotPicks: Record<
    string,
    { id: string; title: string; source: string; heat: number; duration: number; category: string; coverId: string | null; sample: boolean }[]
  > = {
    'c-nike': [
      { id: 'hp-1', title: '早八通勤一鞋三穿转场（白鞋百搭痛点）', source: '抖音·鞋服热榜', heat: 1284000, duration: 18, category: '板鞋/休闲鞋', coverId: 'a-af1-1', sample: true },
      { id: 'hp-2', title: '零下降温对比开场：笨重棉服 vs 轻暖羽绒', source: '蝉妈妈·服饰榜', heat: 946000, duration: 22, category: '羽绒服', coverId: 'a-down-1', sample: true },
      { id: 'hp-3', title: '鞋柜里穿了三年还在穿的一双鞋（反向消费）', source: '抖音·千川爆量', heat: 782000, duration: 15, category: '板鞋/休闲鞋', coverId: 'a-aj1-1', sample: true },
      { id: 'hp-4', title: '15秒沉浸式开箱+脚感上脚实测', source: '巨量算数·鞋靴', heat: 635000, duration: 15, category: '运动鞋', coverId: 'a-af1-2', sample: true },
    ],
    'c-ur': [
      { id: 'hp-u1', title: '法式羊毛大衣 3 秒显瘦收腰对比', source: '抖音·女装热榜', heat: 892000, duration: 20, category: '毛呢大衣', coverId: 'a-ur-1', sample: true },
    ],
  };

  const kbDocs: Record<string, { id: string; name: string; sizeBytes: number; content: string; by: string; at: string }[]> = {
    'c-nike': [
      {
        id: 'kd-1',
        name: 'Nike 2026秋冬鞋服品牌手册.md',
        sizeBytes: 1840,
        content: '品牌色调保持黑白灰与低饱和自然光；Logo 安全区不得被促销角标遮挡；鞋靴特写机位优先 45° 俯拍与地面平拍。',
        by: '瑟提',
        at: '2026-12-05T10:20:00',
      },
      {
        id: 'kd-2',
        name: 'Air Force 1 & AJ1 核心参数表.txt',
        sizeBytes: 1260,
        content: 'Air Force 1 07 (CW2288-111)：头层牛皮+合成革鞋面，内置 Air 缓震气垫，单只重量约 430g，标准尺码。',
        by: '林晓',
        at: '2026-12-06T14:10:00',
      },
      {
        id: 'kd-3',
        name: '巨量千川服饰鞋包审核规范（2026）.md',
        sizeBytes: 2420,
        content: '严禁使用“全网最低”“第一”“绝对增高X厘米”等绝对化与未实测功效承诺用语；AI 人物画面需合规标注。',
        by: '周一',
        at: '2026-12-09T16:45:00',
      },
    ],
    'c-ur': [],
  };

  const kbQaLogs: Record<string, { id: string; question: string; answer: string; hits: number; elapsedMs: number; by: string; at: string }[]> = {
    'c-nike': [
      {
        id: 'qa-1',
        question: 'Air Force 1 可以写显高 4cm 吗？',
        answer: '不建议写具体增高厘米数。品牌口径和千川审核规范限制未实测功效承诺，建议改为「微厚底轮廓，视觉拉长腿部比例」。',
        hits: 2,
        elapsedMs: 14,
        by: '林晓',
        at: '2026-12-12T15:10:00',
      },
    ],
    'c-ur': [],
  };

  const kbApiKeys: Record<string, { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string | null }[]> = {
    'c-nike': [
      { id: 'ak-1', name: '飞书多维表格同步 Key', prefix: 'gy_live_8f3a', createdAt: '2026-12-01T10:00:00', lastUsedAt: '2026-12-13T08:40:00' },
    ],
    'c-ur': [],
  };

  interface UsageRecordRec {
    id: string;
    kind: string;
    label: string;
    points: number;
    status: 'FROZEN' | 'COMMITTED' | 'REFUNDED';
    note: string;
    refId: string;
    by: string;
    at: string;
  }

  interface ChannelRechargeRec {
    id: string;
    channelName: string;
    salesOwner: string;
    deltaPoints: number;
    note: string;
    by: string;
    at: string;
  }

  const UNIFIED_POINT_COST = 1;
  const BILLING_PRICING = [
    { kind: 'ASSISTANT', label: '数据助手问答', points: UNIFIED_POINT_COST, mode: 'UNIFIED_1PT' },
    { kind: 'KNOWLEDGE_QA', label: '知识库 AI 问答', points: UNIFIED_POINT_COST, mode: 'UNIFIED_1PT' },
    { kind: 'ANALYSIS', label: '商品多维识图', points: UNIFIED_POINT_COST, mode: 'UNIFIED_1PT' },
    { kind: 'STORYBOARD', label: '参考视频拆镜', points: UNIFIED_POINT_COST, mode: 'UNIFIED_1PT' },
    { kind: 'SCRIPT', label: '营销脚本与方向', points: UNIFIED_POINT_COST, mode: 'UNIFIED_1PT' },
    { kind: 'STORY', label: '短剧剧本与分镜', points: UNIFIED_POINT_COST, mode: 'UNIFIED_1PT' },
    { kind: 'VIDEO', label: 'AI 视频生成', points: UNIFIED_POINT_COST, mode: 'UNIFIED_1PT' },
  ];

  const billingState: Record<
    string,
    { quota: number; freeConfirmLimit: number; records: UsageRecordRec[]; recharges: ChannelRechargeRec[] }
  > = {
    'c-nike': {
      quota: 500,
      freeConfirmLimit: 50,
      records: [
        { id: 'ur-1', kind: 'VIDEO', label: 'Nike Air Force 1 · 一鞋三穿 · 第 2 版（1080p 20s）', points: 1, status: 'COMMITTED', note: '', refId: 'job-p-af1-remake-v1', by: '瑟提', at: '2026-12-13T10:12:00' },
        { id: 'ur-2', kind: 'ANALYSIS', label: "商品多维识图 · Nike Air Force 1 '07", points: 1, status: 'COMMITTED', note: '', refId: 'ana-af1', by: '林晓', at: '2026-12-12T18:35:00' },
        { id: 'ur-3', kind: 'KNOWLEDGE_QA', label: '知识库 AI 问答 · 增高口径校验', points: 1, status: 'COMMITTED', note: '', refId: 'qa-1', by: '林晓', at: '2026-12-12T15:10:00' },
        { id: 'ur-4', kind: 'VIDEO', label: 'Nike Air Jordan 1 Low · 简易 · 第 1 版（通道超时）', points: 1, status: 'REFUNDED', note: '视频通道超时失败自动退分', refId: 'job-failed-demo', by: '瑟提', at: '2026-12-12T14:20:00' },
      ],
      recharges: [
        { id: 'rc-1', channelName: '华东 DP 代理渠道', salesOwner: '瑟提', deltaPoints: 500, note: '双12 大促首批测试与投放积分包', by: '瑟提', at: '2026-12-01T09:00:00' },
      ],
    },
    'c-ur': {
      quota: 300,
      freeConfirmLimit: 30,
      records: [
        { id: 'ur-u1', kind: 'ANALYSIS', label: '商品多维识图 · UR 法式收腰羊毛大衣', points: 1, status: 'COMMITTED', note: '', refId: 'ana-ur1', by: '瑟提', at: '2026-12-11T11:00:00' },
      ],
      recharges: [
        { id: 'rc-u1', channelName: '官方直客', salesOwner: '林晓', deltaPoints: 300, note: '新客户开通初始化积分额度', by: '瑟提', at: '2026-12-01T10:00:00' },
      ],
    },
  };

  const ensureBilling = (cid: string) => {
    if (!billingState[cid]) {
      billingState[cid] = { quota: 500, freeConfirmLimit: 50, records: [], recharges: [] };
    }
    return billingState[cid];
  };

  const billingBalance = (cid: string) => {
    const b = ensureBilling(cid);
    const used = b.records.filter((r) => r.status === 'COMMITTED').reduce((s, r) => s + r.points, 0);
    const frozen = b.records.filter((r) => r.status === 'FROZEN').reduce((s, r) => s + r.points, 0);
    return { quota: b.quota, used, frozen, available: Math.max(0, b.quota - used - frozen) };
  };

  const chargePoints = (
    cid: string,
    kind: string,
    label: string,
    points = UNIFIED_POINT_COST,
    status: 'COMMITTED' | 'FROZEN' = 'COMMITTED',
    refId = `ref-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
  ): { ok: true; refId: string } | { ok: false; message: string } => {
    const b = ensureBilling(cid);
    const bal = billingBalance(cid);
    if (bal.available < points) {
      return {
        ok: false,
        message: `当前客户空间积分不足（剩余 ${bal.available} 积分，本次需 ${points} 积分），请联系管理员补充额度`,
      };
    }
    b.records.unshift({
      id: `ur-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      kind,
      label: label.slice(0, 180),
      points,
      status,
      note: '',
      refId,
      by: currentUser.displayName,
      at: nowIso(),
    });
    const acc = getActiveAccount();
    if (acc) acc.pointsWeek += points;
    return { ok: true, refId };
  };

  const refundPoints = (cid: string, refId: string, reason: string) => {
    const b = ensureBilling(cid);
    const rec = b.records.find((r) => r.refId === refId && (r.status === 'FROZEN' || r.status === 'COMMITTED'));
    if (rec) {
      rec.status = 'REFUNDED';
      rec.note = reason;
      const acc = accountsStore.find((a) => a.displayName === rec.by);
      if (acc) acc.pointsWeek = Math.max(0, acc.pointsWeek - rec.points);
    }
  };

  const accounts: Record<string, { id: string; name: string; advertiserId: string; status: 'ACTIVE' | 'PAUSED' | 'DELETED'; clientId: string; clientName: string; createdAt: string; createdBy: string; revision: number }[]> = {
    'c-nike': [
      { id: 'acc-1', name: 'Nike 华东千川主力户 01', advertiserId: '178492019384', status: 'ACTIVE', clientId: 'c-nike', clientName: 'Nike 鞋服组', createdAt: '2026-11-20T09:00:00', createdBy: '瑟提', revision: 1 },
      { id: 'acc-2', name: 'Nike 双12 测品户 02', advertiserId: '178492019512', status: 'ACTIVE', clientId: 'c-nike', clientName: 'Nike 鞋服组', createdAt: '2026-12-01T10:00:00', createdBy: '瑟提', revision: 1 },
    ],
    'c-ur': [],
  };

  const productCardFor = (anchorId: string) => {
    const a = assets.find((x) => x.id === anchorId) ?? assets[0];
    const groupId = String(a?.metadata?.productGroupId || a?.metadata?.groupId || a?.id || 'g-af1');
    const groupAssets = assets.filter((x) => String(x.metadata?.productGroupId || x.metadata?.groupId || x.id) === groupId);
    const coverId = String(groupAssets.find((x) => x.metadata?.coverAssetId)?.metadata?.coverAssetId || a?.id || 'a-af1-1');
    return {
      anchorId: a?.id ?? 'a-af1-1',
      groupId,
      name: String(a?.metadata?.productName || a?.name || "Nike Air Force 1 '07"),
      sku: a?.sku ?? 'CW2288-111',
      coverId,
      imageIds: groupAssets.map((x) => x.id),
    };
  };

  const ensureVersionsFor = (p: ProjectRec): VersionRec[] => {
    if (!projectVersions[p.id]) {
      if (p.status === 'DELIVERED' || p.status === 'REVIEW') {
        const isSeedPublic = p.id === 'p-af1-remake';
        projectVersions[p.id] = [
          {
            id: `job-${p.id}-v1`,
            no: 1,
            jobNo: 1,
            status: 'SUCCEEDED',
            message: '出片完成',
            progress: 100,
            submitted: true,
            hasOutput: true,
            exportState: p.status === 'DELIVERED' ? 'EXPORTED' : 'NONE',
            publishedToAssetLib: isSeedPublic,
            publishedAt: isSeedPublic ? '2026-12-11T16:35:00' : null,
            publishedBy: isSeedPublic ? '瑟提' : null,
            createdAt: p.updatedAt,
            updatedAt: p.updatedAt,
            ratio: p.ratio,
            resolution: p.resolution,
            duration: p.duration,
            note: p.id === 'p-down-story' ? '初雪反转短剧首版成片' : '首版千川测试素材',
            basedOn: null,
            carriedReasons: [],
            segments: [
              { key: 'hook', title: '第 1 镜 · 前 3 秒钩子（0–4s）', text: '脚部近景踩进水洼，水珠从纯白鞋面滚落，字幕：通勤暴走 1 万步不累脚' },
              { key: 'body', title: '第 2 镜 · 核心卖点证明（4–12s）', text: '一鞋三穿快速转场：牛仔裤、西装裤、运动卫裤三套通勤穿搭无缝切换' },
              { key: 'cta', title: '第 3 镜 · 尾帧行动引导（12–20s）', text: '双12 现货直发，点左下角小黄车查看你的黄金码数' },
            ],
            verdict:
              p.status === 'DELIVERED'
                ? { rating: 'GOOD', reason: '前3秒吸睛，尺码和商品纹理清晰', use: 'USABLE', revision: 1, by: '瑟提', at: p.updatedAt }
                : null,
          },
        ];
      } else {
        projectVersions[p.id] = [];
      }
    }
    return projectVersions[p.id];
  };

  const resolveProjectSubTeamId = (p: ProjectRec): string | null => {
    if (p.subTeamId) return p.subTeamId;
    if (p.campaignId) {
      const c = campaigns.find((x) => x.id === p.campaignId);
      if (c?.subTeamId) return c.subTeamId;
    }
    return null;
  };

  const projectItemFor = (p: ProjectRec) => {
    const refAsset = p.referenceAssetId ? assets.find((x) => x.id === p.referenceAssetId) : null;
    const vs = ensureVersionsFor(p);
    const usable = vs.filter((v) => v.verdict?.use === 'USABLE').length;
    const unreviewed = vs.filter((v) => v.hasOutput && !v.verdict).length;
    const camp = p.campaignId ? campaigns.find((c) => c.id === p.campaignId) : null;
    const stId = resolveProjectSubTeamId(p);
    return {
      id: p.id,
      name: p.name,
      revision: p.revision,
      mode: p.mode,
      pinned: p.pinned,
      flow: p.flow,
      legacyPath: p.legacyPath,
      folderId: p.folderId,
      campaignId: camp?.id ?? null,
      campaignName: camp?.name ?? null,
      subTeamId: stId,
      subTeamName: subTeamNameOf(p.clientId, stId),
      product: productCardFor(p.productAnchorId),
      reference: refAsset ? { assetId: refAsset.id, name: refAsset.name } : null,
      ratio: p.ratio,
      resolution: p.resolution,
      duration: p.duration,
      status: p.status,
      storyboardConfirmed: p.storyboardConfirmed,
      storyboardSaved: p.storyboardSaved,
      plan: p.mode === 'FRAMEWORK' || p.mode === 'ONE_CLICK' ? { directions: 2, selected: 1, boardsConfirmed: p.storyboardConfirmed ? 1 : 0 } : undefined,
      story: p.mode === 'STORY' ? { scriptSaved: true, scriptConfirmed: true, boardSaved: true, boardConfirmed: p.storyboardConfirmed } : undefined,
      versions: {
        count: vs.length,
        running: 0,
        unreviewed,
        usable,
        published: vs.filter((v) => !!v.publishedToAssetLib).length,
        latestStatus: usable > 0 ? 'DELIVERED' : vs.length > 0 ? 'REVIEW' : null,
      },
      updatedAt: p.updatedAt,
      createdAt: p.createdAt,
      creator: p.creator,
      creatorName: p.creatorName,
    };
  };

  const buildVersionsFor = (p: ProjectRec) => ensureVersionsFor(p);

  // ---------- Auth & System ----------
  router.get('/auth/csrf', (_req, res) => {
    res.json({ token: 'live-local-csrf-token', headerName: 'X-CSRF-TOKEN' });
  });

  router.get('/auth/me', (_req, res) => {
    const acc = getActiveAccount();
    if (!acc) {
      res.status(204).end();
      return;
    }
    if (acc.status === 'DISABLED') {
      res.status(401).json({ message: '这个账号已停用，请联系管理员' });
      return;
    }
    res.json(toMe(acc));
  });

  router.post('/auth/login', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const key = `${req.ip || 'local'}|${username.toLowerCase()}`;
    const now = Date.now();
    const cutoff = now - 5 * 60_000;
    const prev = (loginFailures.get(key) ?? []).filter((t) => t >= cutoff);
    if (prev.length >= 10) {
      res.status(429).json({ message: '登录尝试过于频繁，请 5 分钟后再试' });
      return;
    }
    const acc = accountsStore.find((a) => a.username.toLowerCase() === username.toLowerCase());
    if (!acc || !verifyPassword(password, acc.passwordHash)) {
      prev.push(now);
      loginFailures.set(key, prev);
      res.status(401).json({ message: '账号或密码错误' });
      return;
    }
    if (acc.status === 'DISABLED') {
      res.status(401).json({ message: '这个账号已停用，请联系管理员' });
      return;
    }
    loginFailures.delete(key);
    activeUsername = acc.username;
    acc.lastLoginAt = nowIso();
    if (acc.status === 'PENDING') acc.status = 'ACTIVE';
    res.json({ username: acc.username });
  });

  router.post('/auth/register', (_req, res) => {
    if (!ALLOW_PUBLIC_REGISTER) {
      res.status(403).json({ message: '当前未开放公开注册，请联系管理员在「团队管理」中开通账号' });
      return;
    }
    res.status(403).json({ message: '请通过管理员开通账号' });
  });

  router.post('/auth/logout', (_req, res) => {
    activeUsername = null;
    res.status(204).end();
  });

  router.get('/system', (_req, res) => {
    res.json({
      aiMode: 'openai',
      videoEnabled: true,
      videoProviderConnected: true,
      videoModel: 'Seedance 2.5 / Happy Wan',
      localExport: 'FFmpeg / MP4 + SRT',
      aiEnabled: true,
      analysisEnabled: true,
    });
  });

  // ---------- Auth, Multi-Tenant & RBAC Guard for all protected endpoints ----------
  router.use((req, res, next) => {
    if (req.path.startsWith('/auth/') || req.path === '/system') return next();
    const acc = getActiveAccount();
    if (!acc) {
      res.status(401).json({ message: '请先登录' });
      return;
    }
    if (acc.status === 'DISABLED') {
      res.status(403).json({ message: '这个账号已停用，请联系管理员' });
      return;
    }
    const m = /^\/clients\/([^/]+)(?:\/(.*))?$/.exec(req.path);
    if (m) {
      const cid = decodeURIComponent(m[1]);
      const rest = m[2] || '';
      if (!canAccessClient(acc, cid)) {
        res.status(404).json({ message: '客户不存在或无权访问' });
        return;
      }
      const denied = checkRoleDenial(acc.role, req.method, rest);
      if (denied) {
        res.status(403).json({ message: denied });
        return;
      }
    }
    next();
  });

  // ---------- Clients ----------
  router.get('/clients', (_req, res) => {
    const acc = getActiveAccount();
    if (!acc) return res.status(401).json({ message: '请先登录' });
    const visible = acc.role === 'ADMIN' || acc.allClients ? clients : clients.filter((c) => acc.clientIds.includes(c.id));
    res.json(visible);
  });

  router.post('/clients', (req, res) => {
    const acc = getActiveAccount();
    if (!acc || acc.role !== 'ADMIN') {
      res.status(403).json({ message: '只有管理员能新建客户空间' });
      return;
    }
    const name = String(req.body?.name || '新客户空间').trim();
    const category = String(req.body?.category || '服饰鞋包');
    const created: ClientRec = {
      id: `c-${Date.now().toString(36)}`,
      name,
      category,
      createdAt: nowIso(),
    };
    clients.push(created);
    projectFolders[created.id] = [];
    productFolders[created.id] = [];
    favorites[created.id] = [];
    guardWords[created.id] = [];
    presets[created.id] = [];
    memes[created.id] = [];
    kbDocs[created.id] = [];
    kbQaLogs[created.id] = [];
    kbApiKeys[created.id] = [];
    billingState[created.id] = { quota: 500, freeConfirmLimit: 50, records: [], recharges: [] };
    hotPicks[created.id] = [];
    accounts[created.id] = [];
    recordAudit(acc.displayName, 'CREATE_CLIENT', created.name, `新建客户空间：${created.name}（${category}）`);
    res.status(201).json(created);
  });

  // ---------- Home Assistant (A-1 & A-9: Data Agent + Plain-Language Marketing Creative Agent) ----------
  router.post('/clients/:cid/assistant/chat', (req, res) => {
    const cid = req.params.cid;
    const message = String(req.body?.message || '').trim();
    const agentMode = String(req.body?.mode || 'auto');
    if (!message) return res.status(400).json({ message: '请先输入您想聊的商品卖点、创意方向或查询内容' });
    const charged = chargePoints(cid, 'ASSISTANT', `${agentMode === 'creative' ? '营销创意对话' : '数据助手问答'}：${message.slice(0, 40)}`);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    const cProjects = projects.filter((p) => p.clientId === cid);
    const cAssets = assets.filter((a) => a.clientId === cid && a.kind === 'PRODUCT');
    const matchedProd = cAssets.find((a) => message.includes(String(a.metadata?.productName || '').slice(0, 4))) ?? cAssets[0];
    const prodName = String(matchedProd?.metadata?.productName || matchedProd?.name || '当前主推商品');
    const prodParam = matchedProd ? `&product=${encodeURIComponent(matchedProd.id)}` : '';
    const isCreative = agentMode === 'creative' || /创意|脚本|怎么拍|大白话|爆款|卖点|短剧|口播|开头|钩子|种草|帮我写|推广|带货/.test(message);

    const hits = [
      ...cAssets.slice(0, 2).map((a) => ({ kind: '商品', name: String(a.metadata?.productName || a.name), to: `/products/${a.id}` })),
      ...cProjects.slice(0, 2).map((p) => ({ kind: '项目', name: p.name, to: `/p/${p.id}` })),
    ];

    if (isCreative) {
      res.json({
        mode: 'creative',
        summary: `已根据您的大白话需求「${message}」，结合「${prodName}」的商品事实与近 7 天千川跑量结构，为您整理出 3 个可直接落地的创意方向（本次消耗 1 积分）：`,
        elapsedMs: 24,
        hits,
        directions: [
          {
            id: 'dir-a',
            title: '方向 A · 痛点实测反差（适合千川起量）',
            hook: '对比型 · 前 3 秒直击痛点',
            angle: `开场展示普通同款踩坑画面，第 3 秒直接切入「${prodName}」近景实测，用大白话讲透核心优势，收尾引导看小黄车现货尺码。`,
            audience: '通勤白领 / 实用性价比人群',
            mode: '简易模式',
            to: `/p/new?mode=oneclick${prodParam}`,
          },
          {
            id: 'dir-b',
            title: '方向 B · 一品多场景穿搭（适合高完播种草）',
            hook: '结果前置型 · 快节奏踩点转场',
            angle: `先放最出片的上身定格，再通过 3 个日常真实场景快速换装切换，强化「${prodName}」百搭不闲置心智，适合专业模式多方向并行测品。`,
            audience: 'Z世代 / 穿搭关注人群',
            mode: '专业模式',
            to: `/p/new?mode=pro${prodParam}`,
          },
          {
            id: 'dir-c',
            title: '方向 C · 办公室/闺蜜反转短剧（适合红果风软广）',
            hook: '冲突反转 · 剧情自然植入',
            angle: `以早高峰/办公室真实吐槽切入，5 秒制造情绪冲突，10 秒自然亮出「${prodName}」完成反转种草，兼顾互动率与自然流转化。`,
            audience: '泛娱乐种草人群',
            mode: '短剧模式',
            to: `/p/new?mode=story${prodParam}`,
          },
        ],
        actions: [
          { label: '用简易模式直接出片', to: `/p/new?mode=oneclick${prodParam}` },
          { label: '进专业模式多方向测品', to: `/p/new?mode=pro${prodParam}` },
          { label: '写红果风带货短剧', to: `/p/new?mode=story${prodParam}` },
        ],
      });
      return;
    }

    res.json({
      mode: 'data',
      summary: `已在当前客户空间检索「${message}」：命中 ${cAssets.length} 个商品素材与 ${cProjects.length} 个关联项目，近 7 天鞋服类「对比型 / 一鞋三穿」开头净 ROI 表现最佳（均值 3.42）。（已扣 1 积分）`,
      elapsedMs: 18,
      hits,
      table: {
        columns: ['素材 / 项目', '创作方式', '3秒留存', '净 ROI'],
        rows: [
          ['Nike Air Force 1 · 一鞋三穿', '复刻', '46.8%', '3.65'],
          ['Nike Air Jordan 1 Low · 简易', '简易', '39.2%', '2.94'],
        ],
      },
      actions: [
        { label: '切营销 Agent 聊创意', to: `/p/new?mode=pro${prodParam}` },
        { label: '新建简易出片', to: `/p/new?mode=oneclick${prodParam}` },
        { label: '查看投流看板', to: '/library/data/materials' },
      ],
    });
  });

  // ---------- Projects ----------
  router.get('/clients/:cid/project-library', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount();
    const visibleProjects = projects.filter(
      (p) => p.clientId === cid && canViewSubTeam(acc, cid, resolveProjectSubTeamId(p)),
    );
    res.json({
      folders: projectFolders[cid] ?? [],
      projects: visibleProjects.map(projectItemFor),
      videoEnabled: true,
      videoFamily: 'seedance-2.5',
      closing: 'AI',
      videoMaxSeconds: 30,
      aiEnabled: true,
    });
  });

  router.post('/clients/:cid/project-folders', (req, res) => {
    const cid = req.params.cid;
    const f: FolderRec = {
      id: `f-${Date.now().toString(36)}`,
      name: String(req.body?.name || '新建文件夹').trim(),
      parentId: req.body?.parentId ?? null,
    };
    projectFolders[cid] = [...(projectFolders[cid] ?? []), f];
    res.status(201).json(f);
  });

  router.put('/clients/:cid/projects/:pid/pin', (req, res) => {
    const p = projects.find((x) => x.id === req.params.pid);
    if (!p) return res.status(404).json({ error: '项目不存在' });
    p.pinned = !!req.body?.pinned;
    p.revision += 1;
    res.json(projectItemFor(p));
  });

  router.put('/clients/:cid/projects/:pid/name', (req, res) => {
    const p = projects.find((x) => x.id === req.params.pid);
    if (!p) return res.status(404).json({ error: '项目不存在' });
    p.name = String(req.body?.name || p.name);
    p.revision += 1;
    res.json(projectItemFor(p));
  });

  router.put('/clients/:cid/projects/:pid/folder', (req, res) => {
    const p = projects.find((x) => x.id === req.params.pid);
    if (!p) return res.status(404).json({ error: '项目不存在' });
    p.folderId = req.body?.folderId ?? null;
    p.revision += 1;
    res.json(projectItemFor(p));
  });

  const buildFlowFor = (p: ProjectRec) => {
    const prod = productCardFor(p.productAnchorId);
    const flowExtra = projectFlowState[p.id] ?? {};
    const vs = buildVersionsFor(p);
    const baseFlow = {
      project: projectItemFor(p),
      revision: p.revision,
      settings: p.settings,
      product: {
        ...prod,
        analysis: {
          status: 'SUCCEEDED',
          revision: 1,
          stale: false,
          hasReport: true,
          category: '鞋子',
          appearance: '纯白头层皮革低帮鞋身，微厚中底设计',
          risks: [{ point: '避免宣称具体增高厘米数', why: '千川审核口径限制' }],
          hasPrice: true,
          guard: (guardWords[p.clientId] ?? []).map((g) => ({ word: g.word, kind: g.kind, note: g.note })),
        },
        personas: [
          { id: 'per-1', name: '城市通勤白领', pain: '每天走一万步脚底发酸', want: '好穿耐脏百搭', tone: '干脆利落', scene: '地铁通勤与办公室', worry: '小白鞋容易脏变形', hooks: ['痛点型', '对比型'], revision: 1 },
          { id: 'per-2', name: 'Z世代街头潮搭', pain: '普通鞋款太路人没辨识度', want: '上脚比例好、出街吸睛', tone: '轻快真实', scene: '周末探店与校园街拍', worry: '担心磨脚或显脚大', hooks: ['结果前置型', '反常识型'], revision: 1 },
        ],
      },
      ignores: [],
      versions: vs,
      videoEnabled: true,
      videoFamily: p.videoFamily,
      closing: p.closing,
      videoMaxSeconds: p.videoFamily === 'seedance-2.5' ? 30 : 45,
      aiEnabled: true,
    };

    if (p.mode === 'STORY') {
      const msgs = flowExtra.storyMessages ?? [
        {
          id: 'sm-1',
          seq: 1,
          role: 'assistant' as const,
          content: `已结合「${prod.name}」生成首版红果短剧风剧本，您可以用大白话继续调整剧情或直接拆解分镜。`,
          scriptRevision: 1,
          changes: ['title', 'scenes.s1'],
          by: 'AI',
          createdAt: p.updatedAt,
          suggestions: ['把开头冲突再提前 2 秒', '增加泼水/细节实测软广镜头', '结尾加上双12现货引导'],
        },
      ];
      return {
        ...baseFlow,
        mode: 'STORY',
        script: {
          saved: true,
          confirmed: true,
          revision: p.revision,
          source: 'AI',
          notReady: null,
          origin: null,
          data: {
            title: flowExtra.storyScriptTitle || `${prod.name} · 通勤反转小剧场`,
            logline: flowExtra.storyLogline || `早高峰真实对比场景切入，自然植入「${prod.name}」核心卖点完成反转种草`,
            duration: p.duration,
            style: '红果爽感轻喜剧',
            characters: [
              { id: 'c1', name: '林晓', role: '主角', look: '25岁职场女生，丸子头，自然穿搭' },
              { id: 'c2', name: '周雯', role: '闺蜜', look: '26岁，精致打工人，爱吐槽' },
            ],
            places: [{ id: 'pl1', name: '早高峰地铁口', look: '清晨自然光，都市街景玻璃幕墙' }],
            props: [{ id: 'product', name: prod.name, look: '主推 SPU 外观细节清晰展示', product: true }],
            scenes: [
              {
                id: 's1',
                place: '早高峰地铁口',
                time: '早晨 8:15',
                action: '周雯捂脚吐槽新鞋磨脚，惊讶看到林晓暴走依然轻松',
                lines: [
                  { who: '周雯', text: '走两步就磨脚，你每天赶地铁怎么跟没事人一样？' },
                  { who: '林晓', text: '全靠脚下这双，轻便缓震还不挑裤子。' },
                ],
                mood: '轻快反转',
                product: `近景展示「${prod.name}」材质与穿着质感`,
              },
            ],
          },
        },
        messages: msgs,
        setup: { references: [], promo: '双12现货直发', clean: false, imageLabels: {} },
        board: {
          saved: true,
          confirmed: p.storyboardConfirmed,
          revision: p.revision,
          source: 'AI',
          stale: false,
          scriptRevision: p.revision,
          shots: [
            {
              id: 'sc-1',
              sceneId: 's1',
              duration: 5,
              start: 0,
              end: 5,
              camera: '中近景跟拍',
              light: '清晨冷暖对比自然光',
              visual: `都市地铁口，林晓自然走过镜头并带出「${prod.name}」主视觉`,
              action: '自然转身展示版型与细节',
              product: prod.name,
              lines: [{ who: '周雯', text: '每天赶地铁你怎么走一万步都不累？' }],
              sound: '都市环境音 + 轻快节奏鼓点',
              prompt: 'cinematic urban morning commute, crisp product focus',
              caption: '暴走一万步不累脚的秘密',
            },
            {
              id: 'sc-2',
              sceneId: 's1',
              duration: 6,
              start: 5,
              end: 11,
              camera: '低角度特写微推',
              light: '柔和自然光',
              visual: `特写展示「${prod.name}」外观纹理、材质工艺与上身比例`,
              action: '轻踩地面回弹演示',
              product: prod.name,
              lines: [{ who: '林晓', text: '核心卖点实测看得见，通勤约会一双搞定。' }],
              sound: '节奏卡点音效',
              prompt: 'macro product detail shot, authentic e-commerce texture',
              caption: '细节实拍 · 百搭耐穿',
            },
          ],
          draftSegments: [
            { key: 'sc-1', title: '镜 1 · 0–5s', text: `早高峰地铁口反转开场，自然带出「${prod.name}」` },
            { key: 'sc-2', title: '镜 2 · 5–11s', text: `近景特写展示「${prod.name}」材质质感与核心卖点` },
          ],
          imageCount: prod.imageIds.length,
        },
        options: { durations: [15, 20, 30, 45], narrator: '旁白', productId: 'product', styles: ['红果爽感轻喜剧', '霸总反转', '闺蜜种草'], maxImages: 30, maxRefs: 3 },
      };
    }

    if (p.mode === 'FRAMEWORK' || p.mode === 'ONE_CLICK') {
      const dirs = flowExtra.directions ?? [
        {
          id: 'dir-1',
          selected: true,
          title: `${prod.name} · 痛点实测起量版`,
          hook: '对比型',
          why: '千川高点击率结构，前 3 秒直给痛点对比与实测证明',
          confirmed: p.storyboardConfirmed,
          shots: [
            {
              id: 'sh-1',
              start: 0,
              end: 4,
              origCamera: '低机位特写',
              origVisual: '主体细节实测特写',
              origLines: ['普通同款容易踩坑，看看这件真实上身效果'],
              camera: '低机位特写',
              visual: `近景特写展示「${prod.name}」外观与核心工艺`,
              lines: ['普通同款容易踩坑，看看这件真实上身效果'],
              task: '抓住注意力',
            },
            {
              id: 'sh-2',
              start: 4,
              end: 10,
              origCamera: '中景转场',
              origVisual: '三套通勤穿搭快速切换',
              origLines: ['牛仔裤、西装裤、卫裤无缝切换'],
              camera: '中景转场',
              visual: `三套日常穿搭无缝切换展示「${prod.name}」百搭效果`,
              lines: ['牛仔裤、西装裤、卫裤无缝切换，怎么搭都不出错'],
              task: '给出方案',
            },
            {
              id: 'sh-3',
              start: 10,
              end: 15,
              origCamera: '缓拉全景',
              origVisual: '模特自然收尾引导小黄车',
              origLines: ['双12 现货直发，点左下角看你的尺码'],
              camera: '缓拉全景',
              visual: '自然定格商品全身效果，留出 1 秒缓冲收尾不突兀',
              lines: ['双12 现货直发，点左下角看你的尺码'],
              task: '推动下单',
            },
          ],
        },
        {
          id: 'dir-2',
          selected: false,
          title: `${prod.name} · 场景口碑种草版`,
          hook: '结果前置型',
          why: '适合自然流与品牌泛人群种草，高完播低跳出',
          confirmed: false,
          shots: [
            {
              id: 'sh-2-1',
              start: 0,
              end: 5,
              origCamera: '自然光跟拍',
              origVisual: '先放最吸睛上身成片定格',
              origLines: ['被同事问爆的通勤百搭款终于有现货了'],
              camera: '自然光跟拍',
              visual: `街头自然光跟拍「${prod.name}」最佳上身比例`,
              lines: ['被同事问爆的通勤百搭款终于有现货了'],
              task: '抓住注意力',
            },
          ],
        },
      ];
      return {
        ...baseFlow,
        mode: p.mode,
        directions: dirs.map((d, idx) => ({
          id: d.id,
          source: 'AI',
          edited: false,
          selected: d.selected,
          selectOrder: idx + 1,
          revision: p.revision,
          productChanged: false,
          versionCount: vs.length,
          data: {
            title: d.title,
            why: d.why,
            hook: d.hook,
            openVisual: d.shots[0]?.visual || '商品近景特写',
            openLine: d.shots[0]?.lines[0] || '直接看实测效果',
            structure: '痛点引入 → 细节实测 → 多场景搭配 → 行动引导',
            points: ['核心材质实测', '一衣/一鞋多穿百搭', '现货直发高转化'],
            scene: '城市街头与办公室通勤',
            contentType: '实测穿搭',
            tempo: '快节奏卡点',
            people: '年轻女模实穿',
            voice: '干脆女声口播',
            look: '自然光实拍',
            ending: '引导看左下角尺码库存',
            personaName: p.settings.personaName || '城市通勤白领',
            duration: p.duration,
          },
          origin: {} as never,
          board: {
            saved: true,
            confirmed: d.confirmed,
            revision: p.revision,
            source: 'AI',
            duration: p.duration,
            stale: false,
            shots: d.shots,
            draftSegments: d.shots.map((s, si) => ({
              key: s.id,
              title: `镜 ${si + 1} · ${s.start}–${s.end}s`,
              text: `${s.visual}（台词：${s.lines.join(' / ')}）`,
            })),
          },
        })),
        options: {
          hooks: ['痛点型', '反常识型', '对比型', '结果前置型', '价格型'],
          contentTypes: ['真人口播', '上身试穿', '场景穿搭', '细节演示'],
          tempos: ['快节奏卡点', '自然聊天', '强反转紧凑'],
          people: ['Z世代女模', '都市轻熟白领', '街头男模', '专业测评师', '纯商品特写'],
          voices: ['干脆女声', '沉稳男声', '闺蜜对话'],
          looks: ['自然光实拍', '棚拍高质感', '手持随拍'],
          endings: ['引导看小黄车', '制造稀缺库存感', '自然收尾'],
          durations: p.videoFamily === 'happy-wan' ? [15, 30, 45] : [15, 20, 30],
          tasks: ['抓住注意力', '建立需求', '给出方案', '建立信任', '推动下单'],
        },
      };
    }

    // Default REMAKE flow
    const ref = assets.find((a) => a.id === (p.referenceAssetId || 'a-ref-1')) ?? assets[0];
    const shots = flowExtra.shots ?? [
      {
        id: 's1',
        start: 0,
        end: 5,
        origCamera: '俯拍特写',
        origVisual: '原片：踩水对比画面',
        origLines: ['一双鞋穿三套衣服什么体验？'],
        camera: '低机位特写',
        visual: `换成「${prod.name}」近景质感与细节实拍`,
        lines: ['早八通勤闭眼冲，上脚质感一眼看得出'],
        task: '抓住注意力',
      },
      {
        id: 's2',
        start: 5,
        end: 13,
        origCamera: '中景快切',
        origVisual: '原片：三段变装转场',
        origLines: ['上班通勤、周末逛街都能搭'],
        camera: '中景快切',
        visual: '牛仔裤 / 西装裤 / 卫裤三段踢腿转场展示上脚比例',
        lines: ['牛仔、西装、卫裤无缝切换，暴走一整天不累脚'],
        task: '给出方案',
      },
      {
        id: 's3',
        start: 13,
        end: p.duration,
        origCamera: '缓拉全景',
        origVisual: '原片：结尾口播引导',
        origLines: ['点左下角看尺码库存'],
        camera: '缓拉全景',
        visual: `定格「${prod.name}」全景上身效果，预留 1 秒自然收尾缓冲`,
        lines: ['双12 现货直发，点左下角看看你的尺码'],
        task: '推动下单',
      },
    ];
    return {
      ...baseFlow,
      reference: {
        assetId: ref.id,
        name: ref.name,
        fileName: `${ref.name}.mp4`,
        mime: 'video/mp4',
        sizeBytes: ref.sizeBytes,
        createdAt: ref.createdAt,
        folderId: null,
        hook: String(ref.metadata?.hook || '对比型'),
        storyboard: { status: 'SUCCEEDED', revision: 1, hasReport: true, error: '', duration: Number(ref.metadata?.duration || 20), shotCount: shots.length, lineCount: shots.length },
        usedBy: [{ id: p.id, name: p.name, kind: 'work' }],
        durationSec: Number(ref.metadata?.duration || 20),
        shotTasks: { s1: '抓住注意力', s2: '给出方案', s3: '推动下单' },
        labelRevision: 1,
        analysisEnabled: true,
        report: {
          duration: Number(ref.metadata?.duration || 20),
          summary: '前 3 秒痛点对比抓停，中段多场景换装展示卖点，尾帧引导小黄车尺码转化。',
          music: '轻快律动都市节拍（116 BPM）',
        },
        boardRevision: 1,
      },
      legacyApproach: null,
      storyboard: {
        saved: p.storyboardSaved,
        confirmed: p.storyboardConfirmed,
        revision: p.revision,
        stale: false,
        shots,
      },
      targetDuration: p.duration,
      draftSegments: shots.map((s, i) => ({
        key: s.id,
        title: `镜 ${i + 1} · ${s.start}–${s.end}s`,
        text: `${s.visual}（台词：${s.lines.join(' / ')}）`,
      })),
    };
  };

  router.put('/clients/:cid/projects/:pid/settings', (req, res) => {
    const p = projects.find((x) => x.id === req.params.pid && x.clientId === req.params.cid);
    if (!p) return res.status(404).json({ message: '未找到该项目，请刷新项目列表后重试' });
    const body = req.body ?? {};
    p.settings = { ...p.settings, ...body };
    if (body.ratio) p.ratio = body.ratio;
    if (body.resolution) p.resolution = body.resolution;
    if (body.duration) p.duration = Number(body.duration) || p.duration;
    if (body.closing) p.closing = String(body.closing);
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.put('/clients/:cid/projects/:pid/product', (req, res) => {
    const p = projects.find((x) => x.id === req.params.pid && x.clientId === req.params.cid);
    if (!p) return res.status(404).json({ message: '未找到该项目，请刷新后重试' });
    if (req.body?.anchorId) p.productAnchorId = String(req.body.anchorId);
    p.storyboardConfirmed = false;
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.put('/clients/:cid/projects/:pid/reference', (req, res) => {
    const p = projects.find((x) => x.id === req.params.pid && x.clientId === req.params.cid);
    if (!p) return res.status(404).json({ message: '未找到该项目，请刷新后重试' });
    if (req.body?.assetId) p.referenceAssetId = String(req.body.assetId);
    p.storyboardConfirmed = false;
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  const createProjectHandler = (req: express.Request, res: express.Response) => {
    const cid = req.params.cid;
    const acc = getActiveAccount();
    const rawMode = String(req.body?.mode || 'ONE_CLICK').toUpperCase();
    const mode = (['REMAKE', 'FRAMEWORK', 'ONE_CLICK', 'STORY'].includes(rawMode) ? rawMode : 'ONE_CLICK') as ProjectRec['mode'];
    const firstProd = assets.find((a) => a.clientId === cid && a.kind === 'PRODUCT') ?? assets[0];
    const prodAnchor = String(req.body?.productAnchorId || firstProd?.id || 'a-af1-1');
    const prodAsset = assets.find((a) => a.id === prodAnchor) ?? firstProd;
    const modeName = mode === 'REMAKE' ? '复刻' : mode === 'STORY' ? '短剧' : mode === 'FRAMEWORK' ? '专业' : '简易';
    const pid = `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const family = String(req.body?.videoFamily || 'seedance-2.5');
    const requestedCampId = req.body?.campaignId ? String(req.body.campaignId) : null;
    const targetCampaign = requestedCampId ? campaigns.find((c) => c.id === requestedCampId && c.clientId === cid) : null;
    if (requestedCampId && !targetCampaign) {
      return res.status(404).json({ message: '指定的活动项目不存在，请刷新后重新选择活动项目。' });
    }
    if (targetCampaign && !canEditSubTeamScope(acc, cid, targetCampaign.subTeamId)) {
      return res.status(403).json({
        message: '您当前仅可查看该跨团队活动项目，无法在他人分团队的活动下发起新的视频创作任务。解决方案：请切换到您所属分团队的活动项目发起创作。',
      });
    }
    let subTeamId: string | null = targetCampaign?.subTeamId ?? null;
    if (!subTeamId && acc) {
      const own = [...getOwnSubTeamIds(acc, cid)];
      subTeamId = own[0] ?? subTeams.find((t) => t.clientId === cid)?.id ?? null;
    }
    const created: ProjectRec = {
      id: pid,
      clientId: cid,
      campaignId: targetCampaign?.id ?? null,
      subTeamId,
      name: String(req.body?.name || `${String(prodAsset?.metadata?.productName || '新商品')} · ${modeName}`).trim(),
      revision: 1,
      mode,
      pinned: false,
      flow: true,
      legacyPath: `/studio/${pid}`,
      folderId: req.body?.folderId || null,
      productAnchorId: prodAnchor,
      referenceAssetId: req.body?.referenceAssetId || (mode === 'REMAKE' ? 'a-ref-1' : null),
      ratio: String(req.body?.ratio || '9:16'),
      resolution: String(req.body?.resolution || '720p'),
      duration: Number(req.body?.duration) || (family === 'happy-wan' ? 30 : 15),
      videoFamily: family,
      closing: String(req.body?.closing || 'AI'),
      status: 'DRAFT',
      storyboardConfirmed: false,
      storyboardSaved: true,
      updatedAt: nowIso(),
      createdAt: nowIso(),
      creator: currentUser.username,
      creatorName: currentUser.displayName,
      settings: {
        ratio: String(req.body?.ratio || '9:16'),
        resolution: String(req.body?.resolution || '720p'),
        personaId: 'per-1',
        personaName: '城市通勤白领',
        approach: '',
        facts: String(req.body?.facts || '外观与材质已核对'),
        duration: Number(req.body?.duration) || (family === 'happy-wan' ? 30 : 15),
      },
    };
    projects.unshift(created);
    if (targetCampaign) {
      if (!targetCampaign.productAnchorIds.includes(prodAnchor)) {
        targetCampaign.productAnchorIds.push(prodAnchor);
      }
      targetCampaign.updatedAt = nowIso();
    }
    recordAudit(
      currentUser.displayName,
      'CREATE_PROJECT',
      created.name,
      `创建${modeName}模式视频任务${targetCampaign ? `（归属活动「${targetCampaign.name}」）` : ''}`,
    );
    res.status(201).json(projectItemFor(created));
  };

  router.post('/clients/:cid/projects', createProjectHandler);
  router.post('/clients/:cid/project-library/projects', createProjectHandler);

  router.get('/clients/:cid/projects/:pid/flow', (req, res) => {
    const acc = getActiveAccount();
    const p = projects.find((x) => x.id === req.params.pid && x.clientId === req.params.cid);
    if (!p) return res.status(404).json({ message: '未找到该项目，请返回项目列表重新选择' });
    if (!canViewSubTeam(acc, req.params.cid, resolveProjectSubTeamId(p))) {
      return res.status(403).json({
        message: '您所属的分团队暂无权查看该视频项目。解决方案：如需跨团队协作，请联系管理员在「团队管理 · 分团队与资产权限」中开启分团队互见。',
      });
    }
    res.json(buildFlowFor(p));
  });

  // A-8: 视频生成前按需出图确认（生成关键帧预览图 / 单镜重绘）
  router.post('/clients/:cid/projects/:pid/keyframes', (req, res) => {
    const cid = req.params.cid;
    const p = projects.find((x) => x.id === req.params.pid && x.clientId === cid);
    if (!p) return res.status(404).json({ message: '未找到该项目，请刷新后重试' });
    const shotId = req.body?.shotId ? String(req.body.shotId) : null;
    const segments: { key: string; title: string; text: string }[] = Array.isArray(req.body?.segments) ? req.body.segments : [];
    const charged = chargePoints(cid, 'KEYFRAME', shotId ? `关键帧单镜重绘 · ${p.name}` : `视频生成前关键帧预览 · ${p.name}`);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    const prod = productCardFor(p.productAnchorId);
    const pool = [...prod.imageIds, 'a-model-lin', 'a-scene-1'];
    const list = segments.length
      ? segments
      : [
          { key: 's1', title: '第 1 镜 · 开场钩子', text: `展示「${prod.name}」主体特写与痛点对比` },
          { key: 's2', title: '第 2 镜 · 核心卖点', text: `多场景穿搭切换，突出「${prod.name}」质感` },
          { key: 's3', title: '第 3 镜 · 转化收尾', text: '商品清晰定格 + 尾帧自然收尾' },
        ];
    const frames = list.map((seg, idx) => ({
      shotId: seg.key,
      title: seg.title,
      visual: seg.text,
      imageUrl: `/api/clients/${cid}/assets/${pool[(idx + (shotId === seg.key ? 1 : 0)) % pool.length]}/file`,
      consistencyScore: 96 + ((idx + (shotId ? 2 : 0)) % 4),
      status: 'READY',
      note: idx === 0 ? '主体轮廓与商品白底图一致' : '光线与人物服装连贯度达标',
    }));
    res.json({
      projectId: p.id,
      chargedPoints: UNIFIED_POINT_COST,
      relayChannel: relayConfig.primaryChannel === 'CLOUD_POOL' ? '云信自建号池中转' : '官方直连 API Key',
      frames,
    });
  });

  // ---------- Products & Assets ----------
  router.get('/clients/:cid/assets', (req, res) => {
    const cid = req.params.cid;
    res.json(
      assets
        .filter((a) => a.clientId === cid)
        .map(({ demoFile: _df, ...rest }) => rest),
    );
  });

  const uploadedFileStore = new Map<string, { buf: Buffer; mime: string }>();

  function parseMultipart(req: express.Request): Promise<{
    fields: Record<string, string>;
    file?: { filename: string; mime: string; data: Buffer };
  }> {
    return new Promise((resolve) => {
      const ct = String(req.headers['content-type'] || '');
      const m = ct.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
      if (!m) {
        resolve({ fields: {} });
        return;
      }
      const boundary = `--${m[1] || m[2]}`;
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const raw = Buffer.concat(chunks);
        const sep = Buffer.from(boundary);
        const fields: Record<string, string> = {};
        let file: { filename: string; mime: string; data: Buffer } | undefined;
        let idx = raw.indexOf(sep);
        while (idx !== -1) {
          const next = raw.indexOf(sep, idx + sep.length);
          if (next === -1) break;
          const part = raw.subarray(idx + sep.length + 2, next - 2);
          const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
          if (headerEnd !== -1) {
            const headerStr = part.subarray(0, headerEnd).toString('utf8');
            const bodyBuf = part.subarray(headerEnd + 4);
            const nameMatch = headerStr.match(/name="([^"]+)"/i);
            const fileMatch = headerStr.match(/filename="([^"]*)"/i);
            const typeMatch = headerStr.match(/content-type:\s*([^\r\n]+)/i);
            if (fileMatch && fileMatch[1]) {
              file = {
                filename: fileMatch[1],
                mime: (typeMatch?.[1] || 'application/octet-stream').trim(),
                data: bodyBuf,
              };
            } else if (nameMatch) {
              fields[nameMatch[1]] = bodyBuf.toString('utf8').trim();
            }
          }
          idx = next;
        }
        resolve({ fields, file });
      });
      req.on('error', () => resolve({ fields: {} }));
    });
  }

  const makePreviewWav = (seedText: string, isBgm: boolean): Buffer => {
    const sampleRate = 8000;
    const seconds = 3;
    const numSamples = sampleRate * seconds;
    const dataSize = numSamples * 2;
    const buf = Buffer.alloc(44 + dataSize);
    buf.write('RIFF', 0);
    buf.writeUInt32LE(36 + dataSize, 4);
    buf.write('WAVE', 8);
    buf.write('fmt ', 12);
    buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20);
    buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(sampleRate, 24);
    buf.writeUInt32LE(sampleRate * 2, 28);
    buf.writeUInt16LE(2, 32);
    buf.writeUInt16LE(16, 34);
    buf.write('data', 36);
    buf.writeUInt32LE(dataSize, 40);
    let hash = 0;
    for (let i = 0; i < seedText.length; i++) hash = (hash * 31 + seedText.charCodeAt(i)) & 0xffff;
    const baseFreq = isBgm ? 260 + (hash % 120) : 210 + (hash % 90);
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, t * 8) * Math.min(1, (seconds - t) * 4);
      const pulse = isBgm ? 0.55 + 0.45 * Math.sin(2 * Math.PI * 2 * t) : 0.7;
      const wave =
        Math.sin(2 * Math.PI * baseFreq * t) * 0.6 +
        Math.sin(2 * Math.PI * baseFreq * 1.25 * t) * 0.25 +
        Math.sin(2 * Math.PI * baseFreq * 1.5 * t) * 0.15;
      const sample = Math.max(-1, Math.min(1, wave * env * pulse * 0.18));
      buf.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
    }
    return buf;
  };

  router.get('/clients/:cid/assets/:aid/file', (req, res) => {
    const uploaded = uploadedFileStore.get(req.params.aid);
    if (uploaded) {
      res.setHeader('Content-Type', uploaded.mime);
      res.send(uploaded.buf);
      return;
    }
    const a = assets.find((x) => x.id === req.params.aid);
    if (a?.kind === 'VOICE') {
      const isBgm = a.metadata?.subKind === 'BGM' || a.tags.includes('BGM');
      const wav = makePreviewWav(a.id + a.name, isBgm);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', String(wav.length));
      res.send(wav);
      return;
    }
    const filePath = safeDemoPath(a?.demoFile || 'shoe.jpg');
    res.sendFile(filePath);
  });

  router.get('/clients/:cid/assets/:aid/storyboard/thumbnail', (req, res) => {
    const uploaded = uploadedFileStore.get(req.params.aid);
    if (uploaded) {
      res.setHeader('Content-Type', uploaded.mime);
      res.send(uploaded.buf);
      return;
    }
    const a = assets.find((x) => x.id === req.params.aid);
    res.sendFile(safeDemoPath(a?.demoFile || 'outfit.jpg'));
  });

  router.post('/clients/:cid/assets', async (req, res) => {
    const cid = req.params.cid;
    const isMultipart = String(req.headers['content-type'] || '').includes('multipart/form-data');
    let bodyObj: Record<string, unknown> = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    let uploadedFile: { filename: string; mime: string; data: Buffer } | undefined;
    if (isMultipart) {
      const parsed = await parseMultipart(req);
      bodyObj = { ...bodyObj, ...parsed.fields };
      uploadedFile = parsed.file;
    }
    const rawKind = String(bodyObj.kind || 'PRODUCT').toUpperCase();
    const gid = String(bodyObj.productGroupId || bodyObj.groupId || `g-${Date.now().toString(36)}`);
    const fallbackName = uploadedFile?.filename
      ? uploadedFile.filename.replace(/\.[^.]+$/, '')
      : rawKind === 'MODEL'
        ? '新上传模特人像'
        : rawKind === 'SCENE'
          ? '新上传拍摄场景'
          : rawKind === 'VOICE'
            ? '新上传音频素材'
            : rawKind === 'IP'
              ? '新品牌 IP 设定'
              : '新上传素材';
    const prodName = String(bodyObj.productName || bodyObj.name || fallbackName).trim();
    const id = `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    if (uploadedFile && uploadedFile.data.length > 0 && uploadedFile.data.length <= 8 * 1024 * 1024) {
      uploadedFileStore.set(id, { buf: uploadedFile.data, mime: uploadedFile.mime });
    }
    let metaObj: Record<string, unknown> = {};
    if (bodyObj.metadata && typeof bodyObj.metadata === 'object') {
      metaObj = bodyObj.metadata as Record<string, unknown>;
    } else if (typeof bodyObj.metadata === 'string' && bodyObj.metadata.trim()) {
      try {
        metaObj = JSON.parse(bodyObj.metadata);
      } catch {
        metaObj = {};
      }
    }
    const created: AssetRec = {
      id,
      clientId: cid,
      name: prodName,
      kind: rawKind,
      sku: String(bodyObj.sku || ''),
      tags: String(bodyObj.tags || ''),
      mime: uploadedFile?.mime || (rawKind === 'VOICE' ? 'audio/wav' : 'image/jpeg'),
      sizeBytes: uploadedFile?.data.length || 180000,
      metadata:
        rawKind === 'PRODUCT'
          ? { productName: prodName, productGroupId: gid, groupId: gid, cover: true, ...metaObj }
          : metaObj,
      createdAt: nowIso(),
      demoFile:
        rawKind === 'MODEL'
          ? 'model-lin.jpg'
          : rawKind === 'SCENE'
            ? 'outfit.jpg'
            : rawKind === 'IP'
              ? 'fashion.jpg'
              : 'shoe.jpg',
    };
    assets.unshift(created);
    const { demoFile: _df, ...rest } = created;
    res.status(201).json(rest);
  });

  router.put('/clients/:cid/assets/:aid', (req, res) => {
    const a = assets.find((x) => x.id === req.params.aid && x.clientId === req.params.cid);
    if (!a) return res.status(404).json({ message: '未找到该素材，请刷新列表后重试' });
    if (req.body?.name != null) a.name = String(req.body.name).trim() || a.name;
    if (req.body?.sku != null) a.sku = String(req.body.sku).trim();
    if (req.body?.tags != null) a.tags = String(req.body.tags);
    if (req.body?.metadata && typeof req.body.metadata === 'object') {
      a.metadata = { ...a.metadata, ...req.body.metadata };
    }
    const { demoFile: _df, ...rest } = a;
    res.json(rest);
  });

  router.delete('/clients/:cid/assets/:aid', (req, res) => {
    const idx = assets.findIndex((x) => x.id === req.params.aid && x.clientId === req.params.cid);
    if (idx < 0) return res.status(404).json({ message: '该素材不存在或已被删除' });
    const inUse = projects.some((p) => p.productAnchorId === req.params.aid || p.referenceAssetId === req.params.aid);
    if (inUse) {
      return res.status(409).json({ message: '该素材正被进行中的项目引用，无法直接删除。解决方案：请先在对应项目中更换素材后再删除。' });
    }
    assets.splice(idx, 1);
    res.status(204).end();
  });

  router.post('/clients/:cid/product-folders', (req, res) => {
    const cid = req.params.cid;
    const f: FolderRec = {
      id: `pf-${Date.now().toString(36)}`,
      name: String(req.body?.name || '新建商品分组').trim(),
      parentId: req.body?.parentId ?? null,
    };
    productFolders[cid] = [...(productFolders[cid] ?? []), f];
    res.status(201).json(f);
  });

  router.put('/clients/:cid/product-groups/:anchor/spec', (req, res) => {
    const a = assets.find((x) => x.id === req.params.anchor && x.clientId === req.params.cid);
    if (!a) return res.status(404).json({ message: '未找到该商品档案，请刷新商品库后重试' });
    const gid = String(a.metadata?.productGroupId || a.metadata?.groupId || a.id);
    productSpecs[gid] = { ...(productSpecs[gid] ?? {}), ...(req.body?.spec ?? req.body ?? {}) };
    res.json({ groupId: gid, spec: productSpecs[gid], revision: Number(req.body?.revision || 0) + 1 });
  });

  router.put('/clients/:cid/product-groups/:anchor/folder', (req, res) => {
    const a = assets.find((x) => x.id === req.params.anchor && x.clientId === req.params.cid);
    if (!a) return res.status(404).json({ message: '未找到该商品，请刷新后重试' });
    const gid = String(a.metadata?.productGroupId || a.metadata?.groupId || a.id);
    productFolderMap[gid] = req.body?.folderId || null;
    res.json({ groupId: gid, folderId: productFolderMap[gid] });
  });

  router.put('/clients/:cid/product-groups/:anchor/cover', (req, res) => {
    const a = assets.find((x) => x.id === req.params.anchor && x.clientId === req.params.cid);
    if (!a) return res.status(404).json({ message: '未找到该商品，请刷新后重试' });
    const gid = String(a.metadata?.productGroupId || a.metadata?.groupId || a.id);
    const coverId = String(req.body?.assetId || a.id);
    for (const item of assets) {
      if (String(item.metadata?.productGroupId || item.metadata?.groupId || item.id) === gid) {
        item.metadata = { ...item.metadata, coverAssetId: coverId };
      }
    }
    res.json({ groupId: gid, coverAssetId: coverId });
  });

  // Section 三: 飞书多维表格同步配置 + 表格导入 + AI 拆 SPU/SKU
  router.get('/clients/:cid/integrations/feishu', (req, res) => {
    const cid = req.params.cid;
    if (!feishuConfigs[cid]) {
      feishuConfigs[cid] = {
        appToken: '',
        tableId: '',
        autoSync: false,
        lastSyncAt: null,
        syncedCount: 0,
        mapping: { nameCol: '商品名称', spuCol: 'SPU款号', skuCol: 'SKU编码', colorSizeCol: '颜色尺码', priceCol: '大促到手价', pointsCol: '短视频核心卖点' },
      };
    }
    res.json(feishuConfigs[cid]);
  });

  router.put('/clients/:cid/integrations/feishu', (req, res) => {
    const cid = req.params.cid;
    const prev = feishuConfigs[cid] ?? {
      appToken: '',
      tableId: '',
      autoSync: false,
      lastSyncAt: null,
      syncedCount: 0,
      mapping: { nameCol: '商品名称', spuCol: 'SPU款号', skuCol: 'SKU编码', colorSizeCol: '颜色尺码', priceCol: '大促到手价', pointsCol: '短视频核心卖点' },
    };
    feishuConfigs[cid] = {
      ...prev,
      appToken: String(req.body?.appToken ?? prev.appToken).trim(),
      tableId: String(req.body?.tableId ?? prev.tableId).trim(),
      autoSync: req.body?.autoSync != null ? Boolean(req.body.autoSync) : prev.autoSync,
      mapping: req.body?.mapping ? { ...prev.mapping, ...req.body.mapping } : prev.mapping,
    };
    recordAudit(currentUser.displayName, 'CONFIG_FEISHU', cid, `更新飞书多维表格同步配置（${feishuConfigs[cid].tableId || '未填写表ID'}）`);
    res.json(feishuConfigs[cid]);
  });

  router.post('/clients/:cid/product-library/import', (req, res) => {
    const cid = req.params.cid;
    const source = String(req.body?.source || 'csv');
    const folderId = req.body?.folderId || productFolders[cid]?.[0]?.id || null;
    const imported: { anchorId: string; productName: string; skuCount: number }[] = [];

    if (source === 'ai_parse') {
      const brief = String(req.body?.brief || req.body?.rawText || '').trim();
      if (!brief) {
        return res.status(400).json({ message: '请先输入或粘贴商品详情文本/规格描述，再发起 AI 拆解 SPU/SKU' });
      }
      const charged = chargePoints(cid, 'ANALYSIS', `AI 识图/文本拆解 SPU/SKU：${brief.slice(0, 30)}`);
      if (!charged.ok) return res.status(402).json({ message: charged.message });
      const titleLine = brief.split(/[\n，,。]/)[0].trim().slice(0, 40) || 'AI 拆解新商品';
      const gid = `g-ai-${Date.now().toString(36)}`;
      const aid = `a-ai-${Date.now().toString(36)}`;
      const spuCode = `SPU-${Date.now().toString(36).slice(-4).toUpperCase()}`;
      assets.unshift({
        id: aid,
        clientId: cid,
        name: `${titleLine} · 白底主图`,
        kind: 'PRODUCT',
        sku: spuCode,
        tags: 'AI拆品,待核对',
        mime: 'image/jpeg',
        sizeBytes: 210000,
        metadata: { productName: titleLine, productGroupId: gid, groupId: gid, cover: true, coverAssetId: aid },
        createdAt: nowIso(),
        demoFile: 'fashion.jpg',
      });
      productFolderMap[gid] = folderId;
      productSpecs[gid] = {
        brand: String(req.body?.brand || '主推品牌'),
        spuCode,
        category: /鞋|靴|跑/.test(brief) ? '鞋子' : /裤|牛仔/.test(brief) ? '裤子' : '上衣',
        gender: /男/.test(brief) && /女/.test(brief) ? '男女同款' : /女/.test(brief) ? '女款' : '男女同款',
        material: '已由 AI 从详情描述自动提取，请在核对页复查',
        skus: [
          { spec: '经典黑 · M 码', color: '经典黑', size: 'M', imageId: aid, sku: `${spuCode}-BLK-M`, price: '599', promoPrice: '399', promoEnd: '2026-12-31', stock: '现货', note: '主推规格', sellingPoint: '核心卖点已自动提炼' },
          { spec: '米杏白 · L 码', color: '米杏白', size: 'L', imageId: aid, sku: `${spuCode}-WHT-L`, price: '599', promoPrice: '399', promoEnd: '2026-12-31', stock: '现货', note: '常规规格', sellingPoint: '百搭浅色系，上镜显白' },
        ],
        intro: brief.slice(0, 600),
        points: brief.split(/[，,。；;\n]+/).map((s) => s.trim()).filter((s) => s.length >= 4).slice(0, 3),
        painScene: '针对目标人群日常穿着与转化痛点',
      };
      imported.push({ anchorId: aid, productName: titleLine, skuCount: 2 });
      recordAudit(currentUser.displayName, 'AI_IMPORT_PRODUCT', titleLine, `AI 拆解生成 1 个 SPU 与 2 个 SKU（扣除 1 积分）`);
      return res.status(201).json({
        ok: true,
        source: 'ai_parse',
        imported,
        importedSpuCount: 1,
        importedSkuCount: 2,
        items: [{ productName: titleLine, spuCode, skuCount: 2 }],
        chargedPoints: UNIFIED_POINT_COST,
        message: `AI 已拆解「${titleLine}」为 1 个 SPU / 2 个 SKU（已扣 1 积分）`,
      });
    }

    if (source === 'feishu') {
      const cfg = feishuConfigs[cid];
      if (!cfg?.appToken || !cfg?.tableId) {
        return res.status(400).json({ message: '请先填写飞书多维表格的 App Token 和数据表 ID 并保存配置' });
      }
      const gid = `g-fs-${Date.now().toString(36)}`;
      const aid = `a-fs-${Date.now().toString(36)}`;
      const spuCode = `FS-${Date.now().toString(36).slice(-4).toUpperCase()}`;
      const productName = '飞书同步 · 机能防风冲锋夹克';
      assets.unshift({
        id: aid,
        clientId: cid,
        name: `${productName} 主图`,
        kind: 'PRODUCT',
        sku: spuCode,
        tags: '飞书同步,秋冬主推',
        mime: 'image/jpeg',
        sizeBytes: 224000,
        metadata: { productName, productGroupId: gid, groupId: gid, cover: true, coverAssetId: aid },
        createdAt: nowIso(),
        demoFile: 'outfit.jpg',
      });
      productFolderMap[gid] = folderId;
      productSpecs[gid] = {
        brand: 'Nike',
        spuCode,
        category: '上衣',
        gender: '男女同款',
        material: '三防科技冲锋面料',
        skus: [
          { spec: '山系橄榄绿 · L 码', color: '山系橄榄绿', size: 'L', imageId: aid, sku: `${spuCode}-GRN-L`, price: '1099', promoPrice: '799', promoEnd: '2026-12-20', stock: '现货', note: '主推规格', sellingPoint: '防风防暴雨，通勤徒步两用' },
          { spec: '极夜黑 · XL 码', color: '极夜黑', size: 'XL', imageId: aid, sku: `${spuCode}-BLK-XL`, price: '1099', promoPrice: '799', promoEnd: '2026-12-20', stock: '现货', note: '大码热销', sellingPoint: '版型挺括不显臃肿' },
        ],
        intro: '从飞书多维表格实时同步的主推货盘，已自动聚合 SPU/SKU 与价格口径。',
        points: ['三防科技面料，泼水直接滚落', '轻量立体剪裁，早晚通勤一衣搞定'],
      };
      cfg.lastSyncAt = nowIso();
      cfg.syncedCount += 1;
      imported.push({ anchorId: aid, productName, skuCount: 2 });
      recordAudit(currentUser.displayName, 'FEISHU_SYNC_PRODUCT', productName, `从飞书表 ${cfg.tableId} 同步 1 个 SPU / 2 个 SKU`);
      return res.status(201).json({
        ok: true,
        source: 'feishu',
        imported,
        importedSpuCount: 1,
        importedSkuCount: 2,
        items: [{ productName, spuCode, skuCount: 2 }],
        chargedPoints: 0,
        feishu: cfg,
        message: `已从飞书多维表格同步 1 个 SPU（含 2 个 SKU）`,
      });
    }

    // CSV / 表格行批量导入
    const rows: { productName: string; spuCode?: string; sku?: string; spec?: string; price?: string; promoPrice?: string; category?: string; gender?: string; points?: string }[] = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (!rows.length) {
      return res.status(400).json({ message: '未检测到可导入的表格行。解决方案：请按模板粘贴至少一行商品数据后再导入。' });
    }
    const grouped = new Map<string, typeof rows>();
    for (const r of rows) {
      const key = String(r.spuCode || r.productName || '').trim();
      if (!key) continue;
      grouped.set(key, [...(grouped.get(key) ?? []), r]);
    }
    for (const [k, items] of grouped) {
      const first = items[0];
      const gid = `g-csv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`;
      const aid = `a-csv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`;
      const spuCode = String(first.spuCode || k).slice(0, 40);
      const productName = String(first.productName || k).trim();
      assets.unshift({
        id: aid,
        clientId: cid,
        name: `${productName} 主图`,
        kind: 'PRODUCT',
        sku: spuCode,
        tags: '表格导入',
        mime: 'image/jpeg',
        sizeBytes: 198000,
        metadata: { productName, productGroupId: gid, groupId: gid, cover: true, coverAssetId: aid },
        createdAt: nowIso(),
        demoFile: 'shoe.jpg',
      });
      productFolderMap[gid] = folderId;
      productSpecs[gid] = {
        brand: '',
        spuCode,
        category: first.category || '其他',
        gender: first.gender || '男女同款',
        skus: items.map((r, idx) => ({
          spec: r.spec || `规格 ${idx + 1}`,
          sku: r.sku || `${spuCode}-${idx + 1}`,
          imageId: aid,
          price: String(r.price || ''),
          promoPrice: String(r.promoPrice || ''),
          promoEnd: '',
          stock: '现货',
          note: idx === 0 ? '主推规格' : '常规',
          sellingPoint: String((r as Record<string, unknown>).sellingPoint || ''),
        })),
        points: first.points
          ? first.points.split(/[；;|、]/).map((x) => x.trim()).filter(Boolean)
          : (first as Record<string, unknown>).sellingPoint
            ? [String((first as Record<string, unknown>).sellingPoint)]
            : [],
      };
      imported.push({ anchorId: aid, productName, skuCount: items.length });
    }
    recordAudit(currentUser.displayName, 'CSV_IMPORT_PRODUCT', `${imported.length} 个商品`, `表格批量导入 ${imported.length} 个 SPU`);
    res.status(201).json({
      ok: true,
      source: 'csv',
      imported,
      importedSpuCount: imported.length,
      importedSkuCount: rows.length,
      chargedPoints: 0,
      items: imported.map((x) => ({ productName: x.productName, spuCode: x.anchorId, skuCount: x.skuCount })),
      message: `成功导入 ${imported.length} 个 SPU，共 ${rows.length} 条 SKU 规格`,
    });
  });

  router.get('/clients/:cid/product-library', (req, res) => {
    const cid = req.params.cid;
    const prodAssets = assets.filter((a) => a.clientId === cid && a.kind === 'PRODUCT');
    const productsMap: Record<string, unknown> = {};
    const seen = new Set<string>();
    for (const a of prodAssets) {
      const gid = String(a.metadata?.productGroupId || a.metadata?.groupId || a.id);
      if (seen.has(gid)) continue;
      seen.add(gid);
      const prodName = String(a.metadata?.productName || a.name);
      const spec = productSpecs[gid] as { category?: string } | undefined;
      const info = {
        groupId: gid,
        anchorId: a.id,
        folderId: productFolderMap[gid] ?? (gid === 'g-down' ? 'pf-winter' : cid === 'c-nike' ? 'pf-shoes' : 'pf-ur-1'),
        analysis: {
          status: 'SUCCEEDED',
          revision: 1,
          model: 'vision-pro',
          analyzedAt: '2026-12-10T10:00:00',
          stale: false,
          hasReport: true,
          category: spec?.category || (gid === 'g-down' ? '上衣' : '鞋子'),
          audience: '城市通勤白领 / 街头穿搭人群',
          confirmCount: 3,
          unverifiedCount: 0,
          provableCount: 4,
          riskCount: 1,
        },
        reviewed: true,
        confirmed: ['core', 'material', 'audience'],
        understandingSaved: true,
        personaCount: 2,
        projectCount: projects.filter((p) => p.productAnchorId === a.id).length,
        spec: productSpecs[gid],
      };
      // 完整匹配 productGroups.ts 的全部 key 规则（group: / sku: / name: / asset:）
      productsMap[`group:${gid}`] = info;
      if (a.sku?.trim()) productsMap[`sku:${a.sku.trim()}`] = info;
      productsMap[`name:${prodName.toLowerCase()}`] = info;
      productsMap[`asset:${a.id}`] = info;
      productsMap[gid] = info;
      productsMap[a.id] = info;
    }
    res.json({ folders: productFolders[cid] ?? [], products: productsMap });
  });

  router.get('/clients/:cid/product-groups/:anchor/analysis', (req, res) => {
    const a = assets.find((x) => x.id === req.params.anchor) ?? assets[0];
    res.json({
      status: 'SUCCEEDED',
      brief: String(a.metadata?.productName || a.name),
      revision: 1,
      stale: false,
      model: 'vision-pro',
      analyzedAt: '2026-12-10T10:00:00',
      report: {
        category: '鞋靴',
        audience: '18-35 岁城市通勤及日常穿搭人群',
        tone: '干脆利落、真实实测',
        summary: '经典低帮廓形配头层皮革与内置气垫，适合通勤暴走与一鞋多穿场景。',
        appearance: '纯白低帮鞋身，微厚防滑橡胶外底',
        material: '头层牛皮革 + 透气织物内里',
        usage: '日常通勤、逛街暴走、雨天出行',
        colors: ['纯白', '黑白熊猫'],
        pain_points: ['普通板鞋走久了脚底酸', '小白鞋淋雨容易发黄难打理'],
        pitch_lines: ['内置 Air 气垫，早高峰暴走不累脚', '一鞋三穿，牛仔西装卫裤都能搭'],
        confirm: ['确认本次大促到手价口径'],
        showcase_points: [{ part: '鞋头', where: '图 1', what: '透气孔与饱满鞋型' }],
        provable_points: [{ claim: '防泼水易擦洗', evidence: '泼水实拍画面', how: '近景倒水滚珠演示' }],
        exaggeration_risks: [{ point: '避免写具体增高数值', why: '易触发千川功效承诺审核驳回' }],
      },
      sources: { assets: [{ id: a.id, mime: a.mime }] },
    });
  });

  router.get('/clients/:cid/product-groups/:anchor/understanding', (_req, res) => {
    res.json({
      hasAnalysis: true,
      saved: true,
      source: 'AI',
      editedCount: 0,
      revision: 1,
      aiEnabled: true,
      personasSaved: true,
      understanding: {
        core: ['内置 Air 缓震气垫', '经典百搭廓形一鞋三穿'],
        sub: ['防泼水皮革易擦洗', '橡胶外底防滑耐磨'],
        pain: ['通勤暴走脚底酸痛', '穿搭耗时间'],
        obj: ['担心尺码偏大或磨脚'],
        scene: ['早高峰地铁通勤', '周末街头约拍'],
        when: ['双12大促换季添置'],
      },
      personas: [
        { id: 'per-1', name: '城市通勤白领', pain: '每天步行一万步脚痛', want: '舒服且百搭', tone: '干脆实测', scene: '地铁与写字楼', worry: '难打理发黄', hooks: ['痛点型', '对比型'], revision: 1 },
      ],
    });
  });

  router.get('/clients/:cid/product-groups/:anchor/projects', (req, res) => {
    res.json(projects.filter((p) => p.productAnchorId === req.params.anchor).map(projectItemFor));
  });

  router.get('/clients/:cid/favorites', (req, res) => {
    res.json(favorites[req.params.cid] ?? []);
  });

  router.post('/clients/:cid/favorites/:aid', (req, res) => {
    const cid = req.params.cid;
    const list = new Set(favorites[cid] ?? []);
    list.add(req.params.aid);
    favorites[cid] = [...list];
    res.json(favorites[cid]);
  });

  router.delete('/clients/:cid/favorites/:aid', (req, res) => {
    const cid = req.params.cid;
    favorites[cid] = (favorites[cid] ?? []).filter((x) => x !== req.params.aid);
    res.json(favorites[cid]);
  });

  // ---------- Reference Library ----------
  router.get('/clients/:cid/reference-library', (req, res) => {
    const cid = req.params.cid;
    const refs = assets
      .filter((a) => a.clientId === cid && a.kind === 'REFERENCE')
      .map((a) => ({
        assetId: a.id,
        name: a.name,
        fileName: `${a.name}.mp4`,
        mime: a.mime,
        sizeBytes: a.sizeBytes,
        createdAt: a.createdAt,
        folderId: null,
        hook: String(a.metadata?.hook || '对比型'),
        durationSec: Number(a.metadata?.duration || 20),
        storyboard: { status: 'SUCCEEDED', revision: 1, hasReport: true, error: '', duration: Number(a.metadata?.duration || 20), shotCount: 5, lineCount: 4 },
        usedBy: projects.filter((p) => p.referenceAssetId === a.id).map((p) => ({ id: p.id, name: p.name, kind: 'work' })),
      }));
    res.json({ folders: [{ id: 'rf-hot', name: '高完播爆款', parentId: null }], references: refs, analysisEnabled: true, pinnedFolders: [] });
  });

  router.get('/clients/:cid/hot-picks', (req, res) => {
    res.json(hotPicks[req.params.cid] ?? []);
  });

  router.get('/clients/:cid/assets/:aid/storyboard', (req, res) => {
    const a = assets.find((x) => x.id === req.params.aid);
    const dur = Number(a?.metadata?.duration || 20);
    res.json({
      status: 'SUCCEEDED',
      revision: 1,
      model: 'doubao-seed-2-1-pro-260628',
      enabled: true,
      error: '',
      calls: [{ phase: 'storyboard', seconds: 4.2, http: 200 }],
      report: {
        duration: dur,
        summary: '前 3 秒用痛点/对比切入抓取停留，中段用多场景穿搭展示百搭与细节，尾帧引导小黄车查看尺码与现货。',
        music: '轻快律动都市节拍（116 BPM）',
        suggestions: [],
        shots: [
          { id: 's1', start: 0, end: 3.5, action: '早高峰通勤出门快切，脚下小白鞋踩踏地面特写', camera: '低角度跟拍', transition: '硬切', effects: '节奏卡点', text: '早八出门 30 秒搞定', review: '节奏紧凑，黄金 3 秒钩子明确' },
          { id: 's2', start: 3.5, end: 9.5, action: '办公室西装裤/牛仔裤/运动裤三套造型快速切换', camera: '中景固定+跳剪', transition: '踩点切', effects: '无缝换装', text: '一鞋三穿不挑裤型', review: '核心卖点直出' },
          { id: 's3', start: 9.5, end: 15.5, action: '近景按压鞋面展示头层皮质感与厚底轮廓', camera: '特写微推', transition: '溶叠', effects: '自然柔光', text: '微厚底拉长腿部比例', review: '合规实测展示' },
          { id: 's4', start: 15.5, end: dur, action: '模特步出街头回眸，镜头定格鞋款全景', camera: '缓拉全景', transition: '自然收尾', effects: '轻微暗角', text: '点左下角看现货尺码', review: '温和转化收口' },
        ],
        dialogue: [
          { id: 'l1', start: 0, end: 3.5, text: '每天早八不知道穿哪双鞋？这双直接闭眼穿。', source: 'audio' },
          { id: 'l2', start: 3.5, end: 9.5, text: '通勤西装裤、休闲牛仔裤、周末卫裤全都能搭。', source: 'audio' },
          { id: 'l3', start: 9.5, end: 15.5, text: '头层皮鞋面耐穿好打理，微厚底上脚直接拉长比例。', source: 'audio' },
          { id: 'l4', start: 15.5, end: dur, text: '点左下角小黄车看看你的码数还有没有现货。', source: 'subtitle' },
        ],
      },
    });
  });

  router.post('/clients/:cid/assets/:aid/storyboard', (req, res) => {
    const cid = req.params.cid;
    const charged = chargePoints(cid, 'STORYBOARD', `参考视频 AI 拆镜 · ${req.params.aid}`);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    res.json({ status: 'SUCCEEDED', revision: Number(req.body?.revision || 0) + 1, enabled: true, error: '', calls: [] });
  });

  router.post('/clients/:cid/product-groups/:anchor/analysis', (req, res) => {
    const cid = req.params.cid;
    const charged = chargePoints(cid, 'ANALYSIS', `商品多维识图分析 · ${req.params.anchor}`);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    res.json({ status: 'COMPLETED', revision: 2, updatedAt: nowIso() });
  });

  router.get('/clients/:cid/references/:aid', (req, res) => {
    const a = assets.find((x) => x.id === req.params.aid) ?? assets.find((x) => x.kind === 'REFERENCE') ?? assets[0];
    res.json({
      assetId: a.id,
      name: a.name,
      fileName: `${a.name}.mp4`,
      mime: a.mime,
      sizeBytes: a.sizeBytes,
      createdAt: a.createdAt,
      folderId: null,
      hook: String(a.metadata?.hook || '对比型'),
      durationSec: Number(a.metadata?.duration || 20),
      storyboard: { status: 'SUCCEEDED', revision: 1, hasReport: true, error: '', duration: 20, shotCount: 4, lineCount: 4 },
      usedBy: projects.filter((p) => p.referenceAssetId === a.id).map((p) => ({ id: p.id, name: p.name, kind: 'work' })),
      shotTasks: { s1: '抓住注意力', s2: '给出方案' },
      labelRevision: 1,
      analysisEnabled: true,
    });
  });

  // ---------- Video Library & Analytics / Launch ----------
  const buildVideoItemFor = (p: ProjectRec, v: VersionRec, idx: number) => {
    const prod = productCardFor(p.productAnchorId);
    const camp = p.campaignId ? campaigns.find((c) => c.id === p.campaignId) : null;
    const stId = resolveProjectSubTeamId(p);
    return {
      id: v.id,
      code: `GY-2612-${idx + 1}`,
      projectId: p.id,
      projectName: p.name,
      campaignId: camp?.id ?? null,
      campaignName: camp?.name ?? null,
      subTeamId: stId,
      subTeamName: subTeamNameOf(p.clientId, stId),
      publishedToAssetLib: !!v.publishedToAssetLib,
      publishedAt: v.publishedAt ?? null,
      publishedBy: v.publishedBy ?? null,
      mode: p.mode,
      projectFlow: true,
      projectPath: `/p/${p.id}`,
      no: v.no,
      jobNo: v.jobNo,
      status: v.status,
      message: v.message,
      hasOutput: v.hasOutput,
      exportState: v.exportState ?? ('NONE' as const),
      sizeBytes: 18400000,
      category: '鞋子',
      createdAt: v.createdAt,
      updatedAt: v.updatedAt,
      ratio: v.ratio,
      resolution: v.resolution,
      duration: v.duration,
      note: v.note,
      product: { anchorId: prod.anchorId, name: prod.name, coverId: prod.coverId },
      reference: p.referenceAssetId ? { assetId: p.referenceAssetId, name: '一鞋三穿早秋通勤转场爆款' } : null,
      direction: { id: 'dir-1', title: '一鞋三穿实测', letter: 'A' },
      hook: idx === 0 ? '对比型' : '痛点型',
      personaName: p.settings.personaName || '城市通勤白领',
      scene: '街头通勤',
      contentType: '实测穿搭',
      verdict: v.verdict,
      hasPrice: true,
      adName: `261210-${prod.sku || 'SPU'}-${p.mode}-V${v.no}`,
      standardName: `261210-${prod.sku || 'SPU'}-${p.mode}-V${v.no}`,
      segments: v.segments,
      compiledPrompt: v.compiledPrompt ?? null,
      appliedKnowledgeNames: v.appliedKnowledgeNames ?? [],
      guardWarnings: v.guardWarnings ?? [],
      carriedReasons: v.carriedReasons,
      perf: {
        records: 5,
        from: '2026-12-08',
        to: '2026-12-12',
        impressions: Math.max(12000, 184200 - idx * 32000),
        clicks: Math.max(600, 9420 - idx * 1400),
        orders: Math.max(12, 142 - idx * 24),
        ctr: Number(Math.max(2.1, 5.1 - idx * 0.4).toFixed(1)),
        cvr: Number(Math.max(1.8, 3.4 - idx * 0.2).toFixed(1)),
        retain3s: Number(Math.max(28, 46.8 - idx * 3.1).toFixed(1)),
        finishRate: Number(Math.max(11, 21.5 - idx * 2.0).toFixed(1)),
        roi: Number(Math.max(1.8, 3.65 - idx * 0.45).toFixed(2)),
        cost: Math.max(3000, 24500 - idx * 4000),
        gmv: Math.max(9000, 89425 - idx * 14000),
        netGmv: Math.max(7500, 78200 - idx * 12000),
        netOrders: Math.max(10, 124 - idx * 20),
        netRoi: Number(Math.max(1.6, 3.19 - idx * 0.35).toFixed(2)),
        netSettleRate: 87.4,
        refundRate1h: Number((6.2 + idx * 1.4).toFixed(1)),
      },
      tired: [],
    };
  };

  const buildVideoItems = (cid: string, scope: 'public' | 'visible' = 'visible') => {
    const acc = getActiveAccount();
    const cProjects = projects.filter((p) => p.clientId === cid);
    const list: ReturnType<typeof buildVideoItemFor>[] = [];
    let idx = 0;
    for (const p of cProjects) {
      const stId = resolveProjectSubTeamId(p);
      const teamVisible = canViewSubTeam(acc, cid, stId);
      const vs = ensureVersionsFor(p);
      for (const v of vs) {
        const currentIdx = idx++;
        if (scope === 'public') {
          if (!v.publishedToAssetLib) continue;
        } else {
          if (!v.publishedToAssetLib && !teamVisible) continue;
        }
        list.push(buildVideoItemFor(p, v, currentIdx));
      }
    }
    return list;
  };

  const findVersionByJobId = (cid: string, jid: string): { project: ProjectRec; version: VersionRec } | null => {
    for (const p of projects.filter((x) => x.clientId === cid)) {
      const vs = ensureVersionsFor(p);
      const v = vs.find((x) => x.id === jid);
      if (v) return { project: p, version: v };
    }
    return null;
  };

  router.get('/clients/:cid/video-library', (req, res) => {
    const cid = req.params.cid;
    const scope = req.query.scope === 'public' ? 'public' : 'visible';
    const videos = buildVideoItems(cid, scope);
    const allVisible = buildVideoItems(cid, 'visible');
    const unpublishedVisibleCount = allVisible.filter((v) => !v.publishedToAssetLib).length;
    const pendingVersions = videos.filter((v) => !v.verdict).length;
    res.json({
      videos,
      scope,
      unpublishedVisibleCount,
      pendingVersions,
      hooks: ['对比型', '痛点型', '结果前置型'],
      productCategories: { 'CW2288-111': '鞋子', '553558-132': '鞋子', 'FB7672-010': '上衣' },
    });
  });

  router.post('/clients/:cid/video-exports', (req, res) => {
    const cid = req.params.cid;
    const jobIds: string[] = Array.isArray(req.body?.jobIds) ? req.body.jobIds : [];
    const state = (req.body?.state === 'ARCHIVED' ? 'ARCHIVED' : 'EXPORTED') as 'EXPORTED' | 'ARCHIVED';
    for (const jid of jobIds) {
      const hit = findVersionByJobId(cid, jid);
      if (hit) hit.version.exportState = state;
    }
    res.json({ updated: jobIds.length, state });
  });

  router.get('/clients/:cid/video-library/:id', (req, res) => {
    const cid = req.params.cid;
    const hit = findVersionByJobId(cid, req.params.id);
    const acc = getActiveAccount();
    if (hit && !hit.version.publishedToAssetLib && !canViewSubTeam(acc, cid, resolveProjectSubTeamId(hit.project))) {
      return res.status(403).json({
        message: '该视频属于其他隔离分团队的活动项目成片，您暂无查看权限。解决方案：请联系管理员开启分团队互见，或等待对方归入公共资产库。',
      });
    }
    const videos = buildVideoItems(cid, 'visible');
    const v = videos.find((x) => x.id === req.params.id);
    if (!v) return res.status(404).json({ message: '未找到该成片，可能已被清理或无查看权限。解决方案：请返回资产库重新选择成片。' });
    res.json({
      ...v,
      segments: v.segments?.length
        ? v.segments
        : [
            { key: 's1', title: '第 1 镜（0–4s）', text: '早高峰通勤出门快切，突出百搭主体。' },
            { key: 's2', title: '第 2 镜（4–10s）', text: '多场景穿搭对比展示，节奏踩点切换。' },
            { key: 's3', title: '第 3 镜（10–20s）', text: '材质与版型近景特写，引导小黄车查看尺码。' },
          ],
      carriedReasons: v.carriedReasons?.length ? v.carriedReasons : ['对比型开头完播率高', '商品主体清晰'],
      records: [
        {
          id: 'perf-1',
          jobId: v.id,
          from: '2026-12-08',
          to: '2026-12-12',
          impressions: v.perf?.impressions ?? 120000,
          clicks: v.perf?.clicks ?? 6000,
          retain3s: v.perf?.retain3s ?? 45,
          finishRate: v.perf?.finishRate ?? 20,
          orders: v.perf?.orders ?? 120,
          roi: v.perf?.roi ?? 3.4,
          cost: v.perf?.cost ?? 20000,
          gmv: v.perf?.gmv ?? 78000,
          netGmv: v.perf?.netGmv ?? 68000,
          netOrders: v.perf?.netOrders ?? 105,
          refundRate1h: v.perf?.refundRate1h ?? 6.5,
          note: '千川主力户测试批次',
          source: 'IMPORT',
          revision: 1,
          updatedBy: '周一',
          updatedAt: '2026-12-12T20:00:00',
        },
      ],
      signals: [
        { key: 'retain', title: '3 秒留存高于大盘', hit: true, detail: '46.8% > 行业均值 38%' },
        { key: 'refund', title: '1 小时退款率健康', hit: true, detail: '6.2% < 预警阈值 15%' },
      ],
      madeOn: 'Seedance 2.5',
    });
  });

  router.get('/clients/:cid/jobs/:id/file', (req, res) => {
    const type = String(req.query.type || 'mp4');
    if (type === 'srt') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      if (req.query.download === 'true') res.setHeader('Content-Disposition', `attachment; filename="${req.params.id}.srt"`);
      return res.send(`1\n00:00:00,000 --> 00:00:04,000\n早高峰通勤暴走一万步，选对鞋太关键了\n\n2\n00:00:04,000 --> 00:00:12,000\n牛仔裤西装裤卫裤一鞋三穿，上脚利落百搭\n\n3\n00:00:12,000 --> 00:00:20,000\n双12现货直发，点左下角小黄车看看你的码数\n`);
    }
    res.sendFile(safeDemoPath('outfit.jpg'));
  });

  router.put('/clients/:cid/jobs/:id/verdict', (req, res) => {
    const hit = findVersionByJobId(req.params.cid, req.params.id);
    if (!hit) return res.status(404).json({ message: '未找到该成片版本，请刷新页面后重试' });
    const prev = hit.version.verdict;
    hit.version.verdict = {
      rating: req.body?.rating !== undefined ? req.body.rating : (prev?.rating ?? null),
      reason: req.body?.reason !== undefined ? String(req.body.reason) : (prev?.reason ?? ''),
      use: req.body?.use !== undefined ? req.body.use : (prev?.use ?? null),
      revision: (prev?.revision ?? 0) + 1,
      by: currentUser.displayName,
      at: nowIso(),
    };
    if (hit.version.verdict.use === 'USABLE') hit.project.status = 'DELIVERED';
    res.json(hit.version.verdict);
  });

  // A-3: 成片局部镜头重新生成与编辑（保留其余片段与人物/商品/光色一致性）
  router.post('/clients/:cid/jobs/:id/regenerate-shots', (req, res) => {
    const cid = req.params.cid;
    const hit = findVersionByJobId(cid, req.params.id);
    if (!hit) return res.status(404).json({ message: '未找到该成片版本，请返回资产库重新选择' });
    const shotKeys: string[] = Array.isArray(req.body?.shotKeys) ? req.body.shotKeys.map(String) : [];
    const instruction = String(req.body?.instruction || '').trim();
    if (!shotKeys.length) return res.status(400).json({ message: '请先勾选至少 1 个需要重新生成的瑕疵镜头或时间段' });
    if (!instruction) return res.status(400).json({ message: '请填写局部镜头的修改说明（例如：第 2 镜手部穿帮，改为近景展示鞋面细节）' });
    const newJobId = `job-${hit.project.id}-v${ensureVersionsFor(hit.project).length + 1}`;
    const charged = chargePoints(cid, 'VIDEO', `成片局部重生成（${shotKeys.length} 镜）：${hit.project.name}`, UNIFIED_POINT_COST, 'COMMITTED', newJobId);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    const keepIdentity = req.body?.keepIdentity !== false;
    const vs = ensureVersionsFor(hit.project);
    const nextNo = (vs[0]?.no ?? 0) + 1;
    const updatedSegments = hit.version.segments.map((s) =>
      shotKeys.includes(s.key)
        ? { ...s, text: `${s.text} 【局部重绘：${instruction}${keepIdentity ? ' · 已锁定人物/商品/光色与音轨一致性' : ''}】` }
        : { ...s },
    );
    const created: VersionRec = {
      ...hit.version,
      id: newJobId,
      no: nextNo,
      jobNo: nextNo,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      basedOn: hit.version.id,
      exportState: 'NONE',
      note: `局部重生成 ${shotKeys.length} 个镜头：${instruction}`,
      segments: updatedSegments,
      verdict: null,
    };
    vs.unshift(created);
    hit.project.updatedAt = nowIso();
    recordAudit(currentUser.displayName, 'PARTIAL_REGEN_SHOTS', hit.project.name, `对第 ${hit.version.no} 版局部重生成 ${shotKeys.length} 镜，生成第 ${nextNo} 版（扣除 1 积分）`);
    res.status(201).json({
      ok: true,
      version: created,
      jobId: created.id,
      newJobId: created.id,
      versionNo: nextNo,
      chargedPoints: UNIFIED_POINT_COST,
      message: `已保留其余镜头并局部重生成第 ${nextNo} 版（已扣 1 积分）`,
    });
  });

  // A-6: 收集客户对成片的反馈（关联具体项目与成片版本）
  router.get('/clients/:cid/jobs/:id/feedback', (req, res) => {
    const list = videoFeedbacks[req.params.id] ?? [];
    res.json({
      items: list.map((x) => ({
        ...x,
        satisfiedTags: x.satisfied,
        issueTags: x.issues,
        reviewer: x.by,
        createdAt: x.at,
      })),
    });
  });

  router.post('/clients/:cid/jobs/:id/feedback', (req, res) => {
    const cid = req.params.cid;
    const jid = req.params.id;
    const hit = findVersionByJobId(cid, jid);
    const status = (['USABLE', 'NEEDS_EDIT', 'REJECTED'].includes(req.body?.status) ? req.body.status : 'USABLE') as VideoFeedbackRec['status'];
    const rawSat = Array.isArray(req.body?.satisfiedTags) ? req.body.satisfiedTags : req.body?.satisfied;
    const rawIss = Array.isArray(req.body?.issueTags) ? req.body.issueTags : req.body?.issues;
    const satisfied = Array.isArray(rawSat) ? rawSat.map(String) : [];
    const issues = Array.isArray(rawIss) ? rawIss.map(String) : [];
    const note = String(req.body?.note || '').trim();
    if (!satisfied.length && !issues.length && !note) {
      return res.status(400).json({ message: '请至少选择一项反馈标签或填写具体改进意见' });
    }
    const rec: VideoFeedbackRec = {
      id: `fb-${Date.now().toString(36)}`,
      jobId: jid,
      projectId: hit?.project.id ?? String(req.body?.projectId || ''),
      versionNo: hit?.version.no ?? Number(req.body?.versionNo || 1),
      status,
      satisfied,
      issues,
      note,
      by: String(req.body?.by || req.body?.reviewer || currentUser.displayName).trim() || currentUser.displayName,
      at: nowIso(),
    };
    videoFeedbacks[jid] = [rec, ...(videoFeedbacks[jid] ?? [])];
    recordAudit(currentUser.displayName, 'VIDEO_FEEDBACK', jid, `记录客户反馈：${status === 'USABLE' ? '可用' : status === 'NEEDS_EDIT' ? '需修改' : '不采用'}`);
    res.status(201).json({
      ...rec,
      satisfiedTags: rec.satisfied,
      issueTags: rec.issues,
      reviewer: rec.by,
      createdAt: rec.at,
    });
  });

  router.get('/clients/:cid/jobs/:id/campaign-stats', (_req, res) => {
    res.json({
      hasData: true,
      through: '2026-12-12',
      summary: { totalCost: 24500, netGmv: 78200, netOrders: 124, netRoi: 3.19, overallRoi: 3.65, netSettleRate: 87.4, refundRate1h: 6.2, dataDays: 5 },
      trend: [
        { date: '2026-12-08', netRoi: 2.95, cost: 4200, netGmv: 12390 },
        { date: '2026-12-09', netRoi: 3.18, cost: 4800, netGmv: 15264 },
        { date: '2026-12-10', netRoi: 3.35, cost: 5200, netGmv: 17420 },
        { date: '2026-12-11', netRoi: 3.22, cost: 5100, netGmv: 16422 },
        { date: '2026-12-12', netRoi: 3.28, cost: 5200, netGmv: 17056 },
      ],
    });
  });

  router.get('/clients/:cid/jobs', (req, res) => {
    const videos = buildVideoItems(req.params.cid);
    res.json(
      videos.map((v) => ({
        id: v.id,
        clientId: req.params.cid,
        projectId: v.projectId,
        name: v.projectName,
        provider: 'VIDEO_API',
        status: 'REVIEW',
        progress: 100,
        message: '已出片，等待审核',
        outputName: `${v.id}.mp4`,
        hasOutput: true,
        revision: v.no,
        createdAt: v.createdAt,
        updatedAt: v.updatedAt,
      })),
    );
  });

  router.get('/clients/:cid/jobs/:id/reviews', (_req, res) => res.json([]));
  router.get('/clients/:cid/jobs/:id/script', (req, res) => {
    const p = projects.find((x) => x.clientId === req.params.cid) ?? projects[0];
    res.json(p ? projectItemFor(p) : {});
  });
  router.post('/clients/:cid/jobs/:id/cancel', (req, res) => {
    const cid = req.params.cid;
    const jid = req.params.id;
    refundPoints(cid, jid, '用户取消出片自动退分');
    recordAudit(currentUser.displayName, 'CANCEL_JOB', jid, `取消任务 ${jid} 并自动退回 1 积分`);
    res.json({ id: jid, status: 'CANCELLED', message: '已取消，积分已自动退回' });
  });
  router.get('/clients/:cid/projects', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount();
    res.json(
      projects
        .filter((p) => p.clientId === cid && canViewSubTeam(acc, cid, resolveProjectSubTeamId(p)))
        .map(projectItemFor),
    );
  });
  router.get('/clients/:cid/projects/:pid', (req, res) => {
    const acc = getActiveAccount();
    const p = projects.find((x) => x.clientId === req.params.cid && x.id === req.params.pid);
    if (!p) return res.status(404).json({ message: '未找到该项目' });
    if (!canViewSubTeam(acc, req.params.cid, resolveProjectSubTeamId(p))) {
      return res.status(403).json({
        message: '您所属的分团队暂无权查看该项目。解决方案：请联系管理员开启分团队视频资产互见权限。',
      });
    }
    res.json(projectItemFor(p));
  });

  // ---------- Activity Campaigns (活动项目容器) & Publish-to-Public-Asset-Library ----------
  const formatCampaign = (c: CampaignRec, acc: MemberAccount | null) => {
    const campTasks = projects.filter((p) => p.clientId === c.clientId && p.campaignId === c.id);
    const taskItems = campTasks.map(projectItemFor);
    const videos: ReturnType<typeof buildVideoItemFor>[] = [];
    let idx = 0;
    for (const p of campTasks) {
      const vs = ensureVersionsFor(p);
      for (const v of vs) {
        videos.push(buildVideoItemFor(p, v, idx++));
      }
    }
    const ownIds = acc ? getOwnSubTeamIds(acc, c.clientId) : new Set<string>();
    const isOwnTeam = !c.subTeamId || acc?.role === 'ADMIN' || ownIds.has(c.subTeamId);
    const canEdit = canEditSubTeamScope(acc, c.clientId, c.subTeamId);
    const uniqueAnchors = [...new Set(c.productAnchorIds.filter((id) => assets.some((a) => a.id === id)))];
    return {
      id: c.id,
      clientId: c.clientId,
      name: c.name,
      status: c.status,
      period: c.period,
      description: c.description,
      subTeamId: c.subTeamId,
      subTeamName: subTeamNameOf(c.clientId, c.subTeamId) ?? '未分配分团队',
      isOwnTeam,
      canEdit,
      products: uniqueAnchors.map(productCardFor),
      tasks: taskItems,
      videos,
      skuCount: uniqueAnchors.length,
      taskCount: taskItems.length,
      videoCount: videos.length,
      publishedCount: videos.filter((v) => v.publishedToAssetLib).length,
      createdBy: c.createdBy,
      createdByName: c.createdByName,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  };

  router.get('/clients/:cid/campaigns', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount();
    const visibleCampaigns = campaigns
      .filter((c) => c.clientId === cid && canViewSubTeam(acc, cid, c.subTeamId))
      .map((c) => formatCampaign(c, acc));
    const clientTeams = subTeams
      .filter((t) => t.clientId === cid)
      .map((t) => ({
        id: t.id,
        name: t.name,
        isMember: acc ? t.memberUsernames.includes(acc.username) : false,
        visible: canViewSubTeam(acc, cid, t.id),
      }));
    res.json({
      campaigns: visibleCampaigns,
      subTeams: clientTeams,
      canManageTeams: acc?.role === 'ADMIN',
      mySubTeamIds: acc ? [...getOwnSubTeamIds(acc, cid)] : [],
    });
  });

  router.get('/clients/:cid/campaigns/:campId', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount();
    const camp = campaigns.find((c) => c.clientId === cid && c.id === req.params.campId);
    if (!camp) {
      return res.status(404).json({ message: '未找到该活动项目，可能已被删除。解决方案：请返回活动项目列表重新选择。' });
    }
    if (!canViewSubTeam(acc, cid, camp.subTeamId)) {
      return res.status(403).json({
        message: '您所属的分团队暂未开通查看该活动项目的权限。解决方案：请联系品牌管理员在「团队管理 · 分团队与资产权限」中勾选分团队互见。',
      });
    }
    res.json(formatCampaign(camp, acc));
  });

  router.post('/clients/:cid/campaigns', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount()!;
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ message: '活动项目名称不能为空，请输入例如「Nike 男鞋双十二大促项目」。' });
    if (name.length > 100) return res.status(400).json({ message: '活动项目名称请控制在 100 字以内。' });
    const clientTeams = subTeams.filter((t) => t.clientId === cid);
    let subTeamId: string | null = req.body?.subTeamId ? String(req.body.subTeamId) : null;
    if (subTeamId && !clientTeams.some((t) => t.id === subTeamId)) {
      return res.status(400).json({ message: '所选分团队不存在，请刷新后重新选择归属分团队。' });
    }
    if (!subTeamId) {
      const own = [...getOwnSubTeamIds(acc, cid)];
      subTeamId = own[0] ?? clientTeams[0]?.id ?? null;
    }
    if (subTeamId && !canEditSubTeamScope(acc, cid, subTeamId)) {
      return res.status(403).json({
        message: '您只能为自己所属的分团队新建活动项目。解决方案：请选择您所在的分团队，或联系管理员为您分配团队成员资格。',
      });
    }
    const rawProducts: string[] = Array.isArray(req.body?.productAnchorIds)
      ? req.body.productAnchorIds.map(String).filter((id: string) => assets.some((a) => a.clientId === cid && a.id === id))
      : [];
    const status = (['PLANNING', 'ACTIVE', 'COMPLETED'].includes(req.body?.status) ? req.body.status : 'ACTIVE') as CampaignRec['status'];
    const created: CampaignRec = {
      id: `camp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      clientId: cid,
      name,
      status,
      period: String(req.body?.period || '').trim().slice(0, 80),
      description: String(req.body?.description || '').trim().slice(0, 500),
      subTeamId,
      productAnchorIds: [...new Set(rawProducts)],
      createdBy: acc.username,
      createdByName: acc.displayName,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    campaigns.unshift(created);
    recordAudit(
      acc.displayName,
      'CREATE_CAMPAIGN',
      created.name,
      `新建活动项目（归属分团队：${subTeamNameOf(cid, subTeamId) ?? '未分配'}，引入 ${created.productAnchorIds.length} 个 SKU）`,
    );
    res.status(201).json(formatCampaign(created, acc));
  });

  router.put('/clients/:cid/campaigns/:campId', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount()!;
    const camp = campaigns.find((c) => c.clientId === cid && c.id === req.params.campId);
    if (!camp) return res.status(404).json({ message: '未找到该活动项目，请刷新后重试。' });
    if (!canEditSubTeamScope(acc, cid, camp.subTeamId)) {
      return res.status(403).json({ message: '您仅可查看该跨团队活动项目，不能修改其信息。解决方案：请联系该活动所属分团队负责人或品牌管理员操作。' });
    }
    if (req.body?.name != null) {
      const nextName = String(req.body.name).trim();
      if (!nextName) return res.status(400).json({ message: '活动项目名称不能为空。' });
      camp.name = nextName.slice(0, 100);
    }
    if (['PLANNING', 'ACTIVE', 'COMPLETED'].includes(req.body?.status)) {
      camp.status = req.body.status as CampaignRec['status'];
    }
    if (req.body?.period != null) camp.period = String(req.body.period).trim().slice(0, 80);
    if (req.body?.description != null) camp.description = String(req.body.description).trim().slice(0, 500);
    if (req.body?.subTeamId !== undefined) {
      if (acc.role !== 'ADMIN' && req.body.subTeamId !== camp.subTeamId) {
        return res.status(403).json({ message: '变更活动归属分团队仅管理员可操作。解决方案：请联系品牌管理员调整归属分团队。' });
      }
      const nextTeamId = req.body.subTeamId ? String(req.body.subTeamId) : null;
      if (nextTeamId && !subTeams.some((t) => t.clientId === cid && t.id === nextTeamId)) {
        return res.status(400).json({ message: '目标分团队不存在，请刷新后重试。' });
      }
      camp.subTeamId = nextTeamId;
      for (const p of projects.filter((x) => x.campaignId === camp.id)) {
        p.subTeamId = nextTeamId;
      }
    }
    camp.updatedAt = nowIso();
    recordAudit(acc.displayName, 'UPDATE_CAMPAIGN', camp.name, `更新活动项目信息（状态：${camp.status}）`);
    res.json(formatCampaign(camp, acc));
  });

  router.put('/clients/:cid/campaigns/:campId/products', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount()!;
    const camp = campaigns.find((c) => c.clientId === cid && c.id === req.params.campId);
    if (!camp) return res.status(404).json({ message: '未找到该活动项目，请刷新后重试。' });
    if (!canEditSubTeamScope(acc, cid, camp.subTeamId)) {
      return res.status(403).json({ message: '跨团队查看模式下不可增减他人活动的关联 SKU。解决方案：请联系所属分团队成员调整活动商品池。' });
    }
    const ids: string[] = Array.isArray(req.body?.productAnchorIds)
      ? req.body.productAnchorIds.map(String).filter((id: string) => assets.some((a) => a.clientId === cid && a.id === id))
      : [];
    camp.productAnchorIds = [...new Set(ids)];
    camp.updatedAt = nowIso();
    recordAudit(acc.displayName, 'UPDATE_CAMPAIGN_SKUS', camp.name, `更新活动关联 SKU 池（共 ${camp.productAnchorIds.length} 个商品）`);
    res.json(formatCampaign(camp, acc));
  });

  router.delete('/clients/:cid/campaigns/:campId', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount()!;
    const idx = campaigns.findIndex((c) => c.clientId === cid && c.id === req.params.campId);
    if (idx < 0) return res.status(404).json({ message: '未找到该活动项目，可能已被删除。' });
    const camp = campaigns[idx];
    if (acc.role !== 'ADMIN' && camp.createdBy !== acc.username && acc.role !== 'LEAD') {
      return res.status(403).json({ message: '只有管理员或活动负责人可以删除活动项目。' });
    }
    const linked = projects.filter((p) => p.campaignId === camp.id);
    if (linked.length > 0 && req.query.force !== 'true') {
      return res.status(400).json({
        message: `该活动项目下还有 ${linked.length} 条视频创作任务，无法直接删除。解决方案：请先结案归档，或在确认弹窗中选择强制移除活动容器（保留原创作任务）。`,
      });
    }
    for (const p of linked) p.campaignId = null;
    campaigns.splice(idx, 1);
    recordAudit(acc.displayName, 'DELETE_CAMPAIGN', camp.name, '删除活动项目容器');
    res.json({ deleted: true, id: camp.id });
  });

  const handlePublishVideoToAssetLib = (req: express.Request, res: express.Response) => {
    const cid = req.params.cid;
    const vid = req.params.vid || req.params.id;
    const acc = getActiveAccount()!;
    const hit = findVersionByJobId(cid, vid);
    if (!hit) {
      return res.status(404).json({ message: '未找到该成片记录，可能已被清理。解决方案：请刷新页面后重试。' });
    }
    if (req.params.campId && hit.project.campaignId !== req.params.campId) {
      return res.status(400).json({ message: '该成片不属于当前活动项目，请刷新后重试。' });
    }
    const stId = resolveProjectSubTeamId(hit.project);
    if (!canEditSubTeamScope(acc, cid, stId)) {
      return res.status(403).json({
        message: '您当前处于跨团队只读视角，无法将其他分团队的活动成片归入或移出公共资产库。解决方案：请联系该成片所属分团队成员或管理员操作。',
      });
    }
    const nextPublished = req.body?.published !== undefined ? Boolean(req.body.published) : !hit.version.publishedToAssetLib;
    hit.version.publishedToAssetLib = nextPublished;
    hit.version.publishedAt = nextPublished ? nowIso() : null;
    hit.version.publishedBy = nextPublished ? acc.displayName : null;
    hit.version.updatedAt = nowIso();
    recordAudit(
      acc.displayName,
      nextPublished ? 'PUBLISH_TO_ASSET_LIB' : 'UNPUBLISH_FROM_ASSET_LIB',
      hit.project.name,
      nextPublished ? `将成片「${vid}」一键归入品牌公共资产库` : `将成片「${vid}」从公共资产库移出（保留在原活动项目内）`,
    );
    res.json(buildVideoItemFor(hit.project, hit.version, 0));
  };

  router.post('/clients/:cid/campaigns/:campId/videos/:vid/publish-asset', handlePublishVideoToAssetLib);
  router.post('/clients/:cid/jobs/:id/publish-asset', handlePublishVideoToAssetLib);

  // ---------- Sub-Teams & Cross-Team Video Visibility Matrix ----------
  const buildSubTeamsPayload = (cid: string, acc: MemberAccount) => {
    const cTeams = subTeams.filter((t) => t.clientId === cid);
    const pairs = parsePairs(cid);
    const ownIds = getOwnSubTeamIds(acc, cid);
    const vis = getVisibleSubTeamIds(acc, cid);
    return {
      canManage: acc.role === 'ADMIN',
      mySubTeamIds: [...ownIds],
      visibleSubTeamIds: vis === 'ALL' ? 'ALL' : [...vis],
      visibilityPairs: pairs,
      subTeams: cTeams.map((t) => {
        const teamCampaigns = campaigns.filter((c) => c.clientId === cid && c.subTeamId === t.id);
        const teamProjects = projects.filter((p) => p.clientId === cid && resolveProjectSubTeamId(p) === t.id);
        let videoCount = 0;
        let publishedCount = 0;
        for (const p of teamProjects) {
          const vs = ensureVersionsFor(p);
          videoCount += vs.length;
          publishedCount += vs.filter((v) => v.publishedToAssetLib).length;
        }
        const sharedWithTeamIds = pairs
          .filter(([a, b]) => a === t.id || b === t.id)
          .map(([a, b]) => (a === t.id ? b : a));
        const leadAcc = t.leadUsername ? accountsStore.find((a) => a.username === t.leadUsername) : null;
        return {
          id: t.id,
          clientId: t.clientId,
          name: t.name,
          description: t.description,
          leadUsername: t.leadUsername,
          leadName: leadAcc?.displayName ?? null,
          memberUsernames: t.memberUsernames,
          members: t.memberUsernames
            .map((u) => accountsStore.find((a) => a.username === u))
            .filter((a): a is MemberAccount => !!a)
            .map((a) => ({ username: a.username, displayName: a.displayName, role: a.role, roleLabel: ROLE_LABEL[a.role] })),
          campaignCount: teamCampaigns.length,
          taskCount: teamProjects.length,
          videoCount,
          publishedCount,
          sharedWithTeamIds,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
        };
      }),
    };
  };

  router.get('/clients/:cid/sub-teams', (req, res) => {
    const acc = getActiveAccount()!;
    res.json(buildSubTeamsPayload(req.params.cid, acc));
  });

  router.post('/clients/:cid/sub-teams', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount()!;
    if (acc.role !== 'ADMIN') {
      return res.status(403).json({ message: '只有管理员可以新建分团队。解决方案：请联系品牌管理员协助创建分团队。' });
    }
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ message: '团队名称不能为空，例如「男鞋大促组」或「短剧投放组」。' });
    if (name.length > 60) return res.status(400).json({ message: '团队名称请控制在 60 字以内。' });
    if (subTeams.some((t) => t.clientId === cid && t.name.toLowerCase() === name.toLowerCase())) {
      return res.status(409).json({ message: `分团队「${name}」已存在，请更换其他团队名称。` });
    }
    const leadUsername = req.body?.leadUsername ? String(req.body.leadUsername).trim() : null;
    if (leadUsername && !accountsStore.some((a) => a.username === leadUsername)) {
      return res.status(400).json({ message: '指定的团队负责人不存在，请重新选择成员。' });
    }
    const rawMembers: string[] = Array.isArray(req.body?.memberUsernames)
      ? req.body.memberUsernames.map(String).filter((u: string) => accountsStore.some((a) => a.username === u))
      : [];
    const memberSet = new Set<string>(rawMembers);
    if (leadUsername) memberSet.add(leadUsername);
    const created: SubTeamRec = {
      id: `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      clientId: cid,
      name,
      description: String(req.body?.description || '').trim().slice(0, 300),
      leadUsername,
      memberUsernames: [...memberSet],
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    subTeams.push(created);
    recordAudit(acc.displayName, 'CREATE_SUB_TEAM', created.name, `新建分团队，包含 ${created.memberUsernames.length} 名成员（默认与其他分团队隔离）`);
    res.status(201).json(buildSubTeamsPayload(cid, acc));
  });

  router.put('/clients/:cid/sub-teams/visibility', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount()!;
    if (acc.role !== 'ADMIN') {
      return res.status(403).json({ message: '只有管理员可以调整分团队视频资产互见权限。解决方案：请联系品牌管理员配置。' });
    }
    const cTeamIds = new Set(subTeams.filter((t) => t.clientId === cid).map((t) => t.id));
    if (Array.isArray(req.body?.pairs)) {
      const next = new Set<string>();
      for (const pair of req.body.pairs) {
        if (Array.isArray(pair) && pair.length === 2) {
          const [a, b] = [String(pair[0]), String(pair[1])];
          if (a !== b && cTeamIds.has(a) && cTeamIds.has(b)) next.add(pairKey(a, b));
        }
      }
      subTeamVisibilityPairs[cid] = [...next];
      recordAudit(acc.displayName, 'UPDATE_TEAM_VISIBILITY', cid, `批量更新分团队视频资产互见规则（共 ${next.size} 组互见关系）`);
      return res.json(buildSubTeamsPayload(cid, acc));
    }
    const teamAId = String(req.body?.teamAId || '');
    const teamBId = String(req.body?.teamBId || '');
    const visible = Boolean(req.body?.visible);
    if (!teamAId || !teamBId || teamAId === teamBId || !cTeamIds.has(teamAId) || !cTeamIds.has(teamBId)) {
      return res.status(400).json({ message: '请选择两个不同的有效分团队来配置视频资产互见关系。' });
    }
    const key = pairKey(teamAId, teamBId);
    const current = new Set(subTeamVisibilityPairs[cid] ?? []);
    if (visible) current.add(key);
    else current.delete(key);
    subTeamVisibilityPairs[cid] = [...current];
    const nameA = subTeamNameOf(cid, teamAId) ?? teamAId;
    const nameB = subTeamNameOf(cid, teamBId) ?? teamBId;
    recordAudit(
      acc.displayName,
      'UPDATE_TEAM_VISIBILITY',
      `${nameA} ↔ ${nameB}`,
      visible ? `开启「${nameA}」与「${nameB}」视频生成资产互相可见` : `恢复「${nameA}」与「${nameB}」视频资产隔离`,
    );
    res.json(buildSubTeamsPayload(cid, acc));
  });

  router.put('/clients/:cid/sub-teams/:tid', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount()!;
    if (acc.role !== 'ADMIN') {
      return res.status(403).json({ message: '只有管理员可以修改分团队信息与成员配置。' });
    }
    const target = subTeams.find((t) => t.clientId === cid && t.id === req.params.tid);
    if (!target) return res.status(404).json({ message: '未找到该分团队，请刷新后重试。' });
    if (req.body?.name != null) {
      const nextName = String(req.body.name).trim();
      if (!nextName) return res.status(400).json({ message: '团队名称不能为空。' });
      if (subTeams.some((t) => t.clientId === cid && t.id !== target.id && t.name.toLowerCase() === nextName.toLowerCase())) {
        return res.status(409).json({ message: `分团队「${nextName}」已存在，请更换其他名称。` });
      }
      target.name = nextName.slice(0, 60);
    }
    if (req.body?.description != null) target.description = String(req.body.description).trim().slice(0, 300);
    if (req.body?.leadUsername !== undefined) {
      const lead = req.body.leadUsername ? String(req.body.leadUsername).trim() : null;
      if (lead && !accountsStore.some((a) => a.username === lead)) {
        return res.status(400).json({ message: '指定的负责人账号不存在。' });
      }
      target.leadUsername = lead;
    }
    if (Array.isArray(req.body?.memberUsernames)) {
      const set = new Set<string>(
        req.body.memberUsernames.map(String).filter((u: string) => accountsStore.some((a) => a.username === u)),
      );
      if (target.leadUsername) set.add(target.leadUsername);
      target.memberUsernames = [...set];
    }
    target.updatedAt = nowIso();
    recordAudit(acc.displayName, 'UPDATE_SUB_TEAM', target.name, `更新分团队设置，当前共 ${target.memberUsernames.length} 名成员`);
    res.json(buildSubTeamsPayload(cid, acc));
  });

  router.delete('/clients/:cid/sub-teams/:tid', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount()!;
    if (acc.role !== 'ADMIN') {
      return res.status(403).json({ message: '只有管理员可以删除分团队。' });
    }
    const idx = subTeams.findIndex((t) => t.clientId === cid && t.id === req.params.tid);
    if (idx < 0) return res.status(404).json({ message: '未找到该分团队，可能已被删除。' });
    const target = subTeams[idx];
    const linkedCampaigns = campaigns.filter((c) => c.clientId === cid && c.subTeamId === target.id);
    if (linkedCampaigns.length > 0) {
      return res.status(400).json({
        message: `分团队「${target.name}」下仍有 ${linkedCampaigns.length} 个活动项目，无法直接删除。解决方案：请先将这些活动项目调整到其他分团队后再删除。`,
      });
    }
    subTeams.splice(idx, 1);
    subTeamVisibilityPairs[cid] = (subTeamVisibilityPairs[cid] ?? []).filter(
      (k) => !k.split('|').includes(target.id),
    );
    recordAudit(acc.displayName, 'DELETE_SUB_TEAM', target.name, '删除空分团队并清理关联互见配置');
    res.json(buildSubTeamsPayload(cid, acc));
  });
  router.get('/clients/:cid/overview', (req, res) => {
    const cid = req.params.cid;
    res.json({
      projects: projects.filter((p) => p.clientId === cid).length,
      assets: assets.filter((a) => a.clientId === cid).length,
      activeJobs: 0,
      reviews: 1,
      events: teamEvents.slice(0, 10),
    });
  });
  router.get('/clients/:cid/metrics', (_req, res) => {
    res.json({ totalCost: 67800, netGmv: 220720, avgNetRoi: 3.25, rows: [] });
  });

  // Wire stateful project mutations + unified 1-point billing
  const findProj = (req: express.Request, res: express.Response) => {
    const p = projects.find((x) => x.id === req.params.pid && x.clientId === req.params.cid);
    if (!p) {
      res.status(404).json({ message: '未找到该项目，请返回项目列表刷新后重试' });
      return null;
    }
    return p;
  };

  router.put('/clients/:cid/projects/:pid/storyboard', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    if (Array.isArray(req.body?.shots)) {
      projectFlowState[p.id] = { ...(projectFlowState[p.id] ?? {}), shots: req.body.shots };
    }
    if (req.body?.confirmed != null) p.storyboardConfirmed = Boolean(req.body.confirmed);
    p.storyboardSaved = true;
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.post('/clients/:cid/projects/:pid/storyboard/draft', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    const charged = chargePoints(req.params.cid, 'SCRIPT', `复刻模式 AI 生成分镜草稿 · ${p.name}`);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    p.storyboardSaved = true;
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.post('/clients/:cid/projects/:pid/storyboard/reset', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    delete projectFlowState[p.id]?.shots;
    p.storyboardConfirmed = false;
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.post('/clients/:cid/projects/:pid/directions/generate', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    const charged = chargePoints(req.params.cid, 'SCRIPT', `生成创意方向与营销脚本 · ${p.name}`);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.put('/clients/:cid/projects/:pid/directions/:dir', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.post('/clients/:cid/projects/:pid/directions/:dir/regenerate', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    const charged = chargePoints(req.params.cid, 'SCRIPT', `重新生成创意方向 · ${p.name}`);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.put('/clients/:cid/projects/:pid/directions/:dir/storyboard', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    if (req.body?.confirmed != null) p.storyboardConfirmed = Boolean(req.body.confirmed);
    p.storyboardSaved = true;
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.post('/clients/:cid/projects/:pid/directions/:dir/storyboard/rewrite', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    const charged = chargePoints(req.params.cid, 'SCRIPT', `AI 重写方向分镜 · ${p.name}`);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.post('/clients/:cid/projects/:pid/one-click/plan', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    const charged = chargePoints(req.params.cid, 'SCRIPT', `简易模式 AI 策划分镜 · ${p.name}`);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    p.storyboardConfirmed = true;
    p.storyboardSaved = true;
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  const createVersionHandler = (req: express.Request, res: express.Response, labelPrefix: string) => {
    const p = findProj(req, res);
    if (!p) return;
    const count = Math.max(1, Math.min(3, Number(req.body?.count) || 1));
    const vs = ensureVersionsFor(p);
    const baseNo = (vs[0]?.no ?? 0) + 1;
    const firstId = `job-${p.id}-v${baseNo}`;
    const charged = chargePoints(req.params.cid, 'VIDEO', `${labelPrefix}（${count} 版）· ${p.name}`, UNIFIED_POINT_COST * count, 'COMMITTED', firstId);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    const segs = Array.isArray(req.body?.segments) && req.body.segments.length
      ? req.body.segments
      : [
          { key: 's1', title: '第 1 镜 · 0–4s', text: '商品核心卖点近景特写开场，快速抓停划走手指' },
          { key: 's2', title: '第 2 镜 · 4–11s', text: '真实场景穿搭实测，对比强化产品优势' },
          { key: 's3', title: '第 3 镜 · 11–15s', text: '现货库存展示，柔和引导小黄车下单' },
        ];
    let firstCreated: VersionRec | null = null;
    for (let i = 0; i < count; i++) {
      const no = baseNo + i;
      const ver: VersionRec = {
        id: `job-${p.id}-v${no}`,
        no,
        jobNo: no,
        status: 'SUCCEEDED',
        message: '出片完成',
        progress: 100,
        submitted: true,
        hasOutput: true,
        exportState: 'NONE',
        createdAt: nowIso(),
        updatedAt: nowIso(),
        ratio: p.ratio,
        resolution: p.resolution,
        duration: p.duration,
        note: String(req.body?.note || `${labelPrefix} · 第 ${no} 版`),
        basedOn: req.body?.basedOn || null,
        carriedReasons: [],
        segments: segs,
        verdict: null,
      };
      vs.unshift(ver);
      if (!firstCreated) firstCreated = ver;
    }
    p.status = 'REVIEW';
    p.updatedAt = nowIso();
    res.status(201).json(firstCreated);
  };

  router.post('/clients/:cid/projects/:pid/one-click/run', (req, res) => createVersionHandler(req, res, '简易模式 AI 视频生成'));
  router.post('/clients/:cid/projects/:pid/versions', (req, res) => createVersionHandler(req, res, 'AI 视频出片'));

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

  const resolveDirectKnowledge = (
    cid: string,
    ruleIds: string[] | undefined,
    memeIds: string[] | undefined,
    applyGuardWords: boolean,
    textsToCheck: string[],
  ) => {
    const allRules = (presets[cid] ?? []).filter((r) => r.kind === 'RULE');
    const selectedRules = Array.isArray(ruleIds)
      ? allRules.filter((r) => ruleIds.includes(r.id))
      : allRules.filter((r) => r.enabled).slice(0, 3);
    const allMemes = memes[cid] ?? [];
    const selectedMemes = Array.isArray(memeIds) ? allMemes.filter((m) => memeIds.includes(m.id)) : [];
    const allGuards = applyGuardWords ? guardWords[cid] ?? [] : [];
    const joined = textsToCheck.filter(Boolean).join('\n');
    const guardHits = allGuards
      .filter((g) => g.word && joined.includes(g.word))
      .map((g) => ({ id: g.id, word: g.word, kind: g.kind, note: g.note }));

    const appliedKnowledge = [
      ...selectedRules.map((r) => ({ id: r.id, name: r.name, type: 'RULE' as const, category: r.category, content: r.content })),
      ...selectedMemes.map((m) => ({ id: m.id, name: `热梗 · ${m.name}`, type: 'MEME' as const, category: 'MEME', content: m.meaning })),
    ];
    return { selectedRules, selectedMemes, allGuards, guardHits, appliedKnowledge };
  };

  const buildDirectShots = (opts: {
    cid: string;
    mode: ProjectRec['mode'];
    prodAsset: AssetRec;
    modelAsset: AssetRec | null;
    sceneAsset: AssetRec | null;
    refAsset: AssetRec | null;
    duration: number;
    ratio: string;
    promptText: string;
    promptSource?: 'user' | 'ai' | 'empty';
    productKnowledge?: string;
    channel: string;
    styleTone: string;
    shootStyle: string;
    voiceMode: string;
    voiceLabel: string;
    bgmLabel: string;
    subtitleStyle: string;
    brandExclusiveOnly: boolean;
    localFolderNote: string;
    audienceAngle: string;
    remakeStyle: string;
    storySetup: string;
    includeKeyframes: boolean;
    selectedRules: { name: string; content: string }[];
    selectedMemes: { name: string; meaning: string }[];
  }): { shots: DirectStudioShot[]; compiledPrompt: string } => {
    const {
      cid,
      mode,
      prodAsset,
      modelAsset,
      sceneAsset,
      refAsset,
      duration,
      ratio,
      promptText,
      channel,
      styleTone,
      shootStyle,
      voiceMode,
      voiceLabel,
      bgmLabel,
      subtitleStyle,
      brandExclusiveOnly,
      localFolderNote,
      audienceAngle,
      remakeStyle,
      storySetup,
      includeKeyframes,
      selectedRules,
      selectedMemes,
    } = opts;

    const prodName = String(prodAsset.metadata?.productName || prodAsset.name || '商品');
    const skuKey = prodAsset.metadata?.sku ? String(prodAsset.metadata.sku) : '';
    const isSilent = voiceMode === 'SILENT';
    const isMusicOnly = voiceMode === 'MUSIC_ONLY';
    const shootStyleLabelMap: Record<string, string> = {
      AUTO: 'AI 自动择优',
      TVC: 'TVC 商业大片',
      TALKING: '口播带货',
      UGC: '素人种草',
      TEST: '痛点实测',
    };
    const subtitleLabelMap: Record<string, string> = {
      AUTO: 'AI 自动匹配花字',
      DYNAMIC: '爆量花字',
      CLEAN: '极简字幕',
      NONE: '无花字纯画面',
    };
    const shootStyleText = shootStyleLabelMap[shootStyle] || shootStyle || 'AI 自动择优';
    const subtitleText = subtitleLabelMap[subtitleStyle] || subtitleStyle || 'AI 自动匹配花字';
    const sceneSnippet = sceneAsset ? `场景锚定「${sceneAsset.name}」` : '';
    const brandGuardShotNote = brandExclusiveOnly
      ? '【严禁出现其他品牌 Logo 或竞品特征，仅允许本品牌商品出镜】'
      : '【允许无 Logo 纯色基础穿搭补全画面，仍禁止第三方品牌标识】';

    // 收集可用于出镜图预览的真实品牌资产图池（商品同款图 + 场景图 + 模特图 + 品牌其他商品图）
    const productPool = assets
      .filter(
        (a) =>
          a.clientId === cid &&
          a.kind === 'PRODUCT' &&
          (a.id === prodAsset.id || (skuKey && String(a.metadata?.sku || '') === skuKey)),
      )
      .map((a) => a.id);
    const visualPool = [
      ...productPool,
      ...(sceneAsset ? [sceneAsset.id] : []),
      ...(modelAsset ? [modelAsset.id] : []),
      ...assets.filter((a) => a.clientId === cid && a.kind === 'PRODUCT' && !productPool.includes(a.id)).slice(0, 4).map((a) => a.id),
    ];

    const shotCount =
      duration <= 5 ? 1 : duration <= 9 ? 2 : duration <= 15 ? 3 : duration <= 25 ? 4 : duration <= 35 ? 5 : 6;
    const step = Math.max(1, Math.floor(duration / shotCount));
    const ruleSummary = selectedRules.length ? selectedRules.map((r) => `【${r.name}】`).join(' ') : '品牌默认转化节奏';
    const memeSnippet = selectedMemes.length ? `自然融入热梗「${selectedMemes[0].name}」` : '';
    const refText = refAsset ? `对标参考片「${refAsset.name}」` : localFolderNote ? `参考${localFolderNote}` : '';
    const gid = String(prodAsset.metadata?.productGroupId || prodAsset.metadata?.groupId || prodAsset.id);
    const storedSpec = productSpecs[gid] as
      | { material?: string; intro?: string; points?: string[]; painScene?: string }
      | undefined;
    const fallbackSpecFacts = [
      storedSpec?.intro,
      storedSpec?.material ? `材质：${storedSpec.material}` : '',
      storedSpec?.points?.length ? `卖点：${storedSpec.points.slice(0, 3).join('、')}` : '',
      storedSpec?.painScene ? `场景：${storedSpec.painScene}` : '',
    ]
      .filter(Boolean)
      .join('；');
    const resolvedProductKnowledge = (opts.productKnowledge || '').trim() || fallbackSpecFacts;
    const isUserDirect = Boolean(promptText) && opts.promptSource !== 'ai';
    // 三级优先级：1.用户输入 > 2.商品库解析知识 > 3.AI创意方向
    const corePoint = isUserDirect
      ? promptText
      : resolvedProductKnowledge || promptText || `突出「${prodName}」核心质感与上身实测表现`;
    const ratioDesc =
      ratio === '9:16'
        ? '9:16 抖音竖屏'
        : ratio === '3:4'
          ? '3:4 种草竖幅'
          : ratio === '1:1'
            ? '1:1 方形画幅'
            : ratio === '4:3'
              ? '4:3 经典横幅'
              : '16:9 宽屏横幅';

    const templatesByMode: Partial<
      Record<ProjectRec['mode'], { title: string; cam: string; vis: string; line: string; kfStyle: string }[]>
    > = {
      ONE_CLICK: [
        {
          title: '黄金 3 秒痛点抓停',
          cam: shootStyle === 'TVC' ? '电影滑轨推近 · 高对比商业布光' : '快速推近特写 · 手持轻晃真实感',
          vis: `${ratioDesc}（${shootStyleText}）开场，${sceneSnippet ? `${sceneSnippet}，` : ''}${modelAsset ? `模特「${modelAsset.name}」` : '第一视角'}展示「${prodName}」，直接切入卖点：${corePoint.slice(0, 42)}。${brandGuardShotNote}`,
          line: `还在纠结选哪款？看这件「${prodName}」，${corePoint.slice(0, 26)}！`,
          kfStyle: '主视觉强对比抓停构图',
        },
        {
          title: '核心卖点近景实测',
          cam: '45° 环绕细节微距 · 自然窗光',
          vis: `近景特写「${prodName}」材质纹理与上身/上脚弹性表现，${shootStyleText}节奏，${memeSnippet || '画面干净无多余杂物'}`,
          line: `拉近看细节质感，日常通勤一整天都不累，口碑真不是吹的。`,
          kfStyle: '微距材质高光特写',
        },
        {
          title: '多场景代入对比',
          cam: '中景跟拍转场 · 街景虚化',
          vis: `${sceneSnippet ? `在「${sceneAsset?.name}」及日常动线中` : '真实室外通勤与室内休闲双场景快切'}呈现「${prodName}」百搭效果${audienceAngle ? `，精准打中${audienceAngle}` : ''}。${brandGuardShotNote}`,
          line: `上班通勤、周末出街一套搞定，完全不用费心搭配。`,
          kfStyle: '双场景自然光实拍',
        },
        {
          title: '信任背书与口碑强化',
          cam: '稳态中近景 · 干净浅色背景',
          vis: `展示产品关键结构与做工走线，${subtitleStyle === 'NONE' ? '无花字纯净画面呈现' : `按「${subtitleText}」规范弹出「${channel}」高转化利益点`}`,
          line: `同价位里把细节做到这个程度的真不多见，闭眼冲不踩雷。`,
          kfStyle: '质感细节与背书构图',
        },
        {
          title: '限时转化自然收尾',
          cam: '缓缓拉远定格 · 柔光落版',
          vis: `产品主体居中稳态定格，${isSilent ? '全程无声纯视觉收口' : voiceLabel ? `${voiceLabel}加速收口` : '节奏明快收尾'}，自然承接${channel}下单引导`,
          line: `现在活动价刚放出来，趁尺码齐全赶紧点击下方抢先锁定！`,
          kfStyle: '转化收口定格画面',
        },
        {
          title: '尾帧福利复盘强化',
          cam: '定格微推 · 高对比字幕留白',
          vis: `底部留出商品卡安全区，主体高清展示「${prodName}」全貌`,
          line: `点击左下角即可查看专属档期优惠，错过再等半年。`,
          kfStyle: '电商安全区定格构图',
        },
      ],
      FRAMEWORK: [
        {
          title: 'Hook · 人群痛点反常识开场',
          cam: shootStyle === 'TVC' ? '广角推拉 · 商业影棚质感' : '广角微俯切特写 · 强视觉反差',
          vis: `${ratioDesc}（${shootStyleText}），${sceneSnippet ? `${sceneSnippet}，` : ''}面向「${audienceAngle || '核心高潜人群'}」用反常识对比场景引出「${prodName}」：${corePoint.slice(0, 44)}。${brandGuardShotNote}`,
          line: `别再花冤枉钱了！专门给${audienceAngle || '挑剔党'}准备的「${prodName}」实测来了。`,
          kfStyle: '导演级反差构图',
        },
        {
          title: 'Proof · 材质与结构拆解实证',
          cam: '滑轨慢推微距 · 商业影棚布光',
          vis: `严格遵循${ruleSummary}，特写「${prodName}」核心工艺结构，${modelAsset ? `模特「${modelAsset.name}」现场演示` : '手部按压/细节特写'}`,
          line: `直接上手实测给你看，这个做工和支撑回弹，比普通款高出一个量级。`,
          kfStyle: '商业布光微距拆解',
        },
        {
          title: 'Scene · 真实穿戴体验沉浸',
          cam: '稳定器跟拍 · 电影感景深',
          vis: `${shootStyleText}视觉语言，${sceneSnippet ? `置身「${sceneAsset?.name}」` : '在真实生活动线中'}展现「${prodName}」舒适度与轮廓线条${memeSnippet ? `，${memeSnippet}` : ''}。${brandGuardShotNote}`,
          line: `实际走上一整天就知道差别有多大，轻便、利落、越看越耐看。`,
          kfStyle: '电影感景深跟拍',
        },
        {
          title: 'Compare · 同类横向痛点对比',
          cam: '分屏/切镜对比 · 清晰信息层级',
          vis: `突出「${prodName}」相较常规款的核心优势，契合${channel}投流完播曲线`,
          line: `对比下来谁更值得入手一眼明了，省心又显质感。`,
          kfStyle: '对比分镜高可读构图',
        },
        {
          title: 'Trust · 品牌专业背书',
          cam: '中景平拍 · 干净极简光影',
          vis: `全景呈现产品与人物整体造型，${brandGuardShotNote}`,
          line: `老粉回购率这么高，靠的就是实打实的细节体验。`,
          kfStyle: '品牌级纯净中景',
        },
        {
          title: 'CTA · 精准人群行动指令',
          cam: '定格微拉 · 留白商品卡位',
          vis: `黄金构图定格「${prodName}」，${isSilent ? '静音高对比落版' : voiceLabel || '沉稳清晰口播'}给出限时利益点引导`,
          line: `趁着这次活动专属礼遇，点击下方卡片把心仪尺码先带回家。`,
          kfStyle: '转化黄金定格',
        },
      ],
      REMAKE: [
        {
          title: '复刻第 1 镜 · 原片同款节奏抓停',
          cam: '对齐原片前 3 秒运镜与切点',
          vis: `${ratioDesc}（${shootStyleText}），${refText || '对标爆款参考视频'}，${sceneSnippet ? `${sceneSnippet}，` : ''}按「${remakeStyle || '换场景与商品主体'}」策略替换为「${prodName}」，保留原片强吸睛动作：${corePoint.slice(0, 38)}。${brandGuardShotNote}`,
          line: `刷到同款爆火节奏别划走！换上我们这件「${prodName}」效果更绝！`,
          kfStyle: '爆款首帧节奏复刻',
        },
        {
          title: '复刻第 2 镜 · 丝滑转场切入商品特写',
          cam: '匹配原片卡点转场 · 动作衔接',
          vis: `承接上一镜动作卡点，平滑切出「${prodName}」核心细节与版型，${modelAsset ? `由模特「${modelAsset.name}」演绎` : '实景自然光呈现'}`,
          line: `重点看这个上身质感，完全保留爆款氛围，细节还全面升级。`,
          kfStyle: '卡点转场商品特写',
        },
        {
          title: '复刻第 3 镜 · 卖点强化改编段',
          cam: '中景快切 2–3 镜 · 紧凑节奏',
          vis: `结合${ruleSummary}完成本土化带货改编，突出「${corePoint.slice(0, 34)}」${memeSnippet ? `，${memeSnippet}` : ''}`,
          line: `难怪能成为爆款模板，把实用卖点讲透才是真高转化。`,
          kfStyle: '快切改编实拍画面',
        },
        {
          title: '复刻第 4 镜 · 上身多角度展示',
          cam: '360° 轻转展示 · 干净背景',
          vis: `多角度呈现「${prodName}」轮廓与材质光泽，${brandGuardShotNote}`,
          line: `正面侧面都好看，不管什么风格都能轻松驾驭。`,
          kfStyle: '多角度质感展示',
        },
        {
          title: '复刻第 5 镜 · 爆款收口促转化',
          cam: '快推定格 · 强视觉落版',
          vis: `复刻高完播收尾节奏，配合${channel}下单引导自然收口`,
          line: `同款活动库存不多，点下方链接直接锁定同款！`,
          kfStyle: '爆款促单定格帧',
        },
        {
          title: '复刻第 6 镜 · 尾帧福利补刀',
          cam: '稳态定格 · 安全区留白',
          vis: `保留品牌高级感尾帧，商品清晰居中展示`,
          line: `现在拍下立享限时礼遇，手慢无！`,
          kfStyle: '品牌尾帧留白构图',
        },
      ],
      STORY: [
        {
          title: '第 1 场 · 人物出场与冲突起势',
          cam: '电影感中近景 · 自然对话机位',
          vis: `${ratioDesc}（${shootStyleText}），${sceneSnippet ? `${sceneSnippet}，` : ''}剧情设定：${storySetup || '职场/日常高频尴尬场景突发，主角面临急需救场的局面'}；自然埋下「${prodName}」伏笔。${brandGuardShotNote}`,
          line: `“完了，十分钟后就要上台/出门，怎么偏偏这时候掉链子！”`,
          kfStyle: '短剧冲突开场机位',
        },
        {
          title: '第 2 场 · 情绪升级与转折触发',
          cam: '正反打切镜 · 节奏提速',
          vis: `矛盾推高，${modelAsset ? `主角「${modelAsset.name}」` : '搭档'}递出「${prodName}」，引出核心卖点：${corePoint.slice(0, 38)}`,
          line: `“别慌，换上我这件「${prodName}」试试，保准一秒救场！”`,
          kfStyle: '双人正反打转折帧',
        },
        {
          title: '第 3 场 · 商品高光反转时刻',
          cam: '慢动作特写推镜 · 逆光氛围感',
          vis: `高光呈现「${prodName}」质感与上身惊艳效果，完成剧情爽感反转${memeSnippet ? `，${memeSnippet}` : ''}。${brandGuardShotNote}`,
          line: `“天呐，这脚感/版型也太绝了吧，跟换了个人似的！”`,
          kfStyle: '高光反转慢动作帧',
        },
        {
          title: '第 4 场 · 自然种草答疑',
          cam: '轻松手持跟拍 · 生活化对话',
          vis: `借角色对话自然带出「${prodName}」材质、透气/耐穿与价格惊喜，遵循${ruleSummary}`,
          line: `“快把链接发我，难怪你最近每天都在穿它！”`,
          kfStyle: '生活化自然种草帧',
        },
        {
          title: '第 5 场 · 幽默彩蛋与福利揭晓',
          cam: '轻松双人中景 · 节奏轻快',
          vis: `短剧轻松收尾，顺势亮出${channel}专属活动礼遇，不生硬不跳戏`,
          line: `“链接就在左下角，听说今天活动价最划算，赶紧冲！”`,
          kfStyle: '短剧彩蛋福利帧',
        },
        {
          title: '第 6 场 · 剧情落版定格',
          cam: '定格柔光 · 产品特写叠化',
          vis: `主角微笑定格叠化至「${prodName}」高清产品图，承接点击转化`,
          line: `点击下方立即拥有同款主角装备！`,
          kfStyle: '剧终商品定格帧',
        },
      ],
    };

    const list = templatesByMode[mode] ?? templatesByMode.ONE_CLICK ?? [];
    const shots: DirectStudioShot[] = [];
    for (let i = 0; i < shotCount; i++) {
      const startSec = i * step;
      const endSec = i === shotCount - 1 ? duration : Math.min(duration, (i + 1) * step);
      const tpl = list[i % list.length];
      shots.push({
        key: `s${i + 1}`,
        index: i + 1,
        title: tpl.title,
        startSec,
        endSec,
        cameraNote: tpl.cam,
        visualPrompt: tpl.vis,
        spokenText: isSilent
          ? '（无声版本 · 无口播台词，纯画面与视觉节奏承接）'
          : isMusicOnly
            ? '（纯音乐节奏版 · 无人声口播，由 BGM 与画面字幕承接）'
            : tpl.line,
        keyframeAssetId: includeKeyframes ? visualPool[i % Math.max(1, visualPool.length)] ?? prodAsset.id : null,
        keyframeStyle: tpl.kfStyle,
        redrawCount: 0,
      });
    }

    const headerLines = [
      `【全局导演提示词】产品：${prodName}｜规格：${ratio} · ${duration}s · ${channel} · ${shootStyleText}`,
      isUserDirect ? `【1·用户核心创意（最高优先）】${promptText}` : '',
      resolvedProductKnowledge
        ? `【${isUserDirect ? '2' : '1'}·商品库解析知识】${resolvedProductKnowledge}`
        : '',
      !isUserDirect && promptText ? `【2·灵感乍现（AI 创意方向）】${promptText}` : '',
      brandExclusiveOnly
        ? '【品牌独占出镜护栏：已开启】严禁画面出现任何第三方竞品品牌 Logo、标志性徽标或竞品特征，仅允许本品牌商品出镜。'
        : '【品牌独占出镜护栏：已关闭】允许搭配无 Logo 纯色基础款服饰补足全身穿搭，仍禁止第三方明显品牌标识。',
      modelAsset ? `出镜模特：${modelAsset.name}` : '出镜模特：AI 自动匹配',
      sceneAsset ? `拍摄场景：${sceneAsset.name}` : '拍摄场景：AI 自动匹配',
      isSilent ? '音频方案：无声版本（静音输出）' : `配音方案：${voiceLabel || 'AI 自动匹配'}`,
      bgmLabel ? `BGM 音乐：${bgmLabel}` : '',
      `花字与字幕：${subtitleText}`,
      styleTone && styleTone !== shootStyleText ? `风格基调：${styleTone}` : '',
      audienceAngle ? `目标人群与角度：${audienceAngle}` : '',
      remakeStyle ? `复刻改编方向：${remakeStyle}` : '',
      storySetup ? `短剧人设与冲突：${storySetup}` : '',
      selectedRules.length ? `已注入知识规则：${selectedRules.map((r) => r.name).join('、')}` : '',
      selectedMemes.length ? `已融合热梗：${selectedMemes.map((m) => m.name).join('、')}` : '',
    ].filter(Boolean);

    const shotLines = shots.map(
      (s) =>
        `[${s.startSec}–${s.endSec}s ${s.title}] 运镜：${s.cameraNote}｜画面：${s.visualPrompt}｜台词：${s.spokenText}`,
    );

    return {
      shots,
      compiledPrompt: [...headerLines, '', ...shotLines].join('\n'),
    };
  };

  // 灵感乍现（三级优先级：用户输入最高 > 商品库解析细节 > AI 随机创意方向）
  router.post('/clients/:cid/direct-studio/rewrite-prompt', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount();
    if (!acc) return res.status(401).json({ message: '登录状态已失效，请重新登录后再试。' });

    const rawPrompt = String(req.body?.prompt || '').trim().slice(0, 600);
    const promptSource = String(req.body?.promptSource || (rawPrompt ? 'user' : 'ai'));
    const productKnowledge = String(req.body?.productKnowledge || '').trim().slice(0, 420);
    const mode = String(req.body?.mode || 'ONE_CLICK').toUpperCase();
    const shootStyle = String(req.body?.shootStyle || 'AUTO').toUpperCase();
    const channel = String(req.body?.channel || '抖音').trim();
    const duration = Math.max(3, Math.min(45, Math.round(Number(req.body?.duration) || 15)));
    const brandExclusiveOnly = req.body?.brandExclusiveOnly !== false;
    const attempt = Math.max(0, Math.floor(Number(req.body?.attempt) || 0));

    const prodAnchor = String(req.body?.productAnchorId || '').trim();
    const prodAsset = prodAnchor ? assets.find((a) => a.clientId === cid && a.id === prodAnchor) : null;
    const gid = prodAsset
      ? String(prodAsset.metadata?.productGroupId || prodAsset.metadata?.groupId || prodAsset.id)
      : '';
    const storedSpec = gid
      ? (productSpecs[gid] as
          | { material?: string; intro?: string; points?: string[]; painScene?: string }
          | undefined)
      : undefined;
    const namesInput = Array.isArray(req.body?.productNames)
      ? req.body.productNames.map(String).filter(Boolean)
      : [];
    const prodName =
      namesInput.length > 1
        ? `${namesInput[0]}等${namesInput.length}款商品`
        : namesInput[0] || String(prodAsset?.metadata?.productName || prodAsset?.name || '主推商品');

    const knowledgeBrief =
      productKnowledge ||
      [
        storedSpec?.points?.slice(0, 2).join('、'),
        storedSpec?.material ? `${storedSpec.material}` : '',
        storedSpec?.painScene || '',
      ]
        .filter(Boolean)
        .join('，') ||
      `「${prodName}」材质质感与实穿体验`;

    const isRefiningUser = Boolean(rawPrompt) && promptSource === 'user';
    const baseSeed = isRefiningUser ? rawPrompt : knowledgeBrief;
    const stylePrefix =
      shootStyle === 'TVC'
        ? '商业质感大片节奏：'
        : shootStyle === 'TALKING'
          ? '高密度口播带货节奏：'
          : shootStyle === 'UGC'
            ? '素人真实生活种草视角：'
            : shootStyle === 'TEST'
              ? '硬核对比实测视角：'
              : '';
    const exclusiveTail = brandExclusiveOnly ? '全程保持纯净本品牌视觉，无其他竞品 Logo 干扰。' : '';

    const modeTemplates: { label: string; text: string }[] = isRefiningUser
      ? [
          {
            label: '用户创意强化 · 强抓停节奏',
            text: `${stylePrefix}严格围绕「${rawPrompt}」展开：前 3 秒直接抛出核心看点抓停，中段结合商品库细节（${knowledgeBrief.slice(0, 68)}）近景特写印证「${prodName}」实力，结尾自然承接${channel}下单转化（${duration}s）。${exclusiveTail}`,
          },
          {
            label: '用户创意强化 · 实测质感表达',
            text: `${stylePrefix}紧扣你的创意方向「${rawPrompt}」，用第一视角实拍「${prodName}」关键细节并融入商品库卖点（${knowledgeBrief.slice(0, 64)}），节奏利落不跑偏，适配${channel}高完播结构。${exclusiveTail}`,
          },
        ]
      : mode === 'STORY'
        ? [
            {
              label: '尴尬救场反转',
              text: `${stylePrefix}前 3 秒用高频通勤/社交尴尬痛点瞬间抓停，中段搭档递出「${prodName}」一秒反转救场，自然呈现${baseSeed.slice(0, 72)}，结尾顺势带出${channel}限时礼遇（${duration}s）。${exclusiveTail}`,
            },
            {
              label: '闺蜜/搭档真香打脸',
              text: `${stylePrefix}以双人审美或实用性分歧开场质疑「${prodName}」，现场上身实测验证「${baseSeed.slice(0, 70)}」后当场真香反转，契合${channel}剧情高完播转化逻辑。${exclusiveTail}`,
            },
          ]
        : mode === 'REMAKE'
          ? [
              {
                label: '爆款结构换品强化',
                text: `${stylePrefix}保留参考片前 3 秒强抓停动作与卡点转场，主角替换为「${prodName}」，中段聚焦商品库细节（${baseSeed.slice(0, 68)}）补足微距特写，尾帧提速承接${channel}转化。${exclusiveTail}`,
              },
              {
                label: '节奏提速高转化改编',
                text: `${stylePrefix}沿用原片情绪曲线并提速 15% 切镜，开场直击痛点，中段多角度展现「${prodName}」核心优势（${baseSeed.slice(0, 68)}），结尾强对比引导点击商品卡。${exclusiveTail}`,
              },
            ]
          : [
              {
                label: '黄金3秒痛点对比',
                text: `${stylePrefix}前 3 秒用日常痛点反差瞬间抓停，中段 45° 近景特写印证「${prodName}」商品库核心亮点（${baseSeed.slice(0, 76)}），串联真实生活动线建立信任，尾帧引出${channel}限时礼遇（${duration}s）。${exclusiveTail}`,
              },
              {
                label: '第一视角硬核实测',
                text: `${stylePrefix}开场第一视角拿取「${prodName}」抛出反常识测试悬念，用直观微距与上身实测验证「${baseSeed.slice(0, 76)}」，节奏干脆无废话，最后 3 秒定格全貌引导${channel}锁单。${exclusiveTail}`,
              },
              {
                label: '一镜到底沉浸种草',
                text: `${stylePrefix}采用自然光真实通勤/出街动线切入，围绕「${baseSeed.slice(0, 76)}」演绎「${prodName}」百搭质感与实用细节，口吻松弛像朋友安利，顺滑承接${channel}点击转化。${exclusiveTail}`,
              },
              {
                label: '微距工艺质感拆解',
                text: `${stylePrefix}先给 2 秒高质感微距材质特写吸睛，逐层拆解「${prodName}」做工与实拍证据（${baseSeed.slice(0, 74)}），用客观细节建立高客单信任感，结尾自然收口引导加购。${exclusiveTail}`,
              },
              {
                label: '高频痛点情绪共鸣',
                text: `${stylePrefix}从用户最在意的踩雷烦恼切入引起共鸣，顺势展示「${prodName}」如何逐项化解痛点（${baseSeed.slice(0, 74)}），中后段强化真实口碑与复购理由，收口引导${channel}立享福利。${exclusiveTail}`,
              },
            ];

    // 融合随机偏移与点击计数，确保每次点击都带来真正有新鲜感的创意方向且不连续重复
    const randomOffset = Math.floor(Math.random() * modeTemplates.length);
    const pickedIdx =
      attempt === 0
        ? randomOffset
        : (attempt + (randomOffset === 0 ? 1 : randomOffset)) % modeTemplates.length;
    const picked = modeTemplates[pickedIdx];
    res.json({
      rewrittenPrompt: picked.text.slice(0, 600),
      angleLabel: picked.label,
    });
  });

  // 直达制作台第 1 步（可选防废片门控）：0 视频积分生成可审核提示词 + 可选分镜出镜图关键帧
  router.post('/clients/:cid/direct-studio/preview', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount();
    if (!acc) return res.status(401).json({ message: '登录状态已失效，请重新登录后再试。' });

    const rawMode = String(req.body?.mode || 'ONE_CLICK').toUpperCase();
    const mode = (['ONE_CLICK', 'FRAMEWORK', 'REMAKE', 'STORY'].includes(rawMode) ? rawMode : 'ONE_CLICK') as ProjectRec['mode'];

    const prodAnchor = String(req.body?.productAnchorId || '').trim();
    const prodAsset = assets.find((a) => a.clientId === cid && a.id === prodAnchor);
    if (!prodAnchor || !prodAsset) {
      return res.status(400).json({ message: '请先选择关联商品 SKU，再生成提示词预览。' });
    }

    const referenceAssetId = req.body?.referenceAssetId ? String(req.body.referenceAssetId) : null;
    const localFolderNote = String(req.body?.localFolderNote || '').trim().slice(0, 200);
    if (mode === 'REMAKE' && !referenceAssetId && !localFolderNote) {
      return res.status(400).json({ message: '复刻模式需先选定参考视频（支持参考视频库或本机文件夹），再生成改编提示词。' });
    }

    const family = req.body?.videoFamily === 'happy-wan' ? 'happy-wan' : 'seedance-2.5';
    const maxSec = family === 'happy-wan' ? 45 : 30;
    const duration = Math.round(Number(req.body?.duration) || 15);
    if (!Number.isFinite(duration) || duration < 3 || duration > 45) {
      return res.status(400).json({ message: '视频时长滑块范围为 3 秒至 45 秒，请重新调整。' });
    }
    if (duration > maxSec) {
      return res.status(400).json({
        message: `当前所选模型（Seedance 2.5）最长支持 ${maxSec} 秒，无法预览 ${duration} 秒脚本。解决方案：请将时长滑块调至 30s 以内，或在模型下拉中切换至 Happy Wan。`,
      });
    }

    const requestedCampId = req.body?.campaignId ? String(req.body.campaignId) : null;
    const targetCampaign = requestedCampId
      ? campaigns.find((c) => c.id === requestedCampId && c.clientId === cid)
      : null;
    if (requestedCampId && !targetCampaign) {
      return res.status(404).json({ message: '所选归属活动项目不存在，请刷新后重新选择。' });
    }
    if (targetCampaign && !canEditSubTeamScope(acc, cid, targetCampaign.subTeamId)) {
      return res.status(403).json({
        message: '您当前仅可查看该跨团队活动项目，无法向他人分团队活动发起创作。解决方案：请改选您所属分团队的活动项目。',
      });
    }

    const validRatios = ['9:16', '3:4', '1:1', '4:3', '16:9'];
    const rawRatio = String(req.body?.ratio || '9:16');
    const ratio = validRatios.includes(rawRatio) ? rawRatio : '9:16';
    const promptText = String(req.body?.prompt || '').trim().slice(0, 1200);
    const promptSource: 'user' | 'ai' | 'empty' =
      req.body?.promptSource === 'ai'
        ? 'ai'
        : req.body?.promptSource === 'user'
          ? 'user'
          : promptText
            ? 'user'
            : 'empty';
    const productKnowledge = String(req.body?.productKnowledge || '').trim().slice(0, 800);
    const customCompiledPrompt = String(req.body?.customCompiledPrompt || '').trim().slice(0, 4000);
    const channel = String(req.body?.channel || '抖音').trim().slice(0, 40);
    const styleTone = String(req.body?.styleTone || '高转化口播测评').trim().slice(0, 40);
    const shootStyle = String(req.body?.shootStyle || 'AUTO').trim().slice(0, 30);
    const voiceMode = String(req.body?.voiceMode || 'AUTO').trim().slice(0, 30);
    const voiceLabel = String(req.body?.voiceLabel || '').trim().slice(0, 50);
    const bgmAssetId = req.body?.bgmAssetId ? String(req.body.bgmAssetId) : null;
    const bgmAsset = bgmAssetId ? assets.find((a) => a.clientId === cid && a.id === bgmAssetId) ?? null : null;
    const bgmLabel = String(req.body?.bgmLabel || bgmAsset?.name || 'AI 自动匹配').trim().slice(0, 60);
    const subtitleStyle = String(req.body?.subtitleStyle || 'AUTO').trim().slice(0, 30);
    const brandExclusiveOnly = req.body?.brandExclusiveOnly !== false;
    const audienceAngle = String(req.body?.audienceAngle || '').trim().slice(0, 160);
    const remakeStyle = String(req.body?.remakeStyle || '').trim().slice(0, 120);
    const storySetup = String(req.body?.storySetup || '').trim().slice(0, 400);
    const modelAssetId = req.body?.modelAssetId ? String(req.body.modelAssetId) : null;
    const sceneAssetId = req.body?.sceneAssetId ? String(req.body.sceneAssetId) : null;
    const modelAsset = modelAssetId ? assets.find((a) => a.clientId === cid && a.id === modelAssetId) ?? null : null;
    const sceneAsset = sceneAssetId ? assets.find((a) => a.clientId === cid && a.id === sceneAssetId) ?? null : null;
    const refAsset = referenceAssetId ? assets.find((a) => a.clientId === cid && a.id === referenceAssetId) ?? null : null;
    const includeKeyframes = mode !== 'ONE_CLICK' && Boolean(req.body?.includeKeyframes);
    const applyGuardWords = req.body?.applyGuardWords !== false;

    const kb = resolveDirectKnowledge(
      cid,
      Array.isArray(req.body?.knowledgeRuleIds) ? req.body.knowledgeRuleIds.map(String) : undefined,
      Array.isArray(req.body?.knowledgeMemeIds) ? req.body.knowledgeMemeIds.map(String) : undefined,
      applyGuardWords,
      [promptText, audienceAngle, remakeStyle, storySetup],
    );

    const { shots, compiledPrompt } = buildDirectShots({
      cid,
      mode,
      prodAsset,
      modelAsset,
      sceneAsset,
      refAsset,
      duration,
      ratio,
      promptText,
      promptSource,
      productKnowledge,
      channel,
      styleTone,
      shootStyle,
      voiceMode,
      voiceLabel,
      bgmLabel,
      subtitleStyle,
      brandExclusiveOnly,
      localFolderNote,
      audienceAngle,
      remakeStyle,
      storySetup,
      includeKeyframes,
      selectedRules: kb.selectedRules,
      selectedMemes: kb.selectedMemes,
    });

    res.json({
      draftId: `draft-${Date.now().toString(36)}`,
      mode,
      family,
      duration,
      ratio,
      includeKeyframes,
      brandExclusiveOnly,
      shootStyle,
      subtitleStyle,
      voiceMode,
      sceneName: sceneAsset?.name ?? null,
      bgmLabel,
      estimatedShots: shots.length,
      shots,
      compiledPrompt: customCompiledPrompt || compiledPrompt,
      appliedKnowledge: kb.appliedKnowledge.map((k) => ({ id: k.id, name: k.name, type: k.type })),
      guardCheckedCount: kb.allGuards.length,
      guardHits: kb.guardHits,
    });
  });

  // 直达制作台单镜出镜图重绘（0 视频积分）
  router.post('/clients/:cid/direct-studio/redraw-keyframe', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount();
    if (!acc) return res.status(401).json({ message: '登录状态已失效，请重新登录后再试。' });
    const shotKey = String(req.body?.shotKey || 's1');
    const prodAnchor = String(req.body?.productAnchorId || '').trim();
    const redrawCount = Math.max(1, Number(req.body?.redrawCount || 0) + 1);
    const hint = String(req.body?.hint || '').trim().slice(0, 120);
    const baseVisual = String(req.body?.visualPrompt || '').trim();
    const pool = assets.filter((a) => a.clientId === cid && (a.kind === 'PRODUCT' || a.kind === 'MODEL')).map((a) => a.id);
    const nextAssetId = pool.length ? pool[(redrawCount + shotKey.length) % pool.length] : prodAnchor || null;
    const stylePool = [
      '低机位微仰光影重绘',
      '极简浅色商业棚拍构图',
      '高动态手持实景景深',
      '近景细节高光特写重绘',
    ];
    const nextStyle = stylePool[redrawCount % stylePool.length];
    const refreshedVisual = hint
      ? `${baseVisual.replace(/（重绘优化：.*?）$/, '')}（重绘优化：${hint}）`
      : `${baseVisual.replace(/（重绘构图：.*?）$/, '')}（重绘构图：${nextStyle}）`;

    res.json({
      shotKey,
      keyframeAssetId: nextAssetId,
      keyframeStyle: nextStyle,
      visualPrompt: refreshedVisual,
      redrawCount,
    });
  });

  // 直达式双栏制作工作台：一步建项 + 绑定活动/分团队 + 并行生成 1–3 条成片（支持先审提示词精确出片 或 跳过审核直出附带提示词）
  router.post('/clients/:cid/direct-studio/generate', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount();
    if (!acc) return res.status(401).json({ message: '登录状态已失效，请重新登录后再试。' });
    const rawMode = String(req.body?.mode || 'ONE_CLICK').toUpperCase();
    const mode = (['ONE_CLICK', 'FRAMEWORK', 'REMAKE', 'STORY'].includes(rawMode) ? rawMode : 'ONE_CLICK') as ProjectRec['mode'];
    const modeName = mode === 'REMAKE' ? '复刻' : mode === 'STORY' ? '短剧' : mode === 'FRAMEWORK' ? '专业' : '简易';

    const prodAnchor = String(req.body?.productAnchorId || '').trim();
    const prodAsset = assets.find((a) => a.clientId === cid && a.id === prodAnchor);
    if (!prodAnchor || !prodAsset) {
      return res.status(400).json({ message: '请先选择关联商品 SKU，再开始生成视频。' });
    }

    const referenceAssetId = req.body?.referenceAssetId ? String(req.body.referenceAssetId) : null;
    const localFolderNote = String(req.body?.localFolderNote || '').trim().slice(0, 200);
    if (mode === 'REMAKE' && !referenceAssetId && !localFolderNote) {
      return res.status(400).json({ message: '复刻模式需先选定参考视频（支持参考视频库或本机文件夹），再开始生成视频。' });
    }

    const family = req.body?.videoFamily === 'happy-wan' ? 'happy-wan' : 'seedance-2.5';
    const maxSec = family === 'happy-wan' ? 45 : 30;
    const duration = Math.round(Number(req.body?.duration) || 15);
    if (!Number.isFinite(duration) || duration < 3 || duration > 45) {
      return res.status(400).json({ message: '视频时长仅支持 3 秒至 45 秒，请拖动时长滑块重新设置。' });
    }
    if (duration > maxSec) {
      return res.status(400).json({
        message: `当前所选模型（Seedance 2.5）最长支持 ${maxSec} 秒，无法生成 ${duration} 秒视频。解决方案：请将时长滑块调至 30s 以内，或在模型下拉中切换到 Happy Wan。`,
      });
    }

    const validRatios = ['9:16', '3:4', '1:1', '4:3', '16:9'];
    const rawRatio = String(req.body?.ratio || '9:16');
    const ratio = validRatios.includes(rawRatio) ? rawRatio : '9:16';
    const resolution = ['480p', '720p', '1080p'].includes(String(req.body?.resolution))
      ? String(req.body.resolution)
      : '720p';
    const count = Math.max(1, Math.min(5, Math.floor(Number(req.body?.count) || 1)));

    const requestedCampId = req.body?.campaignId ? String(req.body.campaignId) : null;
    const targetCampaign = requestedCampId
      ? campaigns.find((c) => c.id === requestedCampId && c.clientId === cid)
      : null;
    if (requestedCampId && !targetCampaign) {
      return res.status(404).json({ message: '所选归属活动项目不存在，请刷新后重新选择。' });
    }
    if (targetCampaign && !canEditSubTeamScope(acc, cid, targetCampaign.subTeamId)) {
      return res.status(403).json({
        message: '您当前仅可查看该跨团队活动项目，无法向他人分团队活动写入新视频。解决方案：请改选您所属分团队的活动项目，或不绑定活动独立生成。',
      });
    }

    let subTeamId: string | null = targetCampaign?.subTeamId ?? null;
    if (!subTeamId) {
      const own = [...getOwnSubTeamIds(acc, cid)];
      subTeamId = own[0] ?? subTeams.find((t) => t.clientId === cid)?.id ?? null;
    }

    const promptText = String(req.body?.prompt || '').trim().slice(0, 1200);
    const promptSource: 'user' | 'ai' | 'empty' =
      req.body?.promptSource === 'ai'
        ? 'ai'
        : req.body?.promptSource === 'user'
          ? 'user'
          : promptText
            ? 'user'
            : 'empty';
    const productKnowledge = String(req.body?.productKnowledge || '').trim().slice(0, 800);
    const customCompiledPrompt = String(req.body?.customCompiledPrompt || '').trim().slice(0, 4000);
    const channel = String(req.body?.channel || '抖音').trim().slice(0, 40);
    const styleTone = String(req.body?.styleTone || '高转化口播测评').trim().slice(0, 40);
    const shootStyle = String(req.body?.shootStyle || 'AUTO').trim().slice(0, 30);
    const voiceMode = String(req.body?.voiceMode || 'AUTO').trim().slice(0, 30);
    const modelAssetId = req.body?.modelAssetId ? String(req.body.modelAssetId) : null;
    const sceneAssetId = req.body?.sceneAssetId ? String(req.body.sceneAssetId) : null;
    const bgmAssetId = req.body?.bgmAssetId ? String(req.body.bgmAssetId) : null;
    const bgmAsset = bgmAssetId ? assets.find((a) => a.clientId === cid && a.id === bgmAssetId) ?? null : null;
    const bgmLabel = String(req.body?.bgmLabel || bgmAsset?.name || 'AI 自动匹配').trim().slice(0, 60);
    const subtitleStyle = String(req.body?.subtitleStyle || 'AUTO').trim().slice(0, 30);
    const brandExclusiveOnly = req.body?.brandExclusiveOnly !== false;
    const voiceLabel = String(req.body?.voiceLabel || '').trim().slice(0, 50);
    const audienceAngle = String(req.body?.audienceAngle || '').trim().slice(0, 160);
    const remakeStyle = String(req.body?.remakeStyle || '').trim().slice(0, 120);
    const storySetup = String(req.body?.storySetup || '').trim().slice(0, 400);
    const applyGuardWords = req.body?.applyGuardWords !== false;
    const reviewedPrompt = Boolean(req.body?.reviewedPrompt);

    const modelAsset = modelAssetId ? assets.find((a) => a.clientId === cid && a.id === modelAssetId) ?? null : null;
    const sceneAsset = sceneAssetId ? assets.find((a) => a.clientId === cid && a.id === sceneAssetId) ?? null : null;
    const refAsset = referenceAssetId ? assets.find((a) => a.clientId === cid && a.id === referenceAssetId) ?? null : null;
    const prodName = String(prodAsset.metadata?.productName || prodAsset.name || '商品');
    const batchId = `batch-${Date.now().toString(36)}`;
    const pid = `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const projectName = String(req.body?.name || `${prodName} · ${modeName}直出 (${duration}s)`).trim().slice(0, 120);

    const incomingDraft: DirectStudioShot[] = Array.isArray(req.body?.promptDraft)
      ? req.body.promptDraft
          .slice(0, 8)
          .map((s: Record<string, unknown>, idx: number) => ({
            key: String(s.key || `s${idx + 1}`),
            index: idx + 1,
            title: String(s.title || `第 ${idx + 1} 镜`).slice(0, 60),
            startSec: Math.max(0, Number(s.startSec ?? 0)),
            endSec: Math.max(1, Number(s.endSec ?? duration)),
            cameraNote: String(s.cameraNote || '自然运镜').slice(0, 120),
            visualPrompt: String(s.visualPrompt || '').slice(0, 500),
            spokenText: String(s.spokenText || '').slice(0, 300),
            keyframeAssetId: s.keyframeAssetId ? String(s.keyframeAssetId) : null,
            keyframeStyle: s.keyframeStyle ? String(s.keyframeStyle) : undefined,
          }))
      : [];

    const kb = resolveDirectKnowledge(
      cid,
      Array.isArray(req.body?.knowledgeRuleIds) ? req.body.knowledgeRuleIds.map(String) : undefined,
      Array.isArray(req.body?.knowledgeMemeIds) ? req.body.knowledgeMemeIds.map(String) : undefined,
      applyGuardWords,
      [promptText, audienceAngle, remakeStyle, storySetup, ...incomingDraft.map((s) => `${s.visualPrompt} ${s.spokenText}`)],
    );

    const autoBuilt = buildDirectShots({
      cid,
      mode,
      prodAsset,
      modelAsset,
      sceneAsset,
      refAsset,
      duration,
      ratio,
      promptText,
      promptSource,
      productKnowledge,
      channel,
      styleTone,
      shootStyle,
      voiceMode,
      voiceLabel,
      bgmLabel,
      subtitleStyle,
      brandExclusiveOnly,
      localFolderNote,
      audienceAngle,
      remakeStyle,
      storySetup,
      includeKeyframes: false,
      selectedRules: kb.selectedRules,
      selectedMemes: kb.selectedMemes,
    });

    const effectiveShots = incomingDraft.length ? incomingDraft : autoBuilt.shots;
    const baseCompiledPrompt = incomingDraft.length
      ? [
          `【已审核确认提示词】产品：${prodName}｜模式：${modeName}｜${ratio} · ${duration}s · ${channel} · ${styleTone}`,
          brandExclusiveOnly
            ? '【品牌独占出镜护栏：已开启】严禁画面出现其他品牌 Logo 或竞品特征，仅允许本品牌商品出镜。'
            : '【品牌独占出镜护栏：已关闭】允许无 Logo 纯色基础穿搭补足画面。',
          sceneAsset ? `拍摄场景：${sceneAsset.name}` : '',
          bgmLabel ? `BGM 音乐：${bgmLabel}` : '',
          voiceMode === 'SILENT' ? '音频方案：无声版本（静音输出）' : '',
          kb.appliedKnowledge.length ? `已挂载知识：${kb.appliedKnowledge.map((k) => k.name).join('、')}` : '',
          '',
          ...effectiveShots.map(
            (s) => `[${s.startSec}–${s.endSec}s ${s.title}] 运镜：${s.cameraNote}｜画面：${s.visualPrompt}｜台词：${s.spokenText}`,
          ),
        ]
          .filter(Boolean)
          .join('\n')
      : customCompiledPrompt || autoBuilt.compiledPrompt;

    const charged = chargePoints(
      cid,
      'VIDEO',
      `${modeName}直达工作台并行生成 ${count} 条 · ${prodName}`,
      UNIFIED_POINT_COST * count,
      'COMMITTED',
      `job-${pid}-v1`,
    );
    if (!charged.ok) return res.status(402).json({ message: charged.message });

    const created: ProjectRec = {
      id: pid,
      clientId: cid,
      campaignId: targetCampaign?.id ?? null,
      subTeamId,
      name: projectName,
      revision: 1,
      mode,
      pinned: false,
      flow: true,
      legacyPath: `/studio/${pid}`,
      folderId: null,
      productAnchorId: prodAnchor,
      referenceAssetId,
      ratio,
      resolution,
      duration,
      videoFamily: family,
      closing: 'AI',
      status: 'REVIEW',
      storyboardConfirmed: true,
      storyboardSaved: true,
      updatedAt: nowIso(),
      createdAt: nowIso(),
      creator: acc.username,
      creatorName: acc.displayName,
      settings: {
        ratio,
        resolution,
        personaId: 'per-1',
        personaName: audienceAngle || channel,
        approach: [
          promptText,
          styleTone && `风格：${styleTone}`,
          modelAsset && `模特：${modelAsset.name}`,
          voiceLabel && `配音：${voiceLabel}`,
          localFolderNote && `本地参考：${localFolderNote}`,
          kb.appliedKnowledge.length && `知识：${kb.appliedKnowledge.map((k) => k.name).join('、')}`,
        ]
          .filter(Boolean)
          .join(' · '),
        facts: String(prodAsset.metadata?.sellingPoints || '商品外观与材质已自动带入'),
        duration,
      },
    };
    projects.unshift(created);
    projectFlowState[pid] = {
      shots: effectiveShots.map((s) => ({
        id: s.key,
        start: s.startSec,
        end: s.endSec,
        origCamera: s.cameraNote,
        origVisual: s.visualPrompt,
        origLines: s.spokenText ? [s.spokenText] : [],
        camera: s.cameraNote,
        visual: s.visualPrompt,
        lines: s.spokenText ? [s.spokenText] : [],
        task: s.title,
      })),
    };

    if (targetCampaign) {
      if (!targetCampaign.productAnchorIds.includes(prodAnchor)) {
        targetCampaign.productAnchorIds.push(prodAnchor);
      }
      targetCampaign.updatedAt = nowIso();
    }

    const variantAngles = [
      '主推高转化剪辑',
      '场景氛围强化版',
      '快节奏爆量对比版',
      '微距质感种草版',
      '痛点钩子强转化版',
    ];
    const appliedKnowledgeNames = kb.appliedKnowledge.map((k) => k.name);
    const guardWarnings = kb.guardHits.map((g) => `检测到防串牌词「${g.word}」（${g.note || '已自动规避提示'}）`);

    const vs = ensureVersionsFor(created);
    const createdVersions: VersionRec[] = [];

    for (let i = 0; i < count; i++) {
      const no = i + 1;
      const angle = variantAngles[i % variantAngles.length];
      const variantPrompt =
        count > 1 && i > 0
          ? `${baseCompiledPrompt}\n\n【并行版本 ${no} 差异化策略】${angle}：微调切镜节奏与光影层次，保持核心卖点、品牌防串牌护栏与知识规则一致。`
          : baseCompiledPrompt;

      const ver: VersionRec = {
        id: `job-${pid}-v${no}`,
        no,
        jobNo: no,
        status: 'SUCCEEDED',
        message: reviewedPrompt ? '按审核提示词出片完成' : '直出成片完成（已附提示词）',
        progress: 100,
        submitted: true,
        hasOutput: true,
        exportState: 'NONE',
        publishedToAssetLib: false,
        publishedAt: null,
        publishedBy: null,
        createdAt: nowIso(),
        updatedAt: nowIso(),
        ratio,
        resolution,
        duration,
        note: `${angle} · ${channel} · ${styleTone}`,
        basedOn: null,
        carriedReasons: [],
        segments: effectiveShots.map((s) => ({
          key: s.key,
          title: `${s.title} · ${s.startSec}–${s.endSec}s`,
          text: `${s.visualPrompt}${s.spokenText ? `｜口播：${s.spokenText}` : ''}`,
        })),
        compiledPrompt: variantPrompt,
        appliedKnowledgeNames,
        guardWarnings,
        verdict: null,
      };
      vs.unshift(ver);
      createdVersions.push(ver);
    }

    recordAudit(
      acc.displayName,
      'DIRECT_STUDIO_GENERATE',
      created.name,
      `${modeName}直达制作台${reviewedPrompt ? '审核提示词后' : '跳过审核直出'}生成 ${count} 条（${family} · ${duration}s · ${ratio} · ${resolution}）${brandExclusiveOnly ? '，已开启防竞品Logo护栏' : ''}${appliedKnowledgeNames.length ? `，挂载 ${appliedKnowledgeNames.length} 条知识` : ''}${targetCampaign ? `，归属活动「${targetCampaign.name}」` : ''}`,
    );

    res.status(201).json({
      batchId,
      project: projectItemFor(created),
      videos: createdVersions.map((v, idx) => buildVideoItemFor(created, v, idx)),
      chargedPoints: UNIFIED_POINT_COST * count,
      relayChannel: relayConfig.primaryChannel === 'CLOUD_POOL' ? '云信自建号池中转' : '官方直连 API Key',
      meta: {
        mode,
        family,
        duration,
        ratio,
        resolution,
        count,
        channel,
        styleTone,
        shootStyle,
        voiceMode,
        subtitleStyle,
        brandExclusiveOnly,
        reviewedPrompt,
        modelName: modelAsset?.name ?? null,
        sceneName: sceneAsset?.name ?? null,
        bgmLabel: bgmLabel || null,
        voiceLabel: voiceLabel || null,
        campaignName: targetCampaign?.name ?? null,
        appliedKnowledgeNames,
        guardWarnings,
      },
    });
  });

  // 直达制作台成片时间轴局部片段重生成（精准修复单个问题片段，保留其余镜头一致性）
  router.post('/clients/:cid/direct-studio/regenerate-segment', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount();
    if (!acc) return res.status(401).json({ message: '登录状态已失效，请重新登录后再试。' });

    const videoId = String(req.body?.videoId || '').trim();
    const segmentKey = String(req.body?.segmentKey || '').trim();
    const issueTags: string[] = Array.isArray(req.body?.issueTags)
      ? req.body.issueTags.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 6)
      : [];
    const issueNote = String(req.body?.issueNote || '').trim().slice(0, 240);

    if (!videoId || !segmentKey) {
      return res.status(400).json({ message: '请先在时间轴选择需要重新生成的问题片段。' });
    }
    if (!issueTags.length && !issueNote) {
      return res.status(400).json({ message: '请勾选至少一个问题标签或填写简短修改说明。' });
    }

    const hit = findVersionByJobId(cid, videoId);
    if (!hit) {
      return res.status(404).json({ message: '未找到对应成片版本，请刷新页面后重试。' });
    }

    const segs = Array.isArray(hit.version.segments) ? hit.version.segments : [];
    const targetIdx = segs.findIndex((s) => s.key === segmentKey);
    if (targetIdx < 0) {
      return res.status(404).json({ message: '未在当前成片时间轴中找到该分镜片段。' });
    }

    const target = segs[targetIdx];
    const revMatch = target.title.match(/\[v(\d+)\]$/);
    const nextRev = revMatch ? Number(revMatch[1]) + 1 : 2;
    const cleanTitle = target.title.replace(/\s*\[v\d+\]$/, '');
    const cleanText = target.text.replace(/\s*【时间轴局部重绘 v\d+：.*?】$/, '');
    const fixSummary = [issueTags.join(' / '), issueNote].filter(Boolean).join('；');

    const updatedSeg = {
      ...target,
      title: `${cleanTitle} [v${nextRev}]`,
      text: `${cleanText} 【时间轴局部重绘 v${nextRev}：已针对「${fixSummary}」重新渲染该片段，保持商品主体、人物与光色一致】`,
    };

    hit.version.segments = segs.map((s, i) => (i === targetIdx ? updatedSeg : s));
    hit.version.updatedAt = nowIso();
    hit.version.message = `已局部重绘「${cleanTitle}」(v${nextRev})`;

    const basePrompt = String(hit.version.compiledPrompt || '').replace(
      /\n【局部时间轴返修记录】[\s\S]*$/,
      '',
    );
    const repairLog = hit.version.segments
      .filter((s) => /\[v\d+\]$/.test(s.title))
      .map((s) => `- ${s.title}：${s.text.match(/【时间轴局部重绘.*?】/)?.[0] ?? '已局部重绘'}`)
      .join('\n');
    hit.version.compiledPrompt = repairLog
      ? `${basePrompt}\n\n【局部时间轴返修记录】\n${repairLog}`
      : basePrompt;
    hit.project.updatedAt = nowIso();

    recordAudit(
      acc.displayName,
      'DIRECT_STUDIO_REGEN_SEGMENT',
      hit.project.name,
      `对成片「${videoId}」时间轴片段「${cleanTitle}」执行局部重生成（v${nextRev}）：${fixSummary}`,
    );

    res.json({
      ok: true,
      segmentKey,
      revision: nextRev,
      video: buildVideoItemFor(hit.project, hit.version, 0),
    });
  });

  // 直达制作台单条/批量人工质检打标（同步落盘至成片裁决状态，与项目库/资产库保持一致）
  router.post('/clients/:cid/direct-studio/qc-tag', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount();
    if (!acc) return res.status(401).json({ message: '登录状态已失效，请重新登录后再试。' });

    const videoIds: string[] = Array.isArray(req.body?.videoIds)
      ? req.body.videoIds.map(String).filter(Boolean)
      : req.body?.videoId
        ? [String(req.body.videoId)]
        : [];
    const status = String(req.body?.status || '').toUpperCase();
    const reason = String(req.body?.reason ?? '').trim().slice(0, 200);

    if (!videoIds.length) {
      return res.status(400).json({ message: '请先选择至少一条成片再进行打标。' });
    }
    if (!['USABLE', 'NEEDS_FIX', 'DISCARDED', 'PENDING'].includes(status)) {
      return res.status(400).json({ message: '无效的质检标签状态。' });
    }

    const updatedVideos: ReturnType<typeof buildVideoItemFor>[] = [];
    for (const vid of videoIds) {
      const hit = findVersionByJobId(cid, vid);
      if (!hit) continue;
      const prev = hit.version.verdict;
      if (status === 'PENDING') {
        hit.version.verdict = null;
      } else {
        hit.version.verdict = {
          rating: status === 'USABLE' ? 'GOOD' : 'BAD',
          use: status === 'USABLE' ? 'USABLE' : status === 'DISCARDED' ? 'DISCARDED' : null,
          reason: reason || (status === 'USABLE' ? '工作台质检通过，可投放' : status === 'DISCARDED' ? '工作台标记废片' : '需结合时间轴局部重绘'),
          revision: (prev?.revision ?? 0) + 1,
          by: acc.displayName,
          at: nowIso(),
        };
        if (status === 'USABLE') hit.project.status = 'DELIVERED';
      }
      hit.version.updatedAt = nowIso();
      updatedVideos.push(buildVideoItemFor(hit.project, hit.version, 0));
    }

    const labelMap: Record<string, string> = {
      USABLE: '可投放',
      NEEDS_FIX: '需修改',
      DISCARDED: '废弃',
      PENDING: '重置为待审',
    };
    recordAudit(
      acc.displayName,
      'DIRECT_STUDIO_QC_TAG',
      `批量打标 ${updatedVideos.length} 条`,
      `将 ${updatedVideos.length} 条成片标记为「${labelMap[status] || status}」${reason ? `（备注：${reason}）` : ''}`,
    );

    res.json({
      ok: true,
      updatedCount: updatedVideos.length,
      videos: updatedVideos,
    });
  });

  // 直达制作台单条/批量导出剪映草稿工程（生成标准时间轴轨道 JSON 并写回导出状态）
  router.post('/clients/:cid/direct-studio/export-jianying', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount();
    if (!acc) return res.status(401).json({ message: '登录状态已失效，请重新登录后再试。' });

    const videoIds: string[] = Array.isArray(req.body?.videoIds)
      ? req.body.videoIds.map(String).filter(Boolean)
      : req.body?.videoId
        ? [String(req.body.videoId)]
        : [];
    const platform = String(req.body?.platform || '抖音').trim().slice(0, 30);

    if (!videoIds.length) {
      return res.status(400).json({ message: '请先选择至少一条成片再导出剪映草稿。' });
    }

    const resolveCanvasSize = (ratio: string, resolution: string) => {
      const longSide = resolution === '1080p' ? 1920 : resolution === '480p' ? 854 : 1280;
      if (ratio === '16:9') return { width: longSide, height: Math.round((longSide * 9) / 16) };
      if (ratio === '4:3') return { width: longSide, height: Math.round((longSide * 3) / 4) };
      if (ratio === '1:1') {
        const sq = resolution === '1080p' ? 1080 : resolution === '480p' ? 480 : 720;
        return { width: sq, height: sq };
      }
      if (ratio === '3:4') return { width: Math.round((longSide * 3) / 4), height: longSide };
      return { width: Math.round((longSide * 9) / 16), height: longSide };
    };

    const drafts: Record<string, unknown>[] = [];
    const updatedVideos: ReturnType<typeof buildVideoItemFor>[] = [];

    for (const vid of videoIds) {
      const hit = findVersionByJobId(cid, vid);
      if (!hit) continue;
      hit.version.exportState = 'EXPORTED';
      hit.version.updatedAt = nowIso();
      const item = buildVideoItemFor(hit.project, hit.version, 0);
      updatedVideos.push(item);

      const segs = item.segments?.length
        ? item.segments
        : [{ key: 's1', title: `第 1 镜 · 0–${item.duration}s`, text: item.note || item.projectName }];
      const segDurUs = Math.round((item.duration * 1_000_000) / segs.length);
      const canvas = resolveCanvasSize(item.ratio, item.resolution);

      const videoTrackSegments = segs.map((s, idx) => {
        const startUs = idx * segDurUs;
        const durUs = idx === segs.length - 1 ? item.duration * 1_000_000 - startUs : segDurUs;
        return {
          id: `${item.id}-vseg-${idx + 1}`,
          material_id: `${item.id}-mat-${idx + 1}`,
          name: s.title,
          target_timerange: { start: startUs, duration: durUs },
          source_timerange: { start: startUs, duration: durUs },
          visual_prompt: s.text.split('｜口播：')[0] || s.text,
        };
      });

      const subtitleTrackSegments = segs.map((s, idx) => {
        const startUs = idx * segDurUs;
        const durUs = idx === segs.length - 1 ? item.duration * 1_000_000 - startUs : segDurUs;
        const spoken = s.text.split('｜口播：')[1] || s.title;
        return {
          id: `${item.id}-tseg-${idx + 1}`,
          content: spoken,
          target_timerange: { start: startUs, duration: durUs },
        };
      });

      drafts.push({
        draft_id: `jy-${item.id}`,
        draft_name: `${item.projectName}_v${item.no}`,
        platform,
        canvas_config: {
          width: canvas.width,
          height: canvas.height,
          ratio: item.ratio,
          fps: 30,
        },
        duration: item.duration * 1_000_000,
        qc_status: item.verdict?.use ?? (item.verdict?.rating === 'BAD' ? 'NEEDS_FIX' : 'PENDING'),
        campaign_name: item.campaignName ?? null,
        product_name: item.product?.name ?? null,
        compiled_prompt: item.compiledPrompt ?? '',
        tracks: [
          { id: `${item.id}-track-video`, type: 'video', segments: videoTrackSegments },
          { id: `${item.id}-track-text`, type: 'text', segments: subtitleTrackSegments },
          {
            id: `${item.id}-track-audio`,
            type: 'audio',
            segments: [
              {
                id: `${item.id}-bgm-1`,
                name: '匹配配乐轨道',
                target_timerange: { start: 0, duration: item.duration * 1_000_000 },
              },
            ],
          },
        ],
      });
    }

    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const filename =
      drafts.length === 1
        ? `jianying-draft-${updatedVideos[0]?.code || videoIds[0]}-${stamp}.json`
        : `jianying-drafts-batch-${drafts.length}clips-${stamp}.json`;

    const draftJson = {
      schema: 'jianying_pro_draft_bundle/v1',
      exported_at: nowIso(),
      exported_by: acc.displayName,
      platform,
      total_clips: drafts.length,
      drafts,
    };

    recordAudit(
      acc.displayName,
      'EXPORT_JIANYING_DRAFT',
      filename,
      `导出 ${drafts.length} 条成片至剪映草稿工程（投放平台：${platform}）`,
    );

    res.json({
      ok: true,
      filename,
      exportedCount: drafts.length,
      videoIds: updatedVideos.map((v) => v.id),
      videos: updatedVideos,
      draftJson,
    });
  });

  // 直达制作台单条/批量导出 3 秒 Live 实况图（仅允许时长等于 3s 的视频打包为实况图配对清单与动静态片源）
  router.post('/clients/:cid/direct-studio/export-live', (req, res) => {
    const cid = req.params.cid;
    const acc = getActiveAccount();
    if (!acc) return res.status(401).json({ message: '登录状态已失效，请重新登录后再试。' });

    const videoIds: string[] = Array.isArray(req.body?.videoIds)
      ? req.body.videoIds.map(String).filter(Boolean)
      : req.body?.videoId
        ? [String(req.body.videoId)]
        : [];
    const platform = String(req.body?.platform || '小红书').trim().slice(0, 30);
    const stillFrameSecRaw = Number(req.body?.stillFrameSec);
    const stillFrameSec =
      Number.isFinite(stillFrameSecRaw) && stillFrameSecRaw >= 0 && stillFrameSecRaw <= 3
        ? Math.round(stillFrameSecRaw * 10) / 10
        : 0.5;

    if (!videoIds.length) {
      return res.status(400).json({ message: '请先选择至少一条 3 秒成片再导出 Live 实况图。' });
    }

    const resolveCanvasSize = (ratio: string, resolution: string) => {
      const longSide = resolution === '1080p' ? 1920 : resolution === '480p' ? 854 : 1280;
      if (ratio === '16:9') return { width: longSide, height: Math.round((longSide * 9) / 16) };
      if (ratio === '4:3') return { width: longSide, height: Math.round((longSide * 3) / 4) };
      if (ratio === '1:1') {
        const sq = resolution === '1080p' ? 1080 : resolution === '480p' ? 480 : 720;
        return { width: sq, height: sq };
      }
      if (ratio === '3:4') return { width: Math.round((longSide * 3) / 4), height: longSide };
      return { width: Math.round((longSide * 9) / 16), height: longSide };
    };

    const liveItems: Record<string, unknown>[] = [];
    const updatedVideos: ReturnType<typeof buildVideoItemFor>[] = [];
    const skippedIds: string[] = [];

    for (const vid of videoIds) {
      const hit = findVersionByJobId(cid, vid);
      if (!hit) continue;
      const previewItem = buildVideoItemFor(hit.project, hit.version, 0);
      if (Math.round(previewItem.duration) !== 3) {
        skippedIds.push(vid);
        continue;
      }

      hit.version.exportState = 'EXPORTED';
      hit.version.updatedAt = nowIso();
      const item = buildVideoItemFor(hit.project, hit.version, 0);
      updatedVideos.push(item);

      const canvas = resolveCanvasSize(item.ratio, item.resolution);
      const assetIdentifier = `GY-LIVE-${item.id.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
      const coverUrl = item.product?.coverId
        ? `/api/clients/${encodeURIComponent(cid)}/assets/${encodeURIComponent(item.product.coverId)}/file`
        : null;
      const motionUrl = `/api/clients/${encodeURIComponent(cid)}/jobs/${encodeURIComponent(item.id)}/output?download=1`;

      liveItems.push({
        live_id: `live-${item.id}`,
        asset_identifier: assetIdentifier,
        display_name: `${item.projectName}_3s_Live_v${item.no}`,
        code: item.code,
        duration_sec: 3,
        still_image_time_sec: stillFrameSec,
        fps: 30,
        canvas: {
          width: canvas.width,
          height: canvas.height,
          ratio: item.ratio,
          resolution: item.resolution,
        },
        still_image: {
          format: 'HEIC/JPEG',
          source_url: coverUrl,
          content_identifier: assetIdentifier,
        },
        motion_clip: {
          format: 'MOV/MP4',
          source_url: motionUrl,
          content_identifier: assetIdentifier,
          duration_sec: 3,
        },
        compatible_targets: ['iOS Live Photo', '小红书实况图', '抖音实况图'],
        product_name: item.product?.name ?? null,
        campaign_name: item.campaignName ?? null,
        compiled_prompt: item.compiledPrompt ?? '',
      });
    }

    if (!liveItems.length) {
      return res.status(400).json({
        message:
          '所选成片时长均不是 3 秒，无法导出 Live 实况图。请开启左侧「Live 实况图 (3s)」开关或将时长设为 3s 后重新生成。',
      });
    }

    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const filename =
      liveItems.length === 1
        ? `live-photo-${updatedVideos[0]?.code || videoIds[0]}-${stamp}.live.json`
        : `live-photos-batch-${liveItems.length}clips-${stamp}.live.json`;

    const liveBundle = {
      schema: 'guangyingyun_live_photo_bundle/v1',
      format: 'APPLE_XHS_LIVE_PAIR',
      exported_at: nowIso(),
      exported_by: acc.displayName,
      target_platform: platform,
      total_live_photos: liveItems.length,
      skipped_non_3s_count: skippedIds.length,
      items: liveItems,
    };

    recordAudit(
      acc.displayName,
      'EXPORT_LIVE_PHOTO',
      filename,
      `批量导出 ${liveItems.length} 条 3 秒 Live 实况图（目标平台：${platform}${skippedIds.length ? `，自动跳过 ${skippedIds.length} 条非 3 秒成片` : ''}）`,
    );

    res.json({
      ok: true,
      filename,
      exportedCount: liveItems.length,
      skippedCount: skippedIds.length,
      skippedIds,
      videoIds: updatedVideos.map((v) => v.id),
      videos: updatedVideos,
      liveBundle,
    });
  });

  router.post('/clients/:cid/projects/:pid/versions/rewrite', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    const instruction = String(req.body?.instruction || '').trim();
    if (!instruction) return res.status(400).json({ message: '请先输入您的修改要求，再让 AI 改写出片词' });
    const charged = chargePoints(req.params.cid, 'SCRIPT', `AI 改写视频版本出片词 · ${p.name}`);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    const vs = ensureVersionsFor(p);
    const base = vs.find((v) => v.id === req.body?.basedOn) ?? vs[0];
    const segments = (base?.segments ?? [{ key: 's1', title: '第 1 镜', text: '商品主体开场' }]).map((s, idx) =>
      idx === 0 ? { ...s, text: `${s.text}（已按「${instruction}」优化）` } : { ...s },
    );
    res.json({ segments, note: `按「${instruction}」AI 改写` });
  });

  router.post('/clients/:cid/projects/:pid/story/turn', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    const text = String(req.body?.message || req.body?.content || '').trim();
    const charged = chargePoints(req.params.cid, 'STORY', `短剧 AI 对话编剧 · ${p.name}`);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    const extra = (projectFlowState[p.id] ??= {});
    const cur = extra.storyMessages ?? [];
    const seq = cur.length + 1;
    cur.push({ id: `su-${seq}`, seq, role: 'user', content: text || '请优化剧情节奏并自然植入商品卖点', scriptRevision: p.revision, changes: [], by: currentUser.displayName, createdAt: nowIso() });
    p.revision += 1;
    cur.push({
      id: `sa-${seq + 1}`,
      seq: seq + 1,
      role: 'assistant',
      content: `已根据您的大白话要求「${text || '优化节奏'}」更新短剧剧本，冲突已提前至前 3 秒，商品植入更自然。（本次消耗 1 积分）`,
      scriptRevision: p.revision,
      changes: ['scenes.s1'],
      by: 'AI',
      createdAt: nowIso(),
      suggestions: ['再加强一下闺蜜的惊讶反应', '直接拆解成可拍分镜'],
    });
    extra.storyMessages = cur;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.put('/clients/:cid/projects/:pid/story/script', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    if (req.body?.data?.title) {
      projectFlowState[p.id] = { ...(projectFlowState[p.id] ?? {}), storyScriptTitle: String(req.body.data.title) };
    }
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.put('/clients/:cid/projects/:pid/story/setup', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.post('/clients/:cid/projects/:pid/story/board/generate', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    if (!req.body?.manual) {
      const charged = chargePoints(req.params.cid, 'STORY', `短剧 AI 拆解分镜 · ${p.name}`);
      if (!charged.ok) return res.status(402).json({ message: charged.message });
    }
    p.storyboardSaved = true;
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.put('/clients/:cid/projects/:pid/story/board', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    if (req.body?.confirmed != null) p.storyboardConfirmed = Boolean(req.body.confirmed);
    p.storyboardSaved = true;
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.post('/clients/:cid/projects/:pid/story/board/shots/:shot/rewrite', (req, res) => {
    const p = findProj(req, res);
    if (!p) return;
    const charged = chargePoints(req.params.cid, 'STORY', `短剧 AI 单镜重写 · ${p.name}`);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    p.revision += 1;
    p.updatedAt = nowIso();
    res.json(buildFlowFor(p));
  });

  router.get('/clients/:cid/analytics/overview', (req, res) => {
    const cid = req.params.cid;
    res.json({ pendingSuggestions: 2, accounts: (accounts[cid] ?? []).length, hasData: true, from: '2026-12-06', to: '2026-12-12' });
  });

  router.get('/clients/:cid/analytics/accounts', (req, res) => {
    const cid = req.params.cid;
    res.json({
      items: (accounts[cid] ?? []).map((a, i) => ({
        ...a,
        materialCount: i === 0 ? 12 : 6,
        totalCost: i === 0 ? 48200 : 19600,
        netGmv: i === 0 ? 163880 : 56840,
        netOrders: i === 0 ? 274 : 96,
        netRoi: i === 0 ? 3.4 : 2.9,
        overallRoi: i === 0 ? 3.85 : 3.2,
        netSettleRate: 88.2,
        refundRate1h: 6.8,
      })),
    });
  });

  router.get('/clients/:cid/analytics/materials', (req, res) => {
    const cid = req.params.cid;
    const cProjects = projects.filter((p) => p.clientId === cid);
    const items = cProjects.slice(0, 3).map((p, idx) => {
      const prod = productCardFor(p.productAnchorId);
      return {
        jobId: `job-${p.id}-v1`,
        standardName: `261210-${prod.sku || 'SPU'}-${idx + 1}`,
        title: p.name,
        productId: prod.anchorId,
        productName: prod.name,
        coverId: prod.coverId,
        creator: p.creatorName,
        ratio: p.ratio,
        duration: p.duration,
        spu: prod.sku,
        phase: idx === 0 ? '起量中' : idx === 1 ? '稳定' : '衰退预警',
        launchedAt: '2026-12-08',
        totalCost: 24500 - idx * 5200,
        totalGmv: 92400 - idx * 18000,
        netGmv: 78200 - idx * 15000,
        netOrders: 124 - idx * 24,
        netRoi: Number((3.42 - idx * 0.58).toFixed(2)),
        overallRoi: Number((3.78 - idx * 0.5).toFixed(2)),
        netSettleRate: 87.4,
        refundRate1h: Number((6.2 + idx * 2.1).toFixed(1)),
        impressions: 184200 - idx * 35000,
        clicks: 9420 - idx * 1800,
        finishRate: 22.4 - idx * 2.5,
      };
    });
    res.json({
      summary: { totalCost: 67800, netGmv: 220720, netOrders: 370, avgNetRoi: 3.25, avgRefundRate1h: 7.4, materialCount: items.length, totalGmv: 252400, overallRoi: 3.72, from: '2026-12-06', to: '2026-12-12', netSettleRate: 87.5 },
      previous: { totalCost: 59200, netGmv: 182300, netOrders: 310, avgNetRoi: 3.08, avgRefundRate1h: 8.1, materialCount: items.length },
      trend: [
        { date: '2026-12-07', netRoi: 2.95, cost: 9200, netGmv: 27140 },
        { date: '2026-12-08', netRoi: 3.12, cost: 10400, netGmv: 32448 },
        { date: '2026-12-09', netRoi: 3.31, cost: 11800, netGmv: 39058 },
        { date: '2026-12-10', netRoi: 3.45, cost: 12100, netGmv: 41745 },
        { date: '2026-12-11', netRoi: 3.28, cost: 11900, netGmv: 39032 },
        { date: '2026-12-12', netRoi: 3.39, cost: 12400, netGmv: 42036 },
      ],
      skus: [
        { productId: 'a-af1-1', productName: "Nike Air Force 1 '07", sku: 'CW2288-111', coverId: 'a-af1-1', materialCount: 6, specCount: 2, totalCost: 41200, netGmv: 141316, netRoi: 3.43 },
        { productId: 'a-aj1-1', productName: 'Nike Air Jordan 1 Low', sku: '553558-132', coverId: 'a-aj1-1', materialCount: 4, specCount: 1, totalCost: 26600, netGmv: 79404, netRoi: 2.99 },
      ],
      items,
      total: items.length,
      page: 1,
      pageSize: 20,
      sort: 'netRoi',
      order: 'desc',
      options: {
        accounts: (accounts[cid] ?? []).map((a) => ({ id: a.id, name: a.name, advertiserId: a.advertiserId })),
        products: [{ id: 'a-af1-1', name: "Nike Air Force 1 '07" }, { id: 'a-aj1-1', name: 'Nike Air Jordan 1 Low' }],
        creators: [{ id: 'seti', name: '瑟提' }, { id: 'linxiao', name: '林晓' }],
      },
    });
  });

  router.get('/clients/:cid/analytics/products', (_req, res) => {
    res.json({
      items: [
        { productId: 'a-af1-1', productName: "Nike Air Force 1 '07", coverId: 'a-af1-1', materialCount: 6, netGmv: 141316 },
        { productId: 'a-aj1-1', productName: 'Nike Air Jordan 1 Low', coverId: 'a-aj1-1', materialCount: 4, netGmv: 79404 },
      ],
    });
  });

  router.get('/clients/:cid/analytics/suggestions', (_req, res) => {
    res.json({
      counts: { PENDING: 2, ACCEPTED: 1, REJECTED: 0, DONE: 0 },
      items: [
        {
          id: 'sug-1',
          ruleKey: 'scale_up',
          ruleName: '高 ROI 放量提醒',
          type: 'INCREASE_BUDGET',
          typeLabel: '建议加预算',
          reason: '近 3 天净 ROI 持续大于 3.3，且 1 小时退款率低于 8%，建议扩量并裂变前 3 秒钩子。',
          snapshot: { netRoi: 3.45, totalCost: 24500, netOrders: 124 },
          dataThrough: '2026-12-12',
          status: 'PENDING',
          revision: 1,
          createdAt: '2026-12-13T08:00:00',
          job: { id: 'job-p-af1-remake-v1', standardName: '261210-AF1-复刻-瑟提-V1', title: 'Nike Air Force 1 · 一鞋三穿', productName: "Nike Air Force 1 '07", coverId: 'a-af1-1' },
        },
      ],
    });
  });

  router.get('/clients/:cid/analytics/suggestion-rules', (_req, res) => {
    res.json([
      { key: 'scale_up', name: '高 ROI 放量提醒', type: 'INCREASE_BUDGET', typeLabel: '加预算', enabled: true, params: { netRoi: 3.0, minCost: 3000 }, defaults: { netRoi: 3.0, minCost: 3000 }, condition: '净 ROI ≥ 3.0 且累计消耗 ≥ 3000 元', revision: 1 },
      { key: 'stop_loss', name: '低效素材止损', type: 'STOP', typeLabel: '止损', enabled: true, params: { netRoi: 1.2, minCost: 2000 }, defaults: { netRoi: 1.2, minCost: 2000 }, condition: '净 ROI < 1.2 且累计消耗 ≥ 2000 元', revision: 1 },
    ]);
  });

  router.get('/clients/:cid/performance-imports', (_req, res) => {
    res.json([]);
  });

  // ---------- Knowledge ----------
  router.get('/clients/:cid/presets', (req, res) => res.json(presets[req.params.cid] ?? []));
  router.post('/clients/:cid/presets', (req, res) => {
    const cid = req.params.cid;
    const item = {
      id: `pr-${Date.now().toString(36)}`,
      name: String(req.body?.name || '新规则'),
      kind: String(req.body?.kind || 'RULE'),
      content: String(req.body?.content || ''),
      enabled: req.body?.enabled !== false,
      category: String(req.body?.category || 'BRAND'),
      level: String(req.body?.level || 'ON'),
      recalls: 0,
      updatedAt: nowIso(),
    };
    presets[cid] = [item, ...(presets[cid] ?? [])];
    res.status(201).json(item);
  });
  router.put('/clients/:cid/presets/:id', (req, res) => {
    const cid = req.params.cid;
    presets[cid] = (presets[cid] ?? []).map((x) => (x.id === req.params.id ? { ...x, ...req.body, updatedAt: nowIso() } : x));
    res.json((presets[cid] ?? []).find((x) => x.id === req.params.id) ?? {});
  });

  router.get('/clients/:cid/guard-words', (req, res) => res.json(guardWords[req.params.cid] ?? []));
  router.post('/clients/:cid/guard-words', (req, res) => {
    const cid = req.params.cid;
    const rawKind = String(req.body?.kind || 'BRAND').toUpperCase();
    const kind = (['PLATFORM', 'BRAND', 'USER'].includes(rawKind) ? rawKind : 'BRAND') as 'PLATFORM' | 'BRAND' | 'USER';
    const item = {
      id: `gw-${Date.now().toString(36)}`,
      word: String(req.body?.word || '').trim(),
      kind,
      note: String(req.body?.note || '').trim(),
      createdBy: currentUser.displayName,
      createdAt: nowIso(),
    };
    guardWords[cid] = [item, ...(guardWords[cid] ?? [])];
    res.status(201).json(item);
  });
  router.delete('/clients/:cid/guard-words/:id', (req, res) => {
    const cid = req.params.cid;
    guardWords[cid] = (guardWords[cid] ?? []).filter((x) => x.id !== req.params.id);
    res.status(204).end();
  });

  router.get('/clients/:cid/memes', (req, res) => res.json(memes[req.params.cid] ?? []));
  router.post('/clients/:cid/memes', (req, res) => {
    const cid = req.params.cid;
    const item = {
      id: `m-${Date.now().toString(36)}`,
      name: String(req.body?.name || '新热梗').trim(),
      meaning: String(req.body?.meaning || '').trim(),
      fit: String(req.body?.fit || '').trim(),
      tags: Array.isArray(req.body?.tags) ? req.body.tags.map((t: unknown) => String(t).trim()).filter(Boolean) : [],
      revision: 1,
      createdBy: currentUser.displayName,
      updatedAt: nowIso(),
      heat: req.body?.heat ? Number(req.body.heat) : undefined,
      trendPct: req.body?.trendPct ? Number(req.body.trendPct) : undefined,
    };
    memes[cid] = [item, ...(memes[cid] ?? [])];
    res.status(201).json(item);
  });
  router.put('/clients/:cid/memes/:id', (req, res) => {
    const cid = req.params.cid;
    memes[cid] = (memes[cid] ?? []).map((x) =>
      x.id === req.params.id
        ? {
            ...x,
            name: req.body?.name != null ? String(req.body.name).trim() : x.name,
            meaning: req.body?.meaning != null ? String(req.body.meaning).trim() : x.meaning,
            fit: req.body?.fit != null ? String(req.body.fit).trim() : x.fit,
            tags: Array.isArray(req.body?.tags) ? req.body.tags.map((t: unknown) => String(t).trim()).filter(Boolean) : x.tags,
            revision: x.revision + 1,
            updatedAt: nowIso(),
          }
        : x,
    );
    const found = (memes[cid] ?? []).find((x) => x.id === req.params.id);
    if (!found) return res.status(404).json({ message: '未找到该热梗' });
    res.json(found);
  });
  router.delete('/clients/:cid/memes/:id', (req, res) => {
    const cid = req.params.cid;
    memes[cid] = (memes[cid] ?? []).filter((x) => x.id !== req.params.id);
    res.status(204).end();
  });

  router.get('/clients/:cid/knowledge/documents', (req, res) => {
    res.json(
      (kbDocs[req.params.cid] ?? []).map(({ id, name, sizeBytes, content, by, at }) => ({
        id,
        name,
        sizeBytes,
        excerpt: content.replace(/\s+/g, ' ').slice(0, 92),
        by,
        at,
      })),
    );
  });
  router.get('/clients/:cid/knowledge/documents/:id', (req, res) => {
    const found = (kbDocs[req.params.cid] ?? []).find((d) => d.id === req.params.id);
    if (!found) return res.status(404).json({ message: '没有找到这条记录' });
    res.json({ id: found.id, name: found.name, content: found.content, sizeBytes: found.sizeBytes, by: found.by, at: found.at });
  });
  router.post('/clients/:cid/knowledge/documents', (req, res) => {
    const cid = req.params.cid;
    const content = String(req.body?.content || '').trim();
    const item = {
      id: `kd-${Date.now().toString(36)}`,
      name: String(req.body?.name || '新文档').trim(),
      content,
      sizeBytes: content.length,
      by: currentUser.displayName,
      at: nowIso(),
    };
    kbDocs[cid] = [item, ...(kbDocs[cid] ?? [])];
    res.status(201).json({ id: item.id });
  });
  router.delete('/clients/:cid/knowledge/documents/:id', (req, res) => {
    const cid = req.params.cid;
    kbDocs[cid] = (kbDocs[cid] ?? []).filter((x) => x.id !== req.params.id);
    res.status(204).end();
  });
  router.get('/clients/:cid/knowledge/qa-logs', (req, res) => res.json(kbQaLogs[req.params.cid] ?? []));
  router.post('/clients/:cid/knowledge/ask', (req, res) => {
    const cid = req.params.cid;
    const q = String(req.body?.question || '').trim();
    if (!q) return res.status(400).json({ message: '请先输入提问内容' });
    const apiKeyHdr = String(req.header('x-kb-api-key') || '').trim();
    if (apiKeyHdr) {
      const matchedKey = (kbApiKeys[cid] ?? []).find((k) => apiKeyHdr.startsWith(k.prefix));
      if (matchedKey) matchedKey.lastUsedAt = nowIso();
    }
    const charged = chargePoints(cid, 'KNOWLEDGE_QA', `知识库 AI 问答：${q.slice(0, 40)}`);
    if (!charged.ok) return res.status(402).json({ message: charged.message });
    const token = q.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '').slice(0, 4).toLowerCase();
    const matchedRules = (presets[cid] ?? []).filter(
      (r) => r.enabled && (!token || r.name.toLowerCase().includes(token) || r.content.toLowerCase().includes(token)),
    );
    const matchedDocs = (kbDocs[cid] ?? []).filter(
      (d) => !token || d.name.toLowerCase().includes(token) || d.content.toLowerCase().includes(token),
    );
    const matchedGuards = (guardWords[cid] ?? []).filter(
      (g) => !token || q.includes(g.word) || g.word.toLowerCase().includes(token),
    );
    const hits = Math.max(1, matchedRules.length + matchedDocs.length + matchedGuards.length);
    const refs = [
      ...matchedRules.slice(0, 2).map((r) => `规则「${r.name}」`),
      ...matchedDocs.slice(0, 1).map((d) => `原文档「${d.name}」`),
      ...matchedGuards.slice(0, 2).map((g) => `黑名单词「${g.word}」`),
    ];
    const refHint = refs.length ? `命中参考：${refs.join('、')}。` : '已检索当前客户全部启用规则与千川合规库。';
    const ans = {
      id: `qa-${Date.now().toString(36)}`,
      question: q,
      answer: `${refHint}\n建议结论：围绕「${q}」优先使用已核对的材质与实测画面表述，避开未实测功效承诺与防串牌禁词，必要时可点击下方「沉淀为规则」固化到创作规范。（本次消耗 1 积分）`,
      hits,
      elapsedMs: 14 + (q.length % 15),
      by: currentUser.displayName,
      at: nowIso(),
    };
    kbQaLogs[cid] = [ans, ...(kbQaLogs[cid] ?? [])];
    res.json({ id: ans.id, answer: ans.answer, hits: ans.hits, elapsedMs: ans.elapsedMs, at: ans.at });
  });
  router.get('/clients/:cid/knowledge/graph', (req, res) => {
    const cid = req.params.cid;
    const ruleRows = (presets[cid] ?? []).filter((r) => r.kind === 'RULE');
    const guardRows = guardWords[cid] ?? [];
    const memeRows = memes[cid] ?? [];
    const docRows = kbDocs[cid] ?? [];

    const nodes = [
      ...ruleRows.map((r) => ({
        id: `rule:${r.id}`,
        label: r.name,
        kind: '规则' as const,
        summary: r.content.slice(0, 120),
        meta: r.level === 'MUST' ? '必达规则' : r.enabled ? '生效中' : '已停用',
      })),
      ...guardRows.map((g) => ({
        id: `guard:${g.id}`,
        label: g.word,
        kind: '黑名单' as const,
        summary: g.note || `防串牌/合规禁用词（${g.kind}）`,
        meta: g.kind === 'PLATFORM' ? '平台禁词' : g.kind === 'BRAND' ? '品牌禁词' : '团队自定',
      })),
      ...memeRows.map((m) => ({
        id: `meme:${m.id}`,
        label: m.name,
        kind: '热梗' as const,
        summary: m.meaning || m.fit || '团队维护的热门表达梗',
        meta: (m.tags ?? []).slice(0, 2).join(' · ') || '运营热梗',
      })),
      ...docRows.map((d) => ({
        id: `doc:${d.id}`,
        label: d.name,
        kind: '原文档' as const,
        summary: d.content.slice(0, 120),
        meta: `${Math.max(1, d.sizeBytes)} 字`,
      })),
    ];

    const edges: { from: string; to: string; label: string }[] = [];
    const seen = new Set<string>();
    const addEdge = (from: string, to: string, label: string) => {
      const k = `${from}->${to}`;
      if (from === to || seen.has(k)) return;
      seen.add(k);
      edges.push({ from, to, label });
    };

    // 1. 原文档 -> 规则（来源提炼）
    docRows.forEach((d, idx) => {
      const matched = ruleRows.filter(
        (r) =>
          (d.name.includes('千川') && r.category === 'ALGO') ||
          (d.name.includes('品牌') && r.category === 'BRAND') ||
          (d.name.includes('参数') && r.category === 'OPS'),
      );
      const targets = matched.length ? matched.slice(0, 2) : ruleRows.length ? [ruleRows[idx % ruleRows.length]] : [];
      targets.forEach((r) => addEdge(`doc:${d.id}`, `rule:${r.id}`, '来源提炼'));
    });

    // 2. 规则 -> 黑名单（合规约束）
    ruleRows.forEach((r, idx) => {
      if (!guardRows.length) return;
      if (r.category === 'BRAND' || r.category === 'ALGO' || idx === 0) {
        const g1 = guardRows[idx % guardRows.length];
        addEdge(`rule:${r.id}`, `guard:${g1.id}`, '合规约束');
        if (guardRows.length > 1 && r.category === 'BRAND') {
          addEdge(`rule:${r.id}`, `guard:${guardRows[(idx + 1) % guardRows.length].id}`, '防串牌拦截');
        }
      }
    });

    // 3. 规则 -> 热梗（话术联动）
    memeRows.forEach((m, idx) => {
      const opsRules = ruleRows.filter((r) => r.category === 'OPS' || r.category === 'ALGO');
      const target = opsRules[idx % Math.max(1, opsRules.length)] ?? ruleRows[idx % Math.max(1, ruleRows.length)];
      if (target) addEdge(`rule:${target.id}`, `meme:${m.id}`, '话术联动');
    });

    // 4. 原文档 -> 黑名单（审核依据）
    const complianceDoc = docRows.find((d) => d.name.includes('审核') || d.name.includes('规范')) ?? docRows[0];
    if (complianceDoc && guardRows.length) {
      guardRows.slice(0, 2).forEach((g) => addEdge(`doc:${complianceDoc.id}`, `guard:${g.id}`, '词库来源'));
    }

    res.json({ nodes, edges });
  });
  router.get('/clients/:cid/knowledge/api-keys', (req, res) => res.json(kbApiKeys[req.params.cid] ?? []));
  router.post('/clients/:cid/knowledge/api-keys', (req, res) => {
    const cid = req.params.cid;
    const raw = `gy-${crypto.randomBytes(16).toString('hex')}`;
    const item = { id: `ak-${Date.now().toString(36)}`, name: String(req.body?.name || '新建 Key'), prefix: raw.slice(0, 11), createdAt: nowIso(), lastUsedAt: null };
    kbApiKeys[cid] = [item, ...(kbApiKeys[cid] ?? [])];
    recordAudit(currentUser.displayName, 'CREATE_API_KEY', item.name, `在客户空间 ${cid} 创建 API 密钥`);
    res.status(201).json({ id: item.id, key: raw, note: '完整密钥只显示这一次，请立即保存' });
  });
  router.delete('/clients/:cid/knowledge/api-keys/:id', (req, res) => {
    const cid = req.params.cid;
    kbApiKeys[cid] = (kbApiKeys[cid] ?? []).filter((x) => x.id !== req.params.id);
    recordAudit(currentUser.displayName, 'DELETE_API_KEY', req.params.id, `删除客户空间 ${cid} 的 API 密钥`);
    res.status(204).end();
  });

  // ---------- Billing (Unified 1-Point Engine + Failure Refund + Channel Recharge) ----------
  router.get('/clients/:cid/billing/overview', (req, res) => {
    const cid = req.params.cid;
    const b = ensureBilling(cid);
    const bal = billingBalance(cid);
    const me = getActiveAccount();
    const refunded = b.records.filter((r) => r.status === 'REFUNDED');
    res.json({
      settings: { freeConfirmLimit: b.freeConfirmLimit },
      balance: bal,
      pricing: BILLING_PRICING,
      totals: {
        totalCalls: b.records.length,
        totalPoints: bal.used + bal.frozen,
        refundedCount: refunded.length,
        refundedPoints: refunded.reduce((s, r) => s + r.points, 0),
      },
      records: b.records,
      recharges: b.recharges,
      canManage: me?.role === 'ADMIN',
    });
  });

  router.put('/clients/:cid/billing/settings', (req, res) => {
    const cid = req.params.cid;
    const b = ensureBilling(cid);
    b.freeConfirmLimit = Math.max(0, Math.min(100000, Number(req.body?.freeConfirmLimit) || 0));
    recordAudit(currentUser.displayName, 'UPDATE_BILLING_LIMIT', cid, `免确认额度调整为 ${b.freeConfirmLimit} 积分`);
    res.json({ freeConfirmLimit: b.freeConfirmLimit });
  });

  router.post('/clients/:cid/billing/recharge', (req, res) => {
    const cid = req.params.cid;
    const me = getActiveAccount();
    if (!me || me.role !== 'ADMIN') return res.status(403).json({ message: '渠道积分充值与额度调配仅管理员可操作' });
    const deltaPoints = Math.trunc(Number(req.body?.deltaPoints) || 0);
    if (deltaPoints === 0 || Math.abs(deltaPoints) > 10_000_000) {
      return res.status(400).json({ message: '单次调整积分需为非零且不超过 10,000,000' });
    }
    const b = ensureBilling(cid);
    if (b.quota + deltaPoints < 0) return res.status(400).json({ message: '调整后总额度不能小于 0' });
    const channelName = String(req.body?.channelName || '官方直客').trim() || '官方直客';
    const salesOwner = String(req.body?.salesOwner || '').trim();
    const note = String(req.body?.note || '').trim();
    b.quota += deltaPoints;
    b.recharges.unshift({
      id: `rc-${Date.now().toString(36)}`,
      channelName,
      salesOwner,
      deltaPoints,
      note,
      by: me.displayName,
      at: nowIso(),
    });
    recordAudit(me.displayName, 'RECHARGE_POINTS', cid, `${channelName}${salesOwner ? ` / ${salesOwner}` : ''} ${deltaPoints > 0 ? '+' : ''}${deltaPoints} 积分`);
    res.status(201).json(billingBalance(cid));
  });

  // ---------- Team ----------
  const formatMemberRow = (a: MemberAccount, viewerUsername: string) => ({
    username: a.username,
    displayName: a.displayName,
    role: a.role,
    status: a.status,
    owner: a.owner,
    you: a.username === viewerUsername,
    createdAt: a.createdAt,
    lastLoginAt: a.lastLoginAt,
    revision: a.revision,
    allClients: a.role === 'ADMIN' || a.allClients,
    clients:
      a.role === 'ADMIN' || a.allClients
        ? clients.map((c) => ({ id: c.id, name: c.name, category: c.category }))
        : clients.filter((c) => a.clientIds.includes(c.id)).map((c) => ({ id: c.id, name: c.name, category: c.category })),
    subTeams: subTeams
      .filter((t) => t.memberUsernames.includes(a.username))
      .map((t) => ({ id: t.id, clientId: t.clientId, name: t.name })),
    outputWeek: a.outputWeek,
    outputTotal: a.outputTotal,
    pointsWeek: a.pointsWeek,
  });

  router.get('/team/members', (_req, res) => {
    const me = getActiveAccount()!;
    const visibleClientIds = me.role === 'ADMIN' || me.allClients ? clients.map((c) => c.id) : me.clientIds;
    const totalAvailable = visibleClientIds.reduce((sum, cid) => sum + billingBalance(cid).available, 0);
    const totalUsed = visibleClientIds.reduce((sum, cid) => sum + billingBalance(cid).used + billingBalance(cid).frozen, 0);
    res.json({
      canManage: me.role === 'ADMIN',
      you: me.username,
      clients: clients.map((c) => ({ id: c.id, name: c.name, category: c.category })),
      members: accountsStore.map((a) => formatMemberRow(a, me.username)),
      output: {
        week: accountsStore.reduce((s, a) => s + a.outputWeek, 0),
        pointsWeek: totalUsed,
        pointsTopKind: 'VIDEO',
        pointsTopShare: 50,
        pointsBalance: totalAvailable,
        weekUsable: 11,
        weekReviewing: 4,
        total: accountsStore.reduce((s, a) => s + a.outputTotal, 0),
        top: accountsStore.slice(0, 3).map((a) => ({ username: a.username, name: a.displayName, count: a.outputWeek })),
        recent: [
          { jobId: 'job-p-af1-remake-v1', at: '2026-12-13T10:12:00', by: '瑟提', client: 'Nike 鞋服组', project: 'Nike Air Force 1 · 一鞋三穿', no: 2 },
        ],
      },
    });
  });

  router.post('/team/members', (req, res) => {
    const me = getActiveAccount()!;
    if (me.role !== 'ADMIN') return res.status(403).json({ message: '只有管理员能开通成员账号' });
    const username = String(req.body?.username || '').trim();
    const displayName = String(req.body?.displayName || username).trim();
    const role = (['ADMIN', 'LEAD', 'BUYER', 'MAKER', 'VIEWER'].includes(req.body?.role) ? req.body.role : 'MAKER') as Role;
    const password = String(req.body?.password || '');
    const clientIds: string[] = Array.isArray(req.body?.clientIds) ? req.body.clientIds : [];
    if (!username || password.length < 8) return res.status(400).json({ message: '账号不能为空且密码至少 8 位' });
    if (accountsStore.some((a) => a.username.toLowerCase() === username.toLowerCase())) {
      return res.status(409).json({ message: '该登录账号已存在' });
    }
    const created: MemberAccount = {
      username,
      passwordHash: hashPassword(password),
      displayName,
      role,
      status: 'PENDING',
      owner: false,
      allClients: role === 'ADMIN',
      clientIds: role === 'ADMIN' ? clients.map((c) => c.id) : clientIds,
      createdAt: nowIso(),
      lastLoginAt: null,
      revision: 1,
      outputWeek: 0,
      outputTotal: 0,
      pointsWeek: 0,
    };
    accountsStore.push(created);
    recordAudit(me.displayName, 'CREATE_MEMBER', displayName, `开通${ROLE_LABEL[role]}账号（${username}）`);
    res.status(201).json(formatMemberRow(created, me.username));
  });

  router.put('/team/members/:username', (req, res) => {
    const me = getActiveAccount()!;
    if (me.role !== 'ADMIN') return res.status(403).json({ message: '只有管理员能修改成员权限' });
    const target = accountsStore.find((a) => a.username === req.params.username);
    if (!target) return res.status(404).json({ message: '团队里没有这个成员' });
    if (req.body?.displayName) target.displayName = String(req.body.displayName).trim();
    if (!target.owner && ['ADMIN', 'LEAD', 'BUYER', 'MAKER', 'VIEWER'].includes(req.body?.role)) {
      target.role = req.body.role as Role;
      target.allClients = target.role === 'ADMIN';
    }
    if (Array.isArray(req.body?.clientIds)) target.clientIds = req.body.clientIds;
    target.revision += 1;
    recordAudit(me.displayName, 'UPDATE_MEMBER', target.displayName, `调整角色为${ROLE_LABEL[target.role]}，分配 ${target.clientIds.length} 个客户空间`);
    res.json(formatMemberRow(target, me.username));
  });

  router.put('/team/members/:username/status', (req, res) => {
    const me = getActiveAccount()!;
    if (me.role !== 'ADMIN') return res.status(403).json({ message: '只有管理员能停用或启用成员' });
    const target = accountsStore.find((a) => a.username === req.params.username);
    if (!target) return res.status(404).json({ message: '团队里没有这个成员' });
    if (target.owner) return res.status(400).json({ message: '主账号不可停用' });
    target.status = req.body?.enabled ? 'ACTIVE' : 'DISABLED';
    target.revision += 1;
    recordAudit(me.displayName, target.status === 'DISABLED' ? 'DISABLE_MEMBER' : 'ENABLE_MEMBER', target.displayName, `账号状态变更为 ${target.status}`);
    res.json(formatMemberRow(target, me.username));
  });

  router.put('/team/members/:username/password', (req, res) => {
    const me = getActiveAccount()!;
    if (me.role !== 'ADMIN') return res.status(403).json({ message: '只有管理员能重置成员密码' });
    const target = accountsStore.find((a) => a.username === req.params.username);
    if (!target) return res.status(404).json({ message: '团队里没有这个成员' });
    const nextPwd = String(req.body?.password || '');
    if (nextPwd.length < 8) return res.status(400).json({ message: '新密码至少 8 位' });
    target.passwordHash = hashPassword(nextPwd);
    target.revision += 1;
    recordAudit(me.displayName, 'RESET_PASSWORD', target.displayName, '管理员重置了成员登录密码');
    res.json(formatMemberRow(target, me.username));
  });

  router.put('/team/me/password', (req, res) => {
    const me = getActiveAccount()!;
    const current = String(req.body?.current || '');
    const nextPwd = String(req.body?.next || '');
    if (!verifyPassword(current, me.passwordHash)) return res.status(400).json({ message: '当前密码不正确' });
    if (nextPwd.length < 8) return res.status(400).json({ message: '新密码至少 8 位' });
    me.passwordHash = hashPassword(nextPwd);
    me.revision += 1;
    recordAudit(me.displayName, 'CHANGE_OWN_PASSWORD', me.displayName, '修改个人登录密码');
    res.json({ status: 'ok' });
  });

  router.get('/team/events', (_req, res) => {
    res.json(teamEvents);
  });

  router.get('/team/workload', (_req, res) => {
    res.json({
      unassignedProjects: 0,
      clients: clients.map((c) => ({
        id: c.id,
        name: c.name,
        leads: ['瑟提', '林晓'],
        members: 3,
        projects: projects.filter((p) => p.clientId === c.id).length,
        inProgress: 2,
        unreviewed: 1,
        running: 0,
      })),
      members: [
        {
          username: 'seti',
          displayName: '瑟提',
          role: 'ADMIN',
          status: 'ACTIVE',
          you: true,
          projects: 3,
          inProgress: 1,
          unreviewed: 1,
          running: 0,
          reviewedThisWeek: 5,
          items: projects.slice(0, 3).map((p) => ({
            id: p.id,
            name: p.name,
            clientId: p.clientId,
            clientName: 'Nike 鞋服组',
            mode: p.mode,
            path: `/p/${p.id}`,
            state: p.status,
            inProgress: p.status !== 'DELIVERED',
            running: 0,
            unreviewed: p.status === 'REVIEW' ? 1 : 0,
            versions: 1,
            updatedAt: p.updatedAt,
          })),
        },
      ],
    });
  });

  // A-7: 自建云信号池与官方 Key 中转切换（仅管理员可访问）
  router.get('/system/relay-config', (_req, res) => {
    const me = getActiveAccount();
    if (!me || me.role !== 'ADMIN') {
      return res.status(403).json({ message: '上游模型中转配置仅管理员可查看和切换' });
    }
    res.json(relayConfig);
  });

  router.put('/system/relay-config', (req, res) => {
    const me = getActiveAccount();
    if (!me || me.role !== 'ADMIN') {
      return res.status(403).json({ message: '上游模型中转配置仅管理员可修改' });
    }
    if (req.body?.primaryChannel === 'CLOUD_POOL' || req.body?.primaryChannel === 'OFFICIAL_KEY') {
      relayConfig.primaryChannel = req.body.primaryChannel;
      relayConfig.lastSwitchAt = nowIso();
      relayConfig.lastSwitchReason = `管理员 ${me.displayName} 手动切换主承载通道为「${relayConfig.primaryChannel === 'CLOUD_POOL' ? '云信自建号池中转' : '官方直连 API Key'}」`;
    }
    if (req.body?.autoFailover != null) relayConfig.autoFailover = Boolean(req.body.autoFailover);
    if (req.body?.timeoutSec != null) relayConfig.timeoutSec = Math.max(5, Math.min(120, Number(req.body.timeoutSec) || 25));
    if (req.body?.maxRetries != null) relayConfig.maxRetries = Math.max(0, Math.min(5, Number(req.body.maxRetries) || 2));
    relayConfig.channels = relayConfig.channels.map((ch) => ({
      ...ch,
      status: ch.id === relayConfig.primaryChannel ? 'HEALTHY' : 'STANDBY',
    }));
    recordAudit(me.displayName, 'UPDATE_RELAY', relayConfig.primaryChannel, relayConfig.lastSwitchReason);
    res.json(relayConfig);
  });

  router.post('/system/relay-config/failover-test', (_req, res) => {
    const me = getActiveAccount();
    if (!me || me.role !== 'ADMIN') {
      return res.status(403).json({ message: '容灾切换演练仅管理员可执行' });
    }
    const nextChannel = relayConfig.primaryChannel === 'CLOUD_POOL' ? 'OFFICIAL_KEY' : 'CLOUD_POOL';
    relayConfig.primaryChannel = nextChannel;
    relayConfig.lastSwitchAt = nowIso();
    relayConfig.lastSwitchReason = `模拟上游异常触发自动容灾，已无缝切换至「${nextChannel === 'CLOUD_POOL' ? '云信自建号池中转' : '官方直连 API Key'}」`;
    relayConfig.channels = relayConfig.channels.map((ch) => ({
      ...ch,
      status: ch.id === nextChannel ? 'HEALTHY' : 'STANDBY',
    }));
    recordAudit(me.displayName, 'RELAY_FAILOVER_TEST', nextChannel, relayConfig.lastSwitchReason);
    res.json(relayConfig);
  });

  // 严格的 404 中文兜底：绝不再用 { ok: true } 静默吞掉缺失接口
  router.all('*', (req, res) => {
    res.status(404).json({
      message: `请求的接口（${req.method} ${req.path}）暂未开放或路径已变更。解决方案：请刷新页面重试；如问题持续，请返回工作台首页重新进入。`,
    });
  });

  return router;
}
