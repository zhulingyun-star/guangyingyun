import {
  BillingMode,
  ForbiddenWordItem,
  HotMemeItem,
  InviteCodeRecord,
  LaunchRecordItem,
  ModelProfile,
  ProjectItem,
  RenderJobItem,
  SpuItem,
  UserProfile,
  UserRole,
  VideoMode,
  WinningGeneItem,
  WorkbenchBootstrap,
  ClientWorkspace,
  FeishuSyncConfig,
  LedgerEntry,
  StoryboardShot,
} from '../types/workbench';

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(String(data.error || `请求失败 (${res.status})`), res.status, data);
  }
  return data as T;
}

export const workbenchApi = {
  login(phone: string, password: string) {
    return apiFetch<{ token: string; user: UserProfile }>('/api/workbench/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone, password }),
    });
  },
  register(payload: { name: string; phone: string; password: string; inviteCode: string }) {
    return apiFetch<{ token: string; user: UserProfile }>('/api/workbench/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  logout() {
    return apiFetch<{ ok: boolean }>('/api/workbench/auth/logout', { method: 'POST' });
  },
  bootstrap(clientId?: string) {
    const q = clientId ? `?clientId=${encodeURIComponent(clientId)}` : '';
    return apiFetch<WorkbenchBootstrap>(`/api/workbench/bootstrap${q}`);
  },
  askAssistant(payload: { clientId: string; prompt: string; agentMode: string; skuId?: string }) {
    return apiFetch<{
      reply: string;
      suggestedMode: VideoMode;
      recommendedHook: string;
      actionChips: string[];
      pointsCharged: number;
      balanceAfter: number;
      billingMode: BillingMode;
    }>('/api/workbench/ai/assistant', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  saveFeishuConfig(payload: {
    clientId: string;
    tableUrl: string;
    appToken: string;
    tableId: string;
    autoSync: boolean;
  }) {
    return apiFetch<{ feishuConfig: FeishuSyncConfig }>('/api/workbench/products/feishu-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  aiImportProducts(payload: { clientId: string; rawText: string; source: 'FEISHU' | 'CSV' }) {
    return apiFetch<{ spu: SpuItem; pointsCharged: number; balanceAfter: number }>(
      '/api/workbench/products/ai-import',
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },
  createManualProduct(payload: {
    clientId: string;
    title: string;
    brand: string;
    category: string;
    skuName: string;
    color: string;
    size: string;
    price: number;
    stock: number;
    sellingPoint: string;
  }) {
    return apiFetch<{ spu: SpuItem }>('/api/workbench/products/manual', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  addForbiddenWord(payload: {
    clientId: string;
    word: string;
    severity: 'BLOCK' | 'WARN';
    replacement: string;
    category: string;
  }) {
    return apiFetch<{ item: ForbiddenWordItem }>('/api/workbench/knowledge/forbidden-words', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  deleteForbiddenWord(id: string) {
    return apiFetch<{ ok: boolean }>(`/api/workbench/knowledge/forbidden-words/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
  addHotMeme(payload: { title: string; category: string; hookTemplate: string; exampleLine: string }) {
    return apiFetch<{ item: HotMemeItem }>('/api/workbench/knowledge/memes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  createCustomModel(payload: {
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
  }) {
    return apiFetch<{ model: ModelProfile; pointsCharged: number; balanceAfter: number }>(
      '/api/workbench/assets/models',
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },
  createProject(payload: {
    clientId: string;
    mode: VideoMode;
    skuId?: string;
    title?: string;
    plainBrief?: string;
    folderId?: string;
  }) {
    return apiFetch<{ project: ProjectItem }>('/api/workbench/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateProject(id: string, patch: Partial<ProjectItem>) {
    return apiFetch<{ project: ProjectItem }>(`/api/workbench/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
  generateSimpleStoryboard(payload: {
    projectId: string;
    skuId: string;
    plainBrief: string;
    selectedModelId?: string;
    selectedVoiceId?: string;
    selectedMemeId?: string;
    selectedMusicId?: string;
  }) {
    return apiFetch<{
      project: ProjectItem;
      qianchuanAngle: string;
      pointsCharged: number;
      balanceAfter: number;
    }>('/api/workbench/studio/simple/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  proDirectorChat(payload: { projectId: string; skuId: string; message: string; refs?: string[] }) {
    return apiFetch<{
      project: ProjectItem;
      updatedShotIndices: number[];
      pointsCharged: number;
      balanceAfter: number;
    }>('/api/workbench/studio/pro/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  remakeParse(payload: {
    projectId: string;
    skuId: string;
    subMode: 'CROSS_CATEGORY' | 'WHITE_MODEL';
    referenceVideoId?: string;
    douyinUrl?: string;
    userNote?: string;
  }) {
    return apiFetch<{
      project: ProjectItem;
      strategySummary: string;
      whiteModelSpec: { targetPart: string; lightingMatch: string; motionKeep: string };
      pointsCharged: number;
      balanceAfter: number;
    }>('/api/workbench/studio/remake/parse', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  dramaGenerateScript(payload: {
    projectId: string;
    skuId: string;
    subMode: 'PLAIN_TO_HONGGUO' | 'REPLICATE_DOUYIN_DRAMA';
    plainIdea: string;
    sceneStyle: string;
    characters: { name: string; role: string; modelId?: string; trait: string }[];
  }) {
    return apiFetch<{
      project: ProjectItem;
      pointsCharged: number;
      balanceAfter: number;
    }>('/api/workbench/studio/drama/script', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  dramaGenerateKeyframe(payload: { projectId: string; shotId: string }) {
    return apiFetch<{
      project: ProjectItem;
      shot: StoryboardShot;
      pointsCharged: number;
      balanceAfter: number;
    }>('/api/workbench/studio/drama/keyframe', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  submitRender(payload: { projectId: string; simulateFailure?: boolean }) {
    return apiFetch<{
      job: RenderJobItem;
      pointsCharged: number;
      refunded: boolean;
      balanceAfter: number;
    }>('/api/workbench/render/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  reviewJob(jobId: string, reviewStatus: 'PENDING' | 'APPROVED' | 'CHANGES_REQUESTED', reviewNote: string) {
    return apiFetch<{ job: RenderJobItem }>(
      `/api/workbench/render/jobs/${encodeURIComponent(jobId)}/review`,
      { method: 'PATCH', body: JSON.stringify({ reviewStatus, reviewNote }) },
    );
  },
  generateBatch(payload: { clientId: string; count: number; skuName: string }) {
    return apiFetch<{ generatedCount: number; pointsCharged: number; balanceAfter: number }>(
      '/api/workbench/batch/generate',
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },
  importLaunchCsv(payload: { clientId: string; csvText: string }) {
    return apiFetch<{ imported: number; records: LaunchRecordItem[] }>('/api/workbench/launch/import-csv', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  promoteLaunchRecord(id: string) {
    return apiFetch<{ gene: WinningGeneItem; record: LaunchRecordItem }>(
      `/api/workbench/launch/records/${encodeURIComponent(id)}/promote`,
      { method: 'POST' },
    );
  },
  saveBillingSettings(payload: {
    clientId: string;
    billingMode: BillingMode;
    freeConfirmLimit: number;
    monthlyBudgetPoints: number;
    byokProvider?: string;
    byokEndpoint?: string;
    byokModelName?: string;
    byokApiKey?: string;
  }) {
    return apiFetch<{ client: ClientWorkspace }>('/api/workbench/billing/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  topupPoints(payload: { clientId: string; amount: number; note: string }) {
    return apiFetch<{ client: ClientWorkspace; entry: LedgerEntry }>('/api/workbench/billing/topup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  createInvite(payload: { clientId: string; role: UserRole; maxUses: number }) {
    return apiFetch<{ invite: InviteCodeRecord }>('/api/workbench/team/invites', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateMemberRole(memberId: string, role: UserRole) {
    return apiFetch<{ member: UserProfile }>(
      `/api/workbench/team/members/${encodeURIComponent(memberId)}/role`,
      { method: 'PATCH', body: JSON.stringify({ role }) },
    );
  },
};
