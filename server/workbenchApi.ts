import crypto from 'crypto';
import express, { Request, Response, NextFunction } from 'express';
import {
  chargePointsAtomic,
  checkForbiddenWords,
  encryptApiKey,
  getDb,
  hashPassword,
  isAdminOrLead,
  POINT_PRICING,
  refundPointsAtomic,
  saveDb,
  toPublicClient,
  toPublicUser,
  validateAllowedUrl,
  verifyPassword,
} from './workbenchStore';
import {
  runAssistantAgent,
  runDramaScriptGen,
  runProDirectorTurn,
  runRemakeAdaptation,
  runSimpleStoryboard,
  runSkuAiParse,
  runVisualBriefGen,
} from './workbenchAi';
import {
  BillingMode,
  LaunchRecordItem,
  ModelProfile,
  PointActionKey,
  ProjectItem,
  RenderJobItem,
  StoryboardShot,
  UserRole,
  VideoMode,
} from '../src/types/workbench';

const IMG_AF1 = '/src/assets/images/product_af1_sneaker_1797188339645.jpg';
const IMG_MODEL_F = '/src/assets/images/model_urban_fashion_1797188339651.jpg';
const IMG_MODEL_M = '/src/assets/images/model_street_athletic_1797188341557.jpg';
const IMG_DRAMA = '/src/assets/images/drama_hongguo_frame_1797188340867.jpg';

const UNIFIED_LOGIN_ERROR = '账号或密码错误，请联系团队管理员确认账号状态';

// Server-side in-memory session store & login rate limiter
const sessions = new Map<string, { userId: string; createdAt: number }>();
const loginFailures = new Map<string, { count: number; lockUntil: number }>();

interface AuthedRequest extends Request {
  authUserId?: string;
}

function getAuthedUser(req: AuthedRequest) {
  const db = getDb();
  return db.users.find((u) => u.id === req.authUserId) ?? null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: '请先登录光影云工作台' });
    return;
  }
  const sess = sessions.get(match[1]);
  if (!sess) {
    res.status(401).json({ error: '登录会话已失效，请重新登录' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === sess.userId);
  if (!user || user.status !== 'ACTIVE') {
    sessions.delete(match[1]);
    res.status(401).json({ error: '账号不可用，请联系管理员' });
    return;
  }
  req.authUserId = user.id;
  next();
}

function assertClientAccess(
  user: ReturnType<typeof getAuthedUser>,
  clientId: string,
): { ok: true } | { ok: false; status: number; error: string } {
  if (!user) return { ok: false, status: 401, error: '未登录' };
  if (user.role === 'ADMIN') return { ok: true };
  if (!user.clientIds.includes(clientId)) {
    return { ok: false, status: 403, error: '无权访问该客户工作空间的数据' };
  }
  return { ok: true };
}

function buildSrtFromShots(shots: StoryboardShot[]): string {
  let cursor = 0;
  const fmt = (sec: number) => {
    const h = String(Math.floor(sec / 3600)).padStart(2, '0');
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const s = String(Math.floor(sec % 60)).padStart(2, '0');
    return `${h}:${m}:${s},000`;
  };
  return shots
    .map((shot, idx) => {
      const start = cursor;
      cursor += Math.max(2, Math.round(shot.durationSec || 4));
      return `${idx + 1}\n${fmt(start)} --> ${fmt(cursor)}\n${shot.narration || shot.onScreenText}\n`;
    })
    .join('\n');
}

export function createWorkbenchRouter(): express.Router {
  const router = express.Router();

  // ---- Auth: Login (with rate-limit & unified error) ----
  router.post('/auth/login', (req, res) => {
    const phone = String(req.body?.phone ?? '').trim();
    const password = String(req.body?.password ?? '');
    if (!phone || !password) {
      res.status(400).json({ error: UNIFIED_LOGIN_ERROR });
      return;
    }

    const now = Date.now();
    const failState = loginFailures.get(phone);
    if (failState && failState.lockUntil > now) {
      const remainMin = Math.ceil((failState.lockUntil - now) / 60000);
      res.status(429).json({ error: `连续失败次数过多，请 ${remainMin} 分钟后再试` });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.phone === phone);
    const valid =
      user !== undefined &&
      user.status === 'ACTIVE' &&
      verifyPassword(password, user.salt, user.passwordHash);

    if (!valid || !user) {
      const nextCount = (failState?.count ?? 0) + 1;
      loginFailures.set(phone, {
        count: nextCount,
        lockUntil: nextCount >= 5 ? now + 15 * 60 * 1000 : 0,
      });
      res.status(401).json({ error: UNIFIED_LOGIN_ERROR });
      return;
    }

    loginFailures.delete(phone);
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { userId: user.id, createdAt: now });
    res.json({ token, user: toPublicUser(user) });
  });

  // ---- Auth: Invite-Only B2B Registration ----
  router.post('/auth/register', (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const phone = String(req.body?.phone ?? '').trim();
    const password = String(req.body?.password ?? '');
    const inviteCode = String(req.body?.inviteCode ?? '').trim().toUpperCase();

    if (!name || !/^1\d{10}$/.test(phone) || password.length < 8 || !inviteCode) {
      res.status(400).json({ error: '请填写姓名、11 位手机号、至少 8 位密码及有效企业邀请码' });
      return;
    }

    const db = getDb();
    if (db.users.some((u) => u.phone === phone)) {
      res.status(409).json({ error: '该手机号已开通团队账号，请直接登录' });
      return;
    }

    const invite = db.invites.find((inv) => inv.code.toUpperCase() === inviteCode);
    if (!invite || invite.usedCount >= invite.maxUses || new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(403).json({ error: '企业邀请码无效或已过期，请联系团队管理员获取' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const newUser = {
      id: `u-${Date.now()}`,
      name,
      phone,
      role: invite.role,
      avatarText: name.slice(-2),
      clientIds: [invite.clientId],
      status: 'ACTIVE' as const,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      salt,
    };
    db.users.push(newUser);
    invite.usedCount += 1;
    saveDb();

    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { userId: newUser.id, createdAt: Date.now() });
    res.status(201).json({ token, user: toPublicUser(newUser) });
  });

  router.post('/auth/logout', (req, res) => {
    const match = (req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
    if (match) sessions.delete(match[1]);
    res.json({ ok: true });
  });

  // ---- Bootstrap workspace for active client ----
  router.get('/bootstrap', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const accessibleClients =
      user.role === 'ADMIN'
        ? db.clients
        : db.clients.filter((c) => user.clientIds.includes(c.id));

    if (accessibleClients.length === 0) {
      res.status(403).json({ error: '当前账号尚未分配客户空间' });
      return;
    }

    const requestedClientId = typeof req.query.clientId === 'string' ? req.query.clientId : '';
    const active = accessibleClients.find((c) => c.id === requestedClientId) ?? accessibleClients[0];
    const cid = active.id;

    res.json({
      user: toPublicUser(user),
      clients: accessibleClients.map(toPublicClient),
      activeClient: toPublicClient(active),
      pricing: POINT_PRICING,
      folders: db.folders.filter((f) => f.clientId === cid),
      projects: db.projects.filter((p) => p.clientId === cid),
      spus: db.spus.filter((s) => s.clientId === cid),
      feishuConfig: db.feishuConfigs[cid] ?? {
        clientId: cid,
        tableUrl: '',
        appToken: '',
        tableId: '',
        autoSync: false,
        lastSyncAt: null,
        lastSyncCount: 0,
      },
      brandKnowledge: db.brandKnowledge.filter((b) => b.clientId === cid),
      forbiddenWords: db.forbiddenWords.filter((f) => f.clientId === cid),
      platformRules: db.platformRules,
      hotMemes: db.hotMemes,
      hotMusic: db.hotMusic,
      models: db.models.filter((m) => m.clientId === cid),
      voices: db.voices.filter((v) => v.clientId === cid),
      references: db.references.filter((r) => r.clientId === cid || r.category.includes('跨品类')),
      renderJobs: db.renderJobs.filter((j) => j.clientId === cid),
      ledger: db.ledger.filter((l) => l.clientId === cid).slice(0, 60),
      launchRecords: db.launchRecords.filter((r) => r.clientId === cid),
      winningGenes: db.winningGenes.filter((g) => g.clientId === cid),
      members: db.users.map(toPublicUser),
      invites: isAdminOrLead(user.role) ? db.invites : [],
    });
  });

  // ---- Home Data Assistant / Marketing Agent (Deducts 2 pts, auto-refunds on error) ----
  router.post('/ai/assistant', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const clientId = String(req.body?.clientId ?? '');
    const prompt = String(req.body?.prompt ?? '').trim();
    const agentMode = String(req.body?.agentMode ?? '数据 Agent');
    const skuId = String(req.body?.skuId ?? '');

    const access = assertClientAccess(user, clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (!prompt) {
      res.status(400).json({ error: '请输入你想分析或策划的内容' });
      return;
    }

    const charge = chargePointsAtomic({
      db,
      clientId,
      user,
      action: 'ASSISTANT_CHAT',
      note: `${agentMode}：${prompt.slice(0, 32)}`,
    });
    if (!charge.ok) {
      res.status(charge.status).json({ error: charge.error });
      return;
    }

    try {
      const client = db.clients.find((c) => c.id === clientId)!;
      const allSkus = db.spus.filter((s) => s.clientId === clientId).flatMap((spu) =>
        spu.skus.map((sku) => ({ spu, sku })),
      );
      const selected = allSkus.find((x) => x.sku.id === skuId);
      const skuContext = selected
        ? `${selected.spu.title} / ${selected.sku.name}（¥${selected.sku.price}，卖点：${selected.sku.sellingPoint}；SPU核心卖点：${selected.spu.coreSellingPoints.join('；')}）`
        : allSkus
            .slice(0, 3)
            .map((x) => `${x.sku.name}(¥${x.sku.price})`)
            .join('、');

      const result = await runAssistantAgent({
        prompt,
        agentMode,
        clientName: client.name,
        skuContext,
        memeContext: db.hotMemes.slice(0, 3).map((m) => `${m.title}:${m.hookTemplate}`).join('\n'),
        geneContext: db.winningGenes
          .filter((g) => g.clientId === clientId)
          .map((g) => `${g.title}(CTR ${g.ctr}%, ROAS ${g.roas})`)
          .join('\n'),
        ruleContext: db.platformRules.map((r) => `${r.platform}:${r.hookSpec}`).join('\n'),
      });

      res.json({
        ...result,
        pointsCharged: charge.charged,
        balanceAfter: charge.balanceAfter,
        billingMode: charge.billingMode,
      });
    } catch (err) {
      const balanceAfter = refundPointsAtomic({
        db,
        clientId,
        user,
        action: 'ASSISTANT_CHAT',
        amount: charge.charged,
        reason: '模型调用异常，已自动退回积分',
      });
      res.status(503).json({
        error: err instanceof Error ? err.message : '数据助手暂时繁忙，本次积分已自动退回',
        refunded: charge.charged > 0,
        balanceAfter,
      });
    }
  });

  // ---- Products: Feishu Sync Config + AI SPU/SKU Parse (Deducts 2 pts) ----
  router.put('/products/feishu-config', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const clientId = String(req.body?.clientId ?? '');
    const access = assertClientAccess(user, clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法修改飞书同步配置' });
      return;
    }

    const tableUrl = String(req.body?.tableUrl ?? '').trim();
    const check = validateAllowedUrl(tableUrl, 'feishu');
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }

    const appToken = String(req.body?.appToken ?? '').trim() || 'bascnLiveSync';
    const tableId = String(req.body?.tableId ?? '').trim() || 'tblSpuCatalog';
    const autoSync = Boolean(req.body?.autoSync);

    db.feishuConfigs[clientId] = {
      clientId,
      tableUrl: check.url,
      appToken,
      tableId,
      autoSync,
      lastSyncAt: new Date().toISOString(),
      lastSyncCount: db.spus.filter((s) => s.clientId === clientId).reduce((acc, s) => acc + s.skus.length, 0),
    };
    saveDb();
    res.json({ feishuConfig: db.feishuConfigs[clientId] });
  });

  router.post('/products/ai-import', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const clientId = String(req.body?.clientId ?? '');
    const rawText = String(req.body?.rawText ?? '').trim();
    const source = (req.body?.source === 'FEISHU' ? 'FEISHU' : 'CSV') as 'FEISHU' | 'CSV';

    const access = assertClientAccess(user, clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法导入商品' });
      return;
    }
    if (!rawText) {
      res.status(400).json({ error: '请粘贴表格内容、上传 CSV 或同步飞书货盘行' });
      return;
    }

    const charge = chargePointsAtomic({
      db,
      clientId,
      user,
      action: 'SKU_AI_PARSE',
      note: `${source === 'FEISHU' ? '飞书多维表格' : 'CSV/表格'} AI 识别拆解 SPU/SKU`,
    });
    if (!charge.ok) {
      res.status(charge.status).json({ error: charge.error });
      return;
    }

    try {
      const parsed = await runSkuAiParse({
        rawText,
        sourceLabel: source === 'FEISHU' ? '飞书多维表格同步' : '表格/CSV 导入',
      });

      const spuId = `spu-${Date.now()}`;
      const newSpu = {
        id: spuId,
        clientId,
        spuCode: `SPU-${String(Date.now()).slice(-5)}`,
        title: parsed.spuTitle,
        brand: parsed.brand,
        category: parsed.category,
        source,
        coverUrl: IMG_AF1,
        coreSellingPoints: parsed.coreSellingPoints,
        targetAudience: parsed.targetAudience,
        priceRange:
          parsed.skus.length > 0
            ? `¥${Math.min(...parsed.skus.map((s) => s.price))} - ¥${Math.max(...parsed.skus.map((s) => s.price))}`
            : '¥299',
        updatedAt: new Date().toISOString(),
        skus: parsed.skus.map((sku, idx) => ({
          id: `sku-${Date.now()}-${idx}`,
          skuCode: sku.skuCode,
          name: sku.name,
          color: sku.color,
          size: sku.size,
          price: Number(sku.price) || 299,
          stock: Number(sku.stock) || 100,
          sellingPoint: sku.sellingPoint,
          imageUrl: IMG_AF1,
        })),
      };

      db.spus.unshift(newSpu);
      if (source === 'FEISHU' && db.feishuConfigs[clientId]) {
        db.feishuConfigs[clientId].lastSyncAt = new Date().toISOString();
        db.feishuConfigs[clientId].lastSyncCount += newSpu.skus.length;
      }
      saveDb();

      res.status(201).json({
        spu: newSpu,
        pointsCharged: charge.charged,
        balanceAfter: charge.balanceAfter,
      });
    } catch (err) {
      const balanceAfter = refundPointsAtomic({
        db,
        clientId,
        user,
        action: 'SKU_AI_PARSE',
        amount: charge.charged,
        reason: 'AI 拆解商品失败，已自动退回积分',
      });
      res.status(503).json({
        error: err instanceof Error ? err.message : '商品识别失败，已退回积分',
        balanceAfter,
      });
    }
  });

  // ---- Products: Manual SPU/SKU creation (0 pts) ----
  router.post('/products/manual', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const clientId = String(req.body?.clientId ?? '');
    const access = assertClientAccess(user, clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法新建商品' });
      return;
    }
    const title = String(req.body?.title ?? '').trim();
    const skuName = String(req.body?.skuName ?? '').trim();
    const price = Number(req.body?.price) || 399;
    const sellingPoint = String(req.body?.sellingPoint ?? '').trim();
    if (!title || !skuName) {
      res.status(400).json({ error: '请填写 SPU 名称与至少一个 SKU 规格' });
      return;
    }

    const newSpu = {
      id: `spu-${Date.now()}`,
      clientId,
      spuCode: `MAN-${String(Date.now()).slice(-5)}`,
      title,
      brand: String(req.body?.brand ?? '自有品牌').trim() || '自有品牌',
      category: String(req.body?.category ?? '服饰鞋包').trim() || '服饰鞋包',
      source: 'MANUAL' as const,
      coverUrl: IMG_AF1,
      coreSellingPoints: sellingPoint ? [sellingPoint] : ['高转化核心单品'],
      targetAudience: String(req.body?.targetAudience ?? '18-35岁抖音高活跃人群'),
      priceRange: `¥${price}`,
      updatedAt: new Date().toISOString(),
      skus: [
        {
          id: `sku-${Date.now()}-0`,
          skuCode: `SKU-${String(Date.now()).slice(-4)}`,
          name: skuName,
          color: String(req.body?.color ?? '主推色'),
          size: String(req.body?.size ?? '均码'),
          price,
          stock: Number(req.body?.stock) || 200,
          sellingPoint: sellingPoint || '精选主推爆款规格',
          imageUrl: IMG_AF1,
        },
      ],
    };
    db.spus.unshift(newSpu);
    saveDb();
    res.status(201).json({ spu: newSpu });
  });

  // ---- Knowledge Hub: Brand, Forbidden Words, Hot Memes ----
  router.post('/knowledge/forbidden-words', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const clientId = String(req.body?.clientId ?? '');
    const access = assertClientAccess(user, clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法维护违禁词' });
      return;
    }
    const word = String(req.body?.word ?? '').trim();
    const replacement = String(req.body?.replacement ?? '').trim();
    const severity = req.body?.severity === 'WARN' ? 'WARN' : 'BLOCK';
    if (!word) {
      res.status(400).json({ error: '请输入违禁词内容' });
      return;
    }
    const item = {
      id: `fw-${Date.now()}`,
      clientId,
      word,
      severity: severity as 'BLOCK' | 'WARN',
      replacement: replacement || '合规表达替换',
      category: String(req.body?.category ?? '自定义风控'),
    };
    db.forbiddenWords.unshift(item);
    saveDb();
    res.status(201).json({ item });
  });

  router.delete('/knowledge/forbidden-words/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法删除违禁词' });
      return;
    }
    const idx = db.forbiddenWords.findIndex((f) => f.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '词条不存在' });
      return;
    }
    const access = assertClientAccess(user, db.forbiddenWords[idx].clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    db.forbiddenWords.splice(idx, 1);
    saveDb();
    res.json({ ok: true });
  });

  router.post('/knowledge/memes', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法新增热梗' });
      return;
    }
    const title = String(req.body?.title ?? '').trim();
    const hookTemplate = String(req.body?.hookTemplate ?? '').trim();
    if (!title || !hookTemplate) {
      res.status(400).json({ error: '请填写热梗标题与前3秒钩子句式' });
      return;
    }
    const item = {
      id: `meme-${Date.now()}`,
      title,
      category: String(req.body?.category ?? '全网爆梗'),
      heatScore: Number(req.body?.heatScore) || 94,
      hookTemplate,
      exampleLine: String(req.body?.exampleLine ?? hookTemplate),
      applicableCategories: ['全品类'],
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    db.hotMemes.unshift(item);
    saveDb();
    res.status(201).json({ item });
  });

  // ---- Asset Hub: Custom Model Creation with AI Lookbook Lock (Deducts 4 pts) ----
  router.post('/assets/models', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const clientId = String(req.body?.clientId ?? '');
    const access = assertClientAccess(user, clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法创建自定义模特' });
      return;
    }

    const name = String(req.body?.name ?? '').trim();
    if (!name) {
      res.status(400).json({ error: '请输入模特名称' });
      return;
    }

    const gender: '女' | '男' = req.body?.gender === '男' ? '男' : '女';
    const faceStyle = String(req.body?.faceStyle ?? '自然高级骨相');
    const vibe = String(req.body?.vibe ?? '都市松弛感');
    const outfitTop = String(req.body?.outfitTop ?? '极简针织上衣');
    const outfitBottom = String(req.body?.outfitBottom ?? '高腰阔腿裤');
    const outfitShoes = String(req.body?.outfitShoes ?? '纯白板鞋');
    const outfitAccessory = String(req.body?.outfitAccessory ?? '简约耳饰');

    const charge = chargePointsAtomic({
      db,
      clientId,
      user,
      action: 'MODEL_LOOKBOOK_GEN',
      note: `自定义模特定妆与穿搭锁定：${name}`,
    });
    if (!charge.ok) {
      res.status(charge.status).json({ error: charge.error });
      return;
    }

    try {
      const brief = await runVisualBriefGen({
        kind: 'MODEL_LOOKBOOK',
        subjectDesc: `${gender}性，${faceStyle}，气质：${vibe}，上装：${outfitTop}，下装：${outfitBottom}，鞋履：${outfitShoes}，配饰：${outfitAccessory}`,
      });

      const model: ModelProfile = {
        id: `m-${Date.now()}`,
        clientId,
        name,
        gender,
        ageRange: String(req.body?.ageRange ?? '23-28岁'),
        faceStyle,
        vibe,
        outfitTop,
        outfitBottom,
        outfitShoes,
        outfitAccessory,
        authStatus: 'AUTHORIZED',
        authExpiry: '2027-12-31',
        avatarUrl: gender === '男' ? IMG_MODEL_M : IMG_MODEL_F,
        lookbookPromptSummary: `${brief.compositionSummary}（${brief.lightingNote}）`,
      };
      db.models.unshift(model);
      saveDb();
      res.status(201).json({
        model,
        pointsCharged: charge.charged,
        balanceAfter: charge.balanceAfter,
      });
    } catch (err) {
      const balanceAfter = refundPointsAtomic({
        db,
        clientId,
        user,
        action: 'MODEL_LOOKBOOK_GEN',
        amount: charge.charged,
        reason: '自定义模特定妆生成失败，已退回积分',
      });
      res.status(503).json({
        error: err instanceof Error ? err.message : '定妆生成失败，已退回积分',
        balanceAfter,
      });
    }
  });

  // ---- Projects: Create / Pin / Folder ----
  router.post('/projects', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const clientId = String(req.body?.clientId ?? '');
    const access = assertClientAccess(user, clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法新建项目' });
      return;
    }

    const mode = (['simple', 'pro', 'remake', 'drama'].includes(req.body?.mode)
      ? req.body.mode
      : 'simple') as VideoMode;
    const skuId = String(req.body?.skuId ?? '');
    const allSkus = db.spus.filter((s) => s.clientId === clientId).flatMap((spu) =>
      spu.skus.map((sku) => ({ spu, sku })),
    );
    const chosen = allSkus.find((x) => x.sku.id === skuId) ?? allSkus[0];
    const folders = db.folders.filter((f) => f.clientId === clientId);
    const modeLabel = { simple: '简易', pro: '专业', remake: '复刻', drama: '短剧' }[mode];

    const project: ProjectItem = {
      id: `p-${Date.now()}`,
      clientId,
      folderId: String(req.body?.folderId || folders[0]?.id || 'f-default'),
      title: String(req.body?.title ?? '').trim() || `${chosen?.spu.brand ?? '新项目'} · ${modeLabel}`,
      mode,
      pinned: false,
      skuId: chosen?.sku.id ?? '',
      spuTitle: chosen?.spu.title ?? '未选择商品',
      skuLabel: chosen?.sku.name ?? '请在左侧选择 SKU',
      status: 'DRAFT',
      updatedAt: '刚刚',
      plainBrief: String(req.body?.plainBrief ?? ''),
      selectedModelId: db.models.find((m) => m.clientId === clientId)?.id,
      selectedVoiceId: db.voices.find((v) => v.clientId === clientId)?.id,
      selectedMemeId: db.hotMemes[0]?.id,
      selectedMusicId: db.hotMusic[0]?.id,
      shots: [],
      creativeDirections: [],
      chatMessages: [],
      remakeSubMode: 'CROSS_CATEGORY',
      dramaSubMode: 'PLAIN_TO_HONGGUO',
      dramaSceneStyle: '红果都市轻奢实拍风 · 暖金映画质感',
      dramaCharacters: [
        { name: '沈知意（女主）', role: '气场逆袭主角', modelId: db.models.find((m) => m.clientId === clientId)?.id, trait: '干练飒爽' },
        { name: '陆泽（对手）', role: '冲突反派角色', trait: '先倨后恭' },
      ],
    };

    db.projects.unshift(project);
    saveDb();
    res.status(201).json({ project });
  });

  router.patch('/projects/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const project = db.projects.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ error: '项目不存在' });
      return;
    }
    const access = assertClientAccess(user, project.clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法修改项目' });
      return;
    }

    const allowedFields: (keyof ProjectItem)[] = [
      'title',
      'pinned',
      'folderId',
      'skuId',
      'spuTitle',
      'skuLabel',
      'plainBrief',
      'selectedModelId',
      'selectedVoiceId',
      'selectedMemeId',
      'selectedMusicId',
      'shots',
      'creativeDirections',
      'remakeSubMode',
      'referenceVideoId',
      'remakeMasks',
      'dramaSubMode',
      'dramaTitle',
      'dramaCharacters',
      'dramaSceneStyle',
      'dramaPlacementNote',
    ];
    for (const key of allowedFields) {
      if (req.body?.[key] !== undefined) {
        (project as unknown as Record<string, unknown>)[key] = req.body[key];
      }
    }
    project.updatedAt = '刚刚';
    saveDb();
    res.json({ project });
  });

  // ---- Mode 1: Simple Mode Storyboard Generation (3 pts) ----
  router.post('/studio/simple/generate', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const projectId = String(req.body?.projectId ?? '');
    const project = db.projects.find((p) => p.id === projectId);
    if (!project) {
      res.status(404).json({ error: '项目不存在' });
      return;
    }
    const access = assertClientAccess(user, project.clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法调用 AI 生成' });
      return;
    }

    const plainBrief = String(req.body?.plainBrief ?? project.plainBrief ?? '').trim();
    const skuId = String(req.body?.skuId ?? project.skuId);
    if (!plainBrief) {
      res.status(400).json({ error: '请先用大白话写下你想怎么拍这条商品视频' });
      return;
    }

    const allSkus = db.spus.filter((s) => s.clientId === project.clientId).flatMap((spu) =>
      spu.skus.map((sku) => ({ spu, sku })),
    );
    const picked = allSkus.find((x) => x.sku.id === skuId) ?? allSkus[0];
    if (!picked) {
      res.status(400).json({ error: '请先在商品库中添加并选择一个 SKU' });
      return;
    }

    const charge = chargePointsAtomic({
      db,
      clientId: project.clientId,
      user,
      action: 'SIMPLE_STORYBOARD',
      projectId: project.id,
      note: `简易模式千川分镜：${picked.sku.name}`,
    });
    if (!charge.ok) {
      res.status(charge.status).json({ error: charge.error });
      return;
    }

    try {
      const meme = db.hotMemes.find((m) => m.id === (req.body?.selectedMemeId ?? project.selectedMemeId));
      const music = db.hotMusic.find((m) => m.id === (req.body?.selectedMusicId ?? project.selectedMusicId));
      const model = db.models.find((m) => m.id === (req.body?.selectedModelId ?? project.selectedModelId));
      const fws = db.forbiddenWords.filter((f) => f.clientId === project.clientId && f.severity === 'BLOCK').map((f) => f.word);

      const generated = await runSimpleStoryboard({
        skuName: `${picked.spu.title} - ${picked.sku.name}（¥${picked.sku.price}）`,
        sellingPoints: `${picked.sku.sellingPoint}；${picked.spu.coreSellingPoints.join('；')}`,
        plainBrief,
        memeInfo: meme ? `${meme.title}（参考句式：${meme.hookTemplate}）` : '',
        musicInfo: music ? `${music.title}（${music.bpm}BPM，${music.beatPoints}）` : '',
        modelInfo: model ? `${model.name}（${model.vibe}，穿搭：${model.outfitTop}+${model.outfitBottom}）` : '',
        platformRule: db.platformRules[0]?.hookSpec ?? '',
        forbiddenWords: fws,
      });

      project.skuId = picked.sku.id;
      project.spuTitle = picked.spu.title;
      project.skuLabel = picked.sku.name;
      project.plainBrief = plainBrief;
      project.title = generated.title || project.title;
      project.selectedMemeId = meme?.id;
      project.selectedMusicId = music?.id;
      project.selectedModelId = model?.id;
      project.selectedVoiceId = req.body?.selectedVoiceId ?? project.selectedVoiceId;
      project.status = 'SCRIPT_READY';
      project.updatedAt = '刚刚';
      project.shots = generated.shots.map((s, idx) => ({
        id: `shot-${Date.now()}-${idx}`,
        index: idx + 1,
        ...s,
      }));
      saveDb();

      res.json({
        project,
        qianchuanAngle: generated.qianchuanAngle,
        pointsCharged: charge.charged,
        balanceAfter: charge.balanceAfter,
      });
    } catch (err) {
      const balanceAfter = refundPointsAtomic({
        db,
        clientId: project.clientId,
        user,
        action: 'SIMPLE_STORYBOARD',
        amount: charge.charged,
        projectId: project.id,
        reason: '简易模式分镜生成失败，已自动退回积分',
      });
      res.status(503).json({
        error: err instanceof Error ? err.message : '分镜生成失败，积分已退回',
        balanceAfter,
      });
    }
  });

  // ---- Mode 2: Pro Mode TapNow Dialogue + Live Script Sync (2 pts) ----
  router.post('/studio/pro/chat', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const projectId = String(req.body?.projectId ?? '');
    const message = String(req.body?.message ?? '').trim();
    const refs: string[] = Array.isArray(req.body?.refs) ? req.body.refs.map(String) : [];

    const project = db.projects.find((p) => p.id === projectId);
    if (!project) {
      res.status(404).json({ error: '项目不存在' });
      return;
    }
    const access = assertClientAccess(user, project.clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法对话改稿' });
      return;
    }
    if (!message) {
      res.status(400).json({ error: '请输入对编导 Agent 的指令' });
      return;
    }

    const charge = chargePointsAtomic({
      db,
      clientId: project.clientId,
      user,
      action: 'PRO_DIRECTOR_CHAT',
      projectId: project.id,
      note: `专业编导对话：${message.slice(0, 28)}`,
    });
    if (!charge.ok) {
      res.status(charge.status).json({ error: charge.error });
      return;
    }

    try {
      const allSkus = db.spus.filter((s) => s.clientId === project.clientId).flatMap((spu) =>
        spu.skus.map((sku) => ({ spu, sku })),
      );
      const picked = allSkus.find((x) => x.sku.id === (req.body?.skuId || project.skuId)) ?? allSkus[0];
      const fws = db.forbiddenWords.filter((f) => f.clientId === project.clientId && f.severity === 'BLOCK').map((f) => f.word);
      const genes = db.winningGenes.filter((g) => g.clientId === project.clientId).map((g) => g.title).join('；');

      const turn = await runProDirectorTurn({
        skuName: picked ? `${picked.spu.title} - ${picked.sku.name}` : project.skuLabel,
        sellingPoints: picked ? `${picked.sku.sellingPoint}；${picked.spu.coreSellingPoints.join('；')}` : '',
        userMessage: `${refs.length ? `[引用：${refs.join(' ')}] ` : ''}${message}`,
        currentShotsJson: JSON.stringify(project.shots.map((s) => ({ index: s.index, visualDesc: s.visualDesc, narration: s.narration }))),
        memeAndGeneContext: `跑赢基因：${genes}；热梗：${db.hotMemes.slice(0, 2).map((m) => m.title).join('、')}`,
        forbiddenWords: fws,
      });

      const timeStr = new Date().toTimeString().slice(0, 5);
      project.chatMessages = [
        ...(project.chatMessages ?? []),
        { id: `cm-u-${Date.now()}`, role: 'user', content: message, refs, createdAt: timeStr },
        { id: `cm-a-${Date.now() + 1}`, role: 'assistant', content: turn.reply, createdAt: timeStr },
      ];
      project.creativeDirections = turn.creativeDirections.map((d, i) => ({
        id: `cd-${Date.now()}-${i}`,
        ...d,
        selected: i === 0,
      }));
      project.shots = turn.shots.map((s, idx) => ({
        id: `ps-${Date.now()}-${idx}`,
        index: idx + 1,
        ...s,
      }));
      project.status = 'SCRIPT_READY';
      project.updatedAt = '刚刚';
      saveDb();

      res.json({
        project,
        updatedShotIndices: turn.updatedShotIndices,
        pointsCharged: charge.charged,
        balanceAfter: charge.balanceAfter,
      });
    } catch (err) {
      const balanceAfter = refundPointsAtomic({
        db,
        clientId: project.clientId,
        user,
        action: 'PRO_DIRECTOR_CHAT',
        amount: charge.charged,
        projectId: project.id,
        reason: '专业编导对话失败，已自动退回积分',
      });
      res.status(503).json({
        error: err instanceof Error ? err.message : '专业编导响应失败，已退回积分',
        balanceAfter,
      });
    }
  });

  // ---- Mode 3: Remake Parse (Cross-Category or Blender White-Model) (5 pts) ----
  router.post('/studio/remake/parse', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const projectId = String(req.body?.projectId ?? '');
    const subMode = req.body?.subMode === 'WHITE_MODEL' ? 'WHITE_MODEL' : 'CROSS_CATEGORY';
    const douyinUrl = String(req.body?.douyinUrl ?? '').trim();
    const referenceVideoId = String(req.body?.referenceVideoId ?? '');
    const userNote = String(req.body?.userNote ?? '').trim();

    const project = db.projects.find((p) => p.id === projectId);
    if (!project) {
      res.status(404).json({ error: '项目不存在' });
      return;
    }
    const access = assertClientAccess(user, project.clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法复刻拆解' });
      return;
    }

    if (douyinUrl) {
      const urlCheck = validateAllowedUrl(douyinUrl, 'douyin');
      if (!urlCheck.ok) {
        res.status(400).json({ error: urlCheck.error });
        return;
      }
    }

    const charge = chargePointsAtomic({
      db,
      clientId: project.clientId,
      user,
      action: 'VIDEO_PARSE_REMAKE',
      projectId: project.id,
      note: subMode === 'WHITE_MODEL' ? '白模局部主体替换拆解' : '全品类爆款结构迁移拆解',
    });
    if (!charge.ok) {
      res.status(charge.status).json({ error: charge.error });
      return;
    }

    try {
      const ref = db.references.find((r) => r.id === referenceVideoId) ?? db.references[0];
      const allSkus = db.spus.filter((s) => s.clientId === project.clientId).flatMap((spu) =>
        spu.skus.map((sku) => ({ spu, sku })),
      );
      const picked = allSkus.find((x) => x.sku.id === (req.body?.skuId || project.skuId)) ?? allSkus[0];
      const fws = db.forbiddenWords.filter((f) => f.clientId === project.clientId && f.severity === 'BLOCK').map((f) => f.word);

      const adapted = await runRemakeAdaptation({
        subMode,
        skuName: picked ? `${picked.spu.title} - ${picked.sku.name}` : project.skuLabel,
        skuSellingPoint: picked?.sku.sellingPoint ?? '',
        referenceTitle: douyinUrl ? `抖音链接爆款视频（${douyinUrl}）` : ref.title,
        referenceCategory: ref.category,
        referenceBeats: ref.beats.map((b) => `${b.timeRange} ${b.label}: ${b.detail}`).join('\n'),
        userNote,
        forbiddenWords: fws,
      });

      project.remakeSubMode = subMode;
      project.referenceVideoId = ref.id;
      project.plainBrief = userNote || adapted.strategySummary;
      project.status = 'SCRIPT_READY';
      project.updatedAt = '刚刚';
      project.shots = adapted.shots.map((s, idx) => ({
        id: `rm-${Date.now()}-${idx}`,
        index: idx + 1,
        ...s,
      }));
      if (subMode === 'WHITE_MODEL') {
        project.remakeMasks = [
          {
            id: `mask-${Date.now()}`,
            label: adapted.whiteModelSpec.targetPart || '局部替换主体锚点',
            xPct: 30,
            yPct: 58,
            wPct: 40,
            hPct: 30,
            replaceTarget: picked?.sku.name ?? project.skuLabel,
            lightingMatch: `${adapted.whiteModelSpec.lightingMatch} · ${adapted.whiteModelSpec.motionKeep}`,
          },
        ];
      }
      saveDb();

      res.json({
        project,
        strategySummary: adapted.strategySummary,
        whiteModelSpec: adapted.whiteModelSpec,
        pointsCharged: charge.charged,
        balanceAfter: charge.balanceAfter,
      });
    } catch (err) {
      const balanceAfter = refundPointsAtomic({
        db,
        clientId: project.clientId,
        user,
        action: 'VIDEO_PARSE_REMAKE',
        amount: charge.charged,
        projectId: project.id,
        reason: '复刻拆解失败，已自动退回积分',
      });
      res.status(503).json({
        error: err instanceof Error ? err.message : '复刻拆解失败，已退回积分',
        balanceAfter,
      });
    }
  });

  // ---- Mode 4: Hongguo Short Drama Script Gen (5 pts) & Storyboard Keyframe Gen (4 pts) ----
  router.post('/studio/drama/script', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const projectId = String(req.body?.projectId ?? '');
    const subMode = req.body?.subMode === 'REPLICATE_DOUYIN_DRAMA' ? 'REPLICATE_DOUYIN_DRAMA' : 'PLAIN_TO_HONGGUO';
    const plainIdea = String(req.body?.plainIdea ?? '').trim();
    const sceneStyle = String(req.body?.sceneStyle ?? '红果都市轻奢实拍风 · 暖金映画质感');
    const characters = Array.isArray(req.body?.characters) ? req.body.characters : [];

    const project = db.projects.find((p) => p.id === projectId);
    if (!project) {
      res.status(404).json({ error: '项目不存在' });
      return;
    }
    const access = assertClientAccess(user, project.clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法生成剧本' });
      return;
    }
    if (!plainIdea) {
      res.status(400).json({ error: '请用大白话输入短剧剧情脑洞或对标热剧梗概' });
      return;
    }

    const charge = chargePointsAtomic({
      db,
      clientId: project.clientId,
      user,
      action: 'DRAMA_SCRIPT_GEN',
      projectId: project.id,
      note: subMode === 'REPLICATE_DOUYIN_DRAMA' ? '复刻抖音热门短剧软广剧本' : '大白话转红果短剧投流剧本',
    });
    if (!charge.ok) {
      res.status(charge.status).json({ error: charge.error });
      return;
    }

    try {
      const allSkus = db.spus.filter((s) => s.clientId === project.clientId).flatMap((spu) =>
        spu.skus.map((sku) => ({ spu, sku })),
      );
      const picked = allSkus.find((x) => x.sku.id === (req.body?.skuId || project.skuId)) ?? allSkus[0];
      const fws = db.forbiddenWords.filter((f) => f.clientId === project.clientId && f.severity === 'BLOCK').map((f) => f.word);

      const script = await runDramaScriptGen({
        subMode,
        skuName: picked ? `${picked.spu.title} - ${picked.sku.name}` : project.skuLabel,
        skuSellingPoint: picked?.sku.sellingPoint ?? '',
        plainIdea,
        sceneStyle,
        charactersSummary: characters.map((c: { name: string; role: string; trait: string }) => `${c.name}(${c.role}，${c.trait})`).join('；') || '都市逆袭女主 + 冲突对手',
        forbiddenWords: fws,
      });

      project.dramaSubMode = subMode;
      project.dramaTitle = script.dramaTitle;
      project.dramaSceneStyle = sceneStyle;
      project.dramaPlacementNote = script.placementSummary;
      project.dramaCharacters = characters.length ? characters : project.dramaCharacters;
      project.plainBrief = plainIdea;
      project.title = script.dramaTitle;
      project.status = 'SCRIPT_READY';
      project.updatedAt = '刚刚';
      project.shots = script.shots.map((s, idx) => ({
        id: `dr-${Date.now()}-${idx}`,
        index: idx + 1,
        ...s,
        keyframeLocked: false,
      }));
      saveDb();

      res.json({
        project,
        pointsCharged: charge.charged,
        balanceAfter: charge.balanceAfter,
      });
    } catch (err) {
      const balanceAfter = refundPointsAtomic({
        db,
        clientId: project.clientId,
        user,
        action: 'DRAMA_SCRIPT_GEN',
        amount: charge.charged,
        projectId: project.id,
        reason: '红果短剧剧本生成失败，已自动退回积分',
      });
      res.status(503).json({
        error: err instanceof Error ? err.message : '短剧剧本生成失败，已退回积分',
        balanceAfter,
      });
    }
  });

  router.post('/studio/drama/keyframe', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const projectId = String(req.body?.projectId ?? '');
    const shotId = String(req.body?.shotId ?? '');
    const project = db.projects.find((p) => p.id === projectId);
    if (!project) {
      res.status(404).json({ error: '项目不存在' });
      return;
    }
    const access = assertClientAccess(user, project.clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法生成分镜图' });
      return;
    }

    const shot = project.shots.find((s) => s.id === shotId);
    if (!shot) {
      res.status(404).json({ error: '未找到指定分镜' });
      return;
    }

    const charge = chargePointsAtomic({
      db,
      clientId: project.clientId,
      user,
      action: 'DRAMA_KEYFRAME_GEN',
      projectId: project.id,
      note: `短剧第 ${shot.index} 镜分镜定妆图生成`,
    });
    if (!charge.ok) {
      res.status(charge.status).json({ error: charge.error });
      return;
    }

    try {
      const visual = await runVisualBriefGen({
        kind: 'DRAMA_KEYFRAME',
        subjectDesc: `场景风格：${project.dramaSceneStyle}；第 ${shot.index} 镜画面：${shot.visualDesc}；植入商品：${project.skuLabel}`,
      });

      const cycleCovers = [IMG_DRAMA, IMG_MODEL_F, IMG_AF1, IMG_MODEL_M];
      shot.keyframeUrl = cycleCovers[(shot.index - 1) % cycleCovers.length];
      shot.keyframeLocked = true;
      shot.keyframeComposition = `${visual.compositionSummary} · ${visual.lightingNote}`;
      project.updatedAt = '刚刚';
      saveDb();

      res.json({
        project,
        shot,
        pointsCharged: charge.charged,
        balanceAfter: charge.balanceAfter,
      });
    } catch (err) {
      const balanceAfter = refundPointsAtomic({
        db,
        clientId: project.clientId,
        user,
        action: 'DRAMA_KEYFRAME_GEN',
        amount: charge.charged,
        projectId: project.id,
        reason: '分镜图生成失败，已自动退回积分',
      });
      res.status(503).json({
        error: err instanceof Error ? err.message : '分镜图生成失败，已退回积分',
        balanceAfter,
      });
    }
  });

  // ---- Submit Video Render Job (Ad-Law Hard Block + Points Deduction + Optional Simulated Fail Refund Test) ----
  router.post('/render/submit', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const projectId = String(req.body?.projectId ?? '');
    const simulateFailure = Boolean(req.body?.simulateFailure);

    const project = db.projects.find((p) => p.id === projectId);
    if (!project) {
      res.status(404).json({ error: '项目不存在' });
      return;
    }
    const access = assertClientAccess(user, project.clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法提交视频渲染' });
      return;
    }

    // Hard block Ad-Law forbidden words before charging
    const fullText = [
      project.title,
      project.plainBrief,
      ...project.shots.map((s) => `${s.narration} ${s.onScreenText} ${s.visualDesc}`),
    ].join('\n');
    const hits = checkForbiddenWords(db, project.clientId, fullText);
    if (hits.length > 0) {
      res.status(422).json({
        error: `触发广告法违禁词拦截：${hits.map((h) => `「${h.word}」(建议替换为「${h.replacement}」)`).join('、')}`,
        forbiddenHits: hits,
      });
      return;
    }

    let actionKey: PointActionKey = 'VIDEO_RENDER_SIMPLE';
    if (project.mode === 'pro') actionKey = 'VIDEO_RENDER_PRO';
    else if (project.mode === 'remake') {
      actionKey = project.remakeSubMode === 'WHITE_MODEL' ? 'VIDEO_RENDER_WHITEMODEL' : 'VIDEO_RENDER_REMAKE';
    } else if (project.mode === 'drama') actionKey = 'VIDEO_RENDER_DRAMA';

    const jobId = `job-${Date.now()}`;
    const charge = chargePointsAtomic({
      db,
      clientId: project.clientId,
      user,
      action: actionKey,
      projectId: project.id,
      jobId,
      note: `提交渲染：${project.title}`,
    });
    if (!charge.ok) {
      res.status(charge.status).json({ error: charge.error });
      return;
    }

    const totalSec = Math.max(
      12,
      project.shots.reduce((acc, s) => acc + (Number(s.durationSec) || 4), 0),
    );
    const coverByMode: Record<VideoMode, string> = {
      simple: IMG_AF1,
      pro: IMG_MODEL_F,
      remake: IMG_MODEL_F,
      drama: IMG_DRAMA,
    };

    if (simulateFailure) {
      const balanceAfter = refundPointsAtomic({
        db,
        clientId: project.clientId,
        user,
        action: actionKey,
        amount: charge.charged,
        projectId: project.id,
        jobId,
        reason: '上游视频生成通道返回超时（模拟演练），系统已自动全额退回积分',
      });
      const failedJob: RenderJobItem = {
        id: jobId,
        clientId: project.clientId,
        projectId: project.id,
        projectTitle: project.title,
        mode: project.mode,
        skuId: project.skuId,
        skuName: project.skuLabel,
        status: 'FAILED',
        progress: 64,
        pointsCharged: charge.charged,
        refunded: charge.charged > 0,
        billingMode: charge.billingMode,
        coverUrl: coverByMode[project.mode],
        durationSec: totalSec,
        resolution: '1080×1920 (9:16)',
        reviewStatus: 'PENDING',
        reviewNote: '',
        failReason: '上游视频通道超时，本次扣费已自动退回账户余额',
        srtContent: buildSrtFromShots(project.shots),
        shotsSummary: project.shots.map((s) => `镜${s.index} ${s.shotType}`),
        createdAt: new Date().toISOString(),
      };
      db.renderJobs.unshift(failedJob);
      saveDb();
      res.status(201).json({
        job: failedJob,
        pointsCharged: charge.charged,
        refunded: charge.charged > 0,
        balanceAfter,
      });
      return;
    }

    const newJob: RenderJobItem = {
      id: jobId,
      clientId: project.clientId,
      projectId: project.id,
      projectTitle: project.title,
      mode: project.mode,
      skuId: project.skuId,
      skuName: project.skuLabel,
      status: 'SUCCEEDED',
      progress: 100,
      pointsCharged: charge.charged,
      refunded: false,
      billingMode: charge.billingMode,
      coverUrl: coverByMode[project.mode],
      durationSec: totalSec,
      resolution: '1080×1920 (9:16)',
      reviewStatus: 'PENDING',
      reviewNote: '',
      srtContent: buildSrtFromShots(project.shots),
      shotsSummary: project.shots.map((s) => `镜${s.index} · ${s.shotType}（${s.durationSec}s）`),
      createdAt: new Date().toISOString(),
    };

    db.renderJobs.unshift(newJob);
    project.status = 'COMPLETED';
    project.updatedAt = '刚刚';
    saveDb();

    res.status(201).json({
      job: newJob,
      pointsCharged: charge.charged,
      refunded: false,
      balanceAfter: charge.balanceAfter,
    });
  });

  // ---- Review Queue Update ----
  router.patch('/render/jobs/:id/review', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const job = db.renderJobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: '渲染任务不存在' });
      return;
    }
    const access = assertClientAccess(user, job.clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const status = req.body?.reviewStatus;
    if (!['PENDING', 'APPROVED', 'CHANGES_REQUESTED'].includes(status)) {
      res.status(400).json({ error: '无效的审片状态' });
      return;
    }
    job.reviewStatus = status;
    job.reviewNote = String(req.body?.reviewNote ?? '');
    saveDb();
    res.json({ job });
  });

  // ---- Batch Matrix Render (20-variant matrix generator, charges per batch item) ----
  router.post('/batch/generate', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const clientId = String(req.body?.clientId ?? '');
    const count = Math.min(20, Math.max(1, Number(req.body?.count) || 4));
    const skuName = String(req.body?.skuName ?? '批量货盘主推款');

    const access = assertClientAccess(user, clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法批量排产' });
      return;
    }

    const charge = chargePointsAtomic({
      db,
      clientId,
      user,
      action: 'SIMPLE_STORYBOARD',
      note: `批量矩阵排产 ${count} 条分镜草稿（${skuName}）`,
    });
    if (!charge.ok) {
      res.status(charge.status).json({ error: charge.error });
      return;
    }

    res.json({
      generatedCount: count,
      pointsCharged: charge.charged,
      balanceAfter: charge.balanceAfter,
    });
  });

  // ---- Launch Data Feedback Loop: CSV Import & Promote to Winning Genes ----
  router.post('/launch/import-csv', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const clientId = String(req.body?.clientId ?? '');
    const csvText = String(req.body?.csvText ?? '').trim();

    const access = assertClientAccess(user, clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法导入投放报表' });
      return;
    }
    if (!csvText) {
      res.status(400).json({ error: '请上传或粘贴千川投放 CSV 报表数据' });
      return;
    }

    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const dataLines = lines.length > 1 && lines[0].includes('计划') ? lines.slice(1) : lines;
    const added: LaunchRecordItem[] = [];
    for (const line of dataLines.slice(0, 30)) {
      const cols = line.split(/[,\t]/).map((c) => c.trim());
      if (cols.length < 5) continue;
      const adName = cols[0];
      const skuName = cols[1] || '主推 SKU';
      const spend = Number(cols[2]) || 0;
      const impressions = Number(cols[3]) || 10000;
      const ctr = Number(cols[4]) || 2.5;
      const retention3s = Number(cols[5]) || 45;
      const roas = Number(cols[6]) || 2.2;
      const hookUsed = cols[7] || '前3秒痛点对比';
      const verdict = roas >= 3.2 && ctr >= 4.0 ? 'WINNER' : roas < 1.5 ? 'FATIGUED' : 'STEADY';

      const rec: LaunchRecordItem = {
        id: `lr-${Date.now()}-${added.length}`,
        clientId,
        adName,
        skuName,
        mode: (adName.includes('短剧') ? 'drama' : adName.includes('复刻') ? 'remake' : 'simple') as VideoMode,
        spend,
        impressions,
        ctr,
        retention3s,
        roas,
        hookUsed,
        verdict: verdict as 'WINNER' | 'STEADY' | 'FATIGUED',
        promotedToGene: false,
        date: new Date().toISOString().slice(0, 10),
      };
      db.launchRecords.unshift(rec);
      added.push(rec);
    }

    if (added.length === 0) {
      res.status(400).json({ error: '未解析到有效数据行，请按「计划名,SKU,消耗,曝光,点击率,3秒留存,ROI,钩子」格式导入' });
      return;
    }
    saveDb();
    res.status(201).json({ imported: added.length, records: added });
  });

  router.post('/launch/records/:id/promote', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    const record = db.launchRecords.find((r) => r.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: '投放记录不存在' });
      return;
    }
    const access = assertClientAccess(user, record.clientId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (user.role === 'VIEWER') {
      res.status(403).json({ error: '只读成员无法沉淀高跑量基因' });
      return;
    }

    record.promotedToGene = true;
    const gene = {
      id: `gene-${Date.now()}`,
      clientId: record.clientId,
      title: `${record.hookUsed}（实测 ROAS ${record.roas}）`,
      sourceAdName: record.adName,
      ctr: record.ctr,
      roas: record.roas,
      hookPattern: `基于「${record.skuName}」实投跑赢结构：${record.hookUsed}，3秒留存 ${record.retention3s}%`,
      category: record.skuName,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.winningGenes.unshift(gene);
    saveDb();
    res.status(201).json({ gene, record });
  });

  // ---- Team, Billing, Points Top-Up & BYOK (Strictly ADMIN / LEAD RBAC Enforced!) ----
  router.put('/billing/settings', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    if (!isAdminOrLead(user.role)) {
      res.status(403).json({ error: '仅管理员（ADMIN）或客户负责人（LEAD）可修改计费与算力配置' });
      return;
    }

    const clientId = String(req.body?.clientId ?? '');
    const client = db.clients.find((c) => c.id === clientId);
    if (!client) {
      res.status(404).json({ error: '客户空间不存在' });
      return;
    }

    const billingMode: BillingMode =
      req.body?.billingMode === 'BYOK_SOFTWARE' ? 'BYOK_SOFTWARE' : 'PLATFORM_POINTS';
    const freeConfirmLimit = Math.max(0, Math.min(5000, Number(req.body?.freeConfirmLimit) || 0));
    const monthlyBudgetPoints = Math.max(100, Number(req.body?.monthlyBudgetPoints) || client.monthlyBudgetPoints);

    client.billingMode = billingMode;
    client.freeConfirmLimit = freeConfirmLimit;
    client.monthlyBudgetPoints = monthlyBudgetPoints;

    if (req.body?.byokApiKey && String(req.body.byokApiKey).trim().length >= 8) {
      const enc = encryptApiKey(String(req.body.byokApiKey).trim());
      client.byokSecret = {
        provider: req.body?.byokProvider || 'SEEDANCE_VOLC',
        endpoint: String(req.body?.byokEndpoint || 'https://ark.cn-beijing.volces.com/api/v3').trim(),
        modelName: String(req.body?.byokModelName || 'doubao-seedance-1-5-pro').trim(),
        keyMask: enc.mask,
        cipherHex: enc.cipherHex,
        ivHex: enc.ivHex,
        tagHex: enc.tagHex,
        lastVerifiedAt: new Date().toISOString(),
      };
    }

    saveDb();
    res.json({ client: toPublicClient(client) });
  });

  router.post('/billing/topup', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    if (!isAdminOrLead(user.role)) {
      res.status(403).json({ error: '仅管理员或负责人可执行对公充值入账' });
      return;
    }

    const clientId = String(req.body?.clientId ?? '');
    const amount = Math.floor(Number(req.body?.amount) || 0);
    const note = String(req.body?.note ?? '对公打款人工审核入账').trim();
    const client = db.clients.find((c) => c.id === clientId);
    if (!client) {
      res.status(404).json({ error: '客户空间不存在' });
      return;
    }
    if (amount < 10 || amount > 1000000) {
      res.status(400).json({ error: '充值积分额度需在 10 到 1,000,000 之间' });
      return;
    }

    client.pointsBalance += amount;
    const entry = {
      id: `led-${Date.now()}`,
      clientId: client.id,
      userId: user.id,
      userName: user.name,
      type: 'TOPUP' as const,
      action: 'ADMIN_TOPUP' as const,
      actionLabel: '对公签约积分入账',
      amount,
      balanceAfter: client.pointsBalance,
      note,
      createdAt: new Date().toISOString(),
    };
    db.ledger.unshift(entry);
    saveDb();
    res.json({ client: toPublicClient(client), entry });
  });

  router.post('/team/invites', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    if (!isAdminOrLead(user.role)) {
      res.status(403).json({ error: '仅管理员或负责人可签发企业邀请码' });
      return;
    }
    const clientId = String(req.body?.clientId ?? 'c-nike');
    const role: UserRole = ['ADMIN', 'LEAD', 'MAKER', 'BUYER', 'VIEWER'].includes(req.body?.role)
      ? req.body.role
      : 'MAKER';
    const maxUses = Math.max(1, Math.min(100, Number(req.body?.maxUses) || 10));
    const code = `GY-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const invite = {
      code,
      role,
      clientId,
      createdBy: user.name,
      maxUses,
      usedCount: 0,
      expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
      createdAt: new Date().toISOString(),
    };
    db.invites.unshift(invite);
    saveDb();
    res.status(201).json({ invite });
  });

  router.patch('/team/members/:id/role', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = getAuthedUser(req)!;
    if (user.role !== 'ADMIN') {
      res.status(403).json({ error: '仅超级管理员可变更成员角色权限' });
      return;
    }
    const member = db.users.find((u) => u.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: '成员不存在' });
      return;
    }
    const role = req.body?.role as UserRole;
    if (!['ADMIN', 'LEAD', 'MAKER', 'BUYER', 'VIEWER'].includes(role)) {
      res.status(400).json({ error: '无效的角色类型' });
      return;
    }
    member.role = role;
    saveDb();
    res.json({ member: toPublicUser(member) });
  });

  return router;
}
