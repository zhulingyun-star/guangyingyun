import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  AtSign,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Film,
  Flame,
  Image as ImageIcon,
  Layers,
  Loader2,
  MessageSquare,
  Mic,
  Music,
  Package,
  Play,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Wand2,
} from 'lucide-react';
import {
  ProjectItem,
  RemakeMaskRegion,
  StoryboardShot,
  VideoMode,
  WorkbenchBootstrap,
} from '../../types/workbench';
import { workbenchApi } from '../../api/workbenchClient';
import PointsConfirmModal from '../components/PointsConfirmModal';

interface CreateStudioViewProps {
  data: WorkbenchBootstrap;
  project: ProjectItem;
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onProjectUpdated: (p: ProjectItem) => void;
  onGoAssets: () => void;
  onNotify: (msg: string) => void;
}

const MODE_TITLES: Record<VideoMode, { title: string; subtitle: string; renderCost: number }> = {
  simple: {
    title: '简易模式 · 大白话秒出千川广告',
    subtitle: '选定 SKU，用大白话说明想要的画面与卖点，自动匹配平台流量算法并规避违禁词。',
    renderCost: 20,
  },
  pro: {
    title: '专业模式 · TapNow 风格双栏编导 Agent',
    subtitle: '左侧多轮大白话编导对话，右侧实时同步创意方向与可点选精修的结构化分镜脚本。',
    renderCost: 30,
  },
  remake: {
    title: '复刻模式 · 全品类结构迁移 & Blender 白模主体替换',
    subtitle: '选定 SKU 与对标视频 / 抖音链接，一键切换跨品类结构复刻或白模局部商品精准替换。',
    renderCost: 35,
  },
  drama: {
    title: '短剧模式 · 红果风 AI 漫剧电商投流',
    subtitle: '大白话转红果爆款剧本或复刻抖音热剧植入软广，自定义角色场景并逐镜生成分镜定妆图。',
    renderCost: 60,
  },
};

export default function CreateStudioView({
  data,
  project,
  onBack,
  onRefresh,
  onProjectUpdated,
  onGoAssets,
  onNotify,
}: CreateStudioViewProps) {
  const allSkus = useMemo(
    () =>
      data.spus.flatMap((spu) =>
        spu.skus.map((sku) => ({
          spuTitle: spu.title,
          spuPoints: spu.coreSellingPoints,
          ...sku,
        })),
      ),
    [data.spus],
  );

  // Shared SKU & optional attachments
  const [skuId, setSkuId] = useState(project.skuId || allSkus[0]?.id || '');
  const [plainBrief, setPlainBrief] = useState(project.plainBrief || '');
  const [selectedModelId, setSelectedModelId] = useState(
    project.selectedModelId || data.models[0]?.id || '',
  );
  const [selectedVoiceId, setSelectedVoiceId] = useState(
    project.selectedVoiceId || data.voices[0]?.id || '',
  );
  const [selectedMemeId, setSelectedMemeId] = useState(
    project.selectedMemeId || data.hotMemes[0]?.id || '',
  );
  const [selectedMusicId, setSelectedMusicId] = useState(
    project.selectedMusicId || data.hotMusic[0]?.id || '',
  );
  const [showFoldedPrompts, setShowFoldedPrompts] = useState(false);

  // Pro mode state
  const [proInput, setProInput] = useState('');
  const [proRefs, setProRefs] = useState<string[]>([]);
  const [flashedShots, setFlashedShots] = useState<number[]>([]);

  // Remake mode state
  const [remakeSubMode, setRemakeSubMode] = useState<'CROSS_CATEGORY' | 'WHITE_MODEL'>(
    project.remakeSubMode || 'CROSS_CATEGORY',
  );
  const [refVideoId, setRefVideoId] = useState(project.referenceVideoId || data.references[0]?.id || '');
  const [douyinUrl, setDouyinUrl] = useState('');
  const [maskRegion, setMaskRegion] = useState<RemakeMaskRegion>(
    project.remakeMasks?.[0] ?? {
      id: 'mask-default',
      label: '商品主体白模遮罩区',
      xPct: 30,
      yPct: 58,
      wPct: 40,
      hPct: 30,
      replaceTarget: project.skuLabel,
      lightingMatch: '自动匹配原片光影、色温与肢体遮挡轨迹',
    },
  );

  // Drama mode state
  const [dramaSubMode, setDramaSubMode] = useState<'PLAIN_TO_HONGGUO' | 'REPLICATE_DOUYIN_DRAMA'>(
    project.dramaSubMode || 'PLAIN_TO_HONGGUO',
  );
  const [dramaSceneStyle, setDramaSceneStyle] = useState(
    project.dramaSceneStyle || '红果都市轻奢实拍风 · 暖金映画质感',
  );
  const [dramaChars, setDramaChars] = useState(
    project.dramaCharacters && project.dramaCharacters.length > 0
      ? project.dramaCharacters
      : [
          { name: '沈知意（女主）', role: '逆袭职场主角', modelId: data.models[0]?.id, trait: '清冷飒爽、气场反转' },
          { name: '陆泽（对手）', role: '制造冲突配角', modelId: data.models[1]?.id, trait: '势利挑衅、打脸反差' },
        ],
  );

  // Loading & confirm modal
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [forbiddenWarning, setForbiddenWarning] = useState<string | null>(null);

  useEffect(() => {
    setSkuId(project.skuId || allSkus[0]?.id || '');
    setPlainBrief(project.plainBrief || '');
    setRemakeSubMode(project.remakeSubMode || 'CROSS_CATEGORY');
    setDramaSubMode(project.dramaSubMode || 'PLAIN_TO_HONGGUO');
    if (project.remakeMasks?.[0]) setMaskRegion(project.remakeMasks[0]);
  }, [project.id]);

  const currentSku = allSkus.find((s) => s.id === skuId) ?? allSkus[0];
  const currentRef = data.references.find((r) => r.id === refVideoId) ?? data.references[0];
  const isViewer = data.user.role === 'VIEWER';

  const actualRenderCost =
    project.mode === 'remake' && remakeSubMode === 'WHITE_MODEL'
      ? 45
      : MODE_TITLES[project.mode].renderCost;

  const triggerShotFlash = (indices: number[]) => {
    setFlashedShots(indices);
    window.setTimeout(() => setFlashedShots([]), 1200);
  };

  // --- Mode 1: Simple Storyboard ---
  const handleGenerateSimple = async () => {
    if (!plainBrief.trim()) {
      onNotify('请先用大白话写下你想表达的卖点或画面感觉');
      return;
    }
    setBusyAction('simple');
    setForbiddenWarning(null);
    try {
      const res = await workbenchApi.generateSimpleStoryboard({
        projectId: project.id,
        skuId: currentSku?.id ?? '',
        plainBrief,
        selectedModelId,
        selectedVoiceId,
        selectedMemeId,
        selectedMusicId,
      });
      onProjectUpdated(res.project);
      await onRefresh();
      onNotify(`已按千川流量算法生成 ${res.project.shots.length} 镜脚本（消耗 ${res.pointsCharged} 积分）`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '生成失败，积分已退回');
    } finally {
      setBusyAction(null);
    }
  };

  // --- Mode 2: Pro TapNow Chat ---
  const handleSendProChat = async (customText?: string) => {
    const text = (customText ?? proInput).trim();
    if (!text) return;
    setBusyAction('pro');
    setForbiddenWarning(null);
    try {
      const res = await workbenchApi.proDirectorChat({
        projectId: project.id,
        skuId: currentSku?.id ?? '',
        message: text,
        refs: proRefs,
      });
      setProInput('');
      setProRefs([]);
      onProjectUpdated(res.project);
      triggerShotFlash(res.updatedShotIndices);
      await onRefresh();
      onNotify(`编导 Agent 已同步更新右侧方向与分镜（消耗 ${res.pointsCharged} 积分）`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '编导对话失败，积分已退回');
    } finally {
      setBusyAction(null);
    }
  };

  // --- Mode 3: Remake Parse ---
  const handleRemakeParse = async () => {
    setBusyAction('remake');
    setForbiddenWarning(null);
    try {
      const res = await workbenchApi.remakeParse({
        projectId: project.id,
        skuId: currentSku?.id ?? '',
        subMode: remakeSubMode,
        referenceVideoId: refVideoId,
        douyinUrl: douyinUrl.trim() || undefined,
        userNote: plainBrief,
      });
      onProjectUpdated(res.project);
      if (res.project.remakeMasks?.[0]) setMaskRegion(res.project.remakeMasks[0]);
      await onRefresh();
      onNotify(
        `${remakeSubMode === 'WHITE_MODEL' ? '白模局部替换方案' : '跨品类结构迁移分镜'}解析完成（消耗 ${res.pointsCharged} 积分）`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '复刻解析失败');
    } finally {
      setBusyAction(null);
    }
  };

  // --- Mode 4: Drama Script & Per-Shot Keyframe ---
  const handleDramaScript = async () => {
    if (!plainBrief.trim()) {
      onNotify('请用大白话写下想拍的短剧剧情或反转脑洞');
      return;
    }
    setBusyAction('drama-script');
    setForbiddenWarning(null);
    try {
      const res = await workbenchApi.dramaGenerateScript({
        projectId: project.id,
        skuId: currentSku?.id ?? '',
        subMode: dramaSubMode,
        plainIdea: plainBrief,
        sceneStyle: dramaSceneStyle,
        characters: dramaChars,
      });
      onProjectUpdated(res.project);
      await onRefresh();
      onNotify(`红果短剧投流剧本已生成（消耗 ${res.pointsCharged} 积分），可逐镜生成分镜定妆图`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '短剧剧本生成失败');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDramaKeyframe = async (shotId: string) => {
    setBusyAction(`kf-${shotId}`);
    try {
      const res = await workbenchApi.dramaGenerateKeyframe({
        projectId: project.id,
        shotId,
      });
      onProjectUpdated(res.project);
      triggerShotFlash([res.shot.index]);
      await onRefresh();
      onNotify(`第 ${res.shot.index} 镜分镜定妆图已锁定（消耗 ${res.pointsCharged} 积分）`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '分镜图生成失败');
    } finally {
      setBusyAction(null);
    }
  };

  // --- Edit single shot narration inline ---
  const handleShotFieldChange = async (shotId: string, field: 'narration' | 'onScreenText', value: string) => {
    const nextShots = project.shots.map((s) => (s.id === shotId ? { ...s, [field]: value } : s));
    const updated = { ...project, shots: nextShots };
    onProjectUpdated(updated);
    try {
      await workbenchApi.updateProject(project.id, { shots: nextShots });
    } catch {
      /* handled on submit */
    }
  };

  // --- Final Video Render Submission ---
  const handleRequestRender = () => {
    if (project.shots.length === 0) {
      onNotify('请先生成分镜脚本，再提交视频渲染');
      return;
    }
    setForbiddenWarning(null);
    if (
      data.activeClient.billingMode === 'PLATFORM_POINTS' &&
      actualRenderCost <= data.activeClient.freeConfirmLimit
    ) {
      executeRender();
    } else {
      setConfirmOpen(true);
    }
  };

  const executeRender = async () => {
    setBusyAction('render');
    try {
      const res = await workbenchApi.submitRender({ projectId: project.id });
      setConfirmOpen(false);
      await onRefresh();
      onNotify(
        res.job.billingMode === 'BYOK_SOFTWARE'
          ? '成片已渲染完成（自有 API 通道），可前往资产库导出剪映 SRT 包'
          : `成片已渲染完成（消耗 ${res.pointsCharged} 积分，余额 ${res.balanceAfter}），可导出剪映 SRT 包`,
      );
      onGoAssets();
    } catch (err) {
      setConfirmOpen(false);
      const msg = err instanceof Error ? err.message : '渲染提交失败';
      if (msg.includes('违禁词')) setForbiddenWarning(msg);
      onNotify(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const renderShotsList = (shots: StoryboardShot[], allowDramaKeyframe = false, allowProPick = false) => (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-semibold text-[#0F0F24]">
          结构化分镜脚本（共 {shots.length} 镜 · 约{' '}
          {shots.reduce((a, s) => a + (Number(s.durationSec) || 4), 0)} 秒）
        </div>
        <button
          type="button"
          onClick={() => setShowFoldedPrompts((v) => !v)}
          className="text-[11.5px] text-[#6B6E7B] hover:text-[#0F0F24] inline-flex items-center gap-1 cursor-pointer"
        >
          {showFoldedPrompts ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          {showFoldedPrompts ? '收起底层模型参数' : '高级：查看底层模型提示词'}
        </button>
      </div>

      {shots.length === 0 ? (
        <div className="rounded-[14px] border border-dashed border-[#D8DBE6] bg-white/60 py-12 text-center text-[13px] text-[#838591]">
          左侧输入大白话后点击生成，分镜画面、口播与字幕将自动铺在这里，无需自己写提示词。
        </div>
      ) : (
        <div className={allowDramaKeyframe ? 'grid grid-cols-1 md:grid-cols-2 gap-3.5' : 'space-y-3'}>
          {shots.map((shot) => {
            const flashed = flashedShots.includes(shot.index);
            return (
              <div
                key={shot.id}
                className={`rounded-[14px] bg-white border border-black/[0.07] p-4 space-y-2.5 transition-all ${
                  flashed ? 'gy-shot-flash' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-[7px] bg-[#0F0F24] text-white text-[11.5px] font-mono font-semibold flex items-center justify-center">
                      {shot.index}
                    </span>
                    <span className="text-[13px] font-semibold text-[#0F0F24]">{shot.shotType}</span>
                    <span className="text-[11.5px] font-mono text-[#838591]">{shot.durationSec}s · {shot.cameraMove}</span>
                  </div>
                  {allowProPick && (
                    <button
                      type="button"
                      onClick={() => setProInput(`把第 ${shot.index} 镜改得更有冲击力：`)}
                      className="text-[11.5px] text-[#36B285] hover:underline font-medium cursor-pointer"
                    >
                      对话微调此镜
                    </button>
                  )}
                </div>

                {/* Drama Keyframe Visual Block */}
                {allowDramaKeyframe && (
                  <div className="rounded-[11px] bg-[#F7F8FB] border border-[#E8EAF0] overflow-hidden">
                    {shot.keyframeUrl ? (
                      <div className="relative h-44 bg-[#121324]">
                        <img
                          src={shot.keyframeUrl}
                          alt={`第 ${shot.index} 镜定妆图`}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-[#36B285] text-white">
                          <CheckCircle2 className="w-3 h-3" />
                          分镜图已锁定
                        </div>
                        <button
                          type="button"
                          disabled={busyAction !== null || isViewer}
                          onClick={() => handleDramaKeyframe(shot.id)}
                          className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-[7px] bg-black/65 hover:bg-black/80 text-white text-[11.5px] cursor-pointer"
                        >
                          {busyAction === `kf-${shot.id}` ? '重绘中...' : '重绘此镜（4 积分）'}
                        </button>
                      </div>
                    ) : (
                      <div className="h-32 flex flex-col items-center justify-center gap-2 p-3 text-center">
                        <ImageIcon className="w-5 h-5 text-[#9B9DA8]" />
                        <div className="text-[12px] text-[#6B6E7B]">
                          {shot.keyframeComposition || '尚未锁定本镜定妆画面'}
                        </div>
                        <button
                          type="button"
                          disabled={busyAction !== null || isViewer}
                          onClick={() => handleDramaKeyframe(shot.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-[#0F0F24] text-white text-[12px] font-medium hover:bg-[#232346] disabled:opacity-45 cursor-pointer"
                        >
                          {busyAction === `kf-${shot.id}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Wand2 className="w-3.5 h-3.5" />
                          )}
                          生成本镜分镜图（4 积分）
                        </button>
                      </div>
                    )}
                    {shot.keyframeComposition && (
                      <div className="px-3 py-1.5 text-[11px] text-[#6B6E7B] border-t border-[#ECEEF4]">
                        构图锁定：{shot.keyframeComposition}
                      </div>
                    )}
                  </div>
                )}

                <div className="text-[12.5px] text-[#3F4250] leading-relaxed">
                  <span className="font-medium text-[#0F0F24]">画面：</span>
                  {shot.visualDesc}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[11px] text-[#838591] mb-0.5">口播 / 台词（可直接修改）</label>
                    <input
                      type="text"
                      disabled={isViewer}
                      value={shot.narration}
                      onChange={(e) => handleShotFieldChange(shot.id, 'narration', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-[12.5px] bg-[#F9FAFC] border border-[#E6E8EE] rounded-[8px] focus:outline-none focus:border-[#0F0F24]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#838591] mb-0.5">花字字幕</label>
                    <input
                      type="text"
                      disabled={isViewer}
                      value={shot.onScreenText}
                      onChange={(e) => handleShotFieldChange(shot.id, 'onScreenText', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-[12.5px] bg-[#F9FAFC] border border-[#E6E8EE] rounded-[8px] focus:outline-none focus:border-[#0F0F24]"
                    />
                  </div>
                </div>

                {showFoldedPrompts && (
                  <div className="text-[11px] font-mono text-[#6B6E7B] bg-[#F5F6FA] rounded-[8px] px-3 py-2">
                    底层模型参数（自动生成）：{shot.aiPromptFolded}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-5 gy-view-in">
      {/* Studio Top Strip */}
      <div className="bg-white/90 rounded-[16px] border border-black/[0.06] px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-[9px] border border-[#E6E8EE] hover:bg-[#F5F6FA] text-[#525563] hover:text-[#0F0F24] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-[16px] font-bold text-[#0F0F24] truncate">{project.title}</h1>
              <span className="text-[11.5px] font-medium px-2 py-0.5 rounded bg-[#F3F4F8] text-[#3F4250] shrink-0">
                {MODE_TITLES[project.mode].title.split('·')[0].trim()}
              </span>
            </div>
            <p className="text-[12px] text-[#838591] truncate mt-0.5">{MODE_TITLES[project.mode].subtitle}</p>
          </div>
        </div>

        {/* Always-accessible SKU selector + Render CTA */}
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] bg-[#F7F8FB] border border-[#E4E6EE] text-[12.5px]">
            <Package className="w-4 h-4 text-[#36B285] shrink-0" />
            <span className="text-[#838591] shrink-0">当前 SKU</span>
            <select
              value={skuId}
              disabled={isViewer}
              onChange={(e) => setSkuId(e.target.value)}
              className="bg-transparent font-medium text-[#0F0F24] focus:outline-none max-w-[200px] truncate cursor-pointer"
            >
              {allSkus.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (¥{s.price})
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            disabled={isViewer || busyAction !== null || project.shots.length === 0}
            onClick={handleRequestRender}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[13px] font-medium disabled:opacity-45 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {data.activeClient.billingMode === 'BYOK_SOFTWARE'
              ? '提交成片渲染（自有 API）'
              : `提交成片渲染（${actualRenderCost} 积分）`}
          </button>
        </div>
      </div>

      {/* Ad-Law Forbidden Word Hard Block Banner */}
      {forbiddenWarning && (
        <div className="rounded-[12px] bg-[#FFF1F2] border border-[#FECDD3] px-4 py-3 flex items-start gap-2.5 text-[13px] text-[#BE123C]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">出片前已拦截广告法违禁词（本次未扣积分）</div>
            <div className="mt-0.5">{forbiddenWarning}</div>
          </div>
        </div>
      )}

      {/* ==================== MODE 1: SIMPLE ==================== */}
      {project.mode === 'simple' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-[16px] border border-black/[0.06] p-5 space-y-4">
              {currentSku && (
                <div className="flex items-center gap-3 p-3 rounded-[12px] bg-[#F8F9FB] border border-[#ECEEF4]">
                  <img
                    src={currentSku.imageUrl}
                    alt={currentSku.name}
                    className="w-12 h-12 rounded-[9px] object-cover border border-black/[0.06]"
                  />
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-[#0F0F24] truncate">{currentSku.name}</div>
                    <div className="text-[11.5px] text-[#6B6E7B] truncate">{currentSku.sellingPoint}</div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[13px] font-semibold text-[#0F0F24] mb-1.5">
                  用大白话说你想怎么拍（无需写专业提示词）
                </label>
                <textarea
                  rows={4}
                  disabled={isViewer}
                  value={plainBrief}
                  onChange={(e) => setPlainBrief(e.target.value)}
                  placeholder="例如：拍一双纯白板鞋配阔腿裤显腿细、早八通勤百搭、耐折不留死折痕，前 3 秒抓眼球，最后引导点小黄车"
                  className="w-full px-3.5 py-2.5 text-[13px] border border-[#E2E4EC] rounded-[12px] focus:outline-none focus:border-[#0F0F24] leading-relaxed"
                />
              </div>

              {/* Optional attachments: Model / Voice / Hot Meme / Hot Music */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center gap-1 text-[11.5px] font-medium text-[#6B6E7B] mb-1">
                    <UserCheck className="w-3.5 h-3.5" /> 出镜模特
                  </label>
                  <select
                    value={selectedModelId}
                    onChange={(e) => setSelectedModelId(e.target.value)}
                    className="w-full px-2.5 py-2 text-[12px] border border-[#E2E4EC] rounded-[9px] bg-white"
                  >
                    {data.models.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="flex items-center gap-1 text-[11.5px] font-medium text-[#6B6E7B] mb-1">
                    <Mic className="w-3.5 h-3.5" /> 绑定音色
                  </label>
                  <select
                    value={selectedVoiceId}
                    onChange={(e) => setSelectedVoiceId(e.target.value)}
                    className="w-full px-2.5 py-2 text-[12px] border border-[#E2E4EC] rounded-[9px] bg-white"
                  >
                    {data.voices.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="flex items-center gap-1 text-[11.5px] font-medium text-[#6B6E7B] mb-1">
                    <Flame className="w-3.5 h-3.5" /> 融入热门梗
                  </label>
                  <select
                    value={selectedMemeId}
                    onChange={(e) => setSelectedMemeId(e.target.value)}
                    className="w-full px-2.5 py-2 text-[12px] border border-[#E2E4EC] rounded-[9px] bg-white"
                  >
                    {data.hotMemes.map((m) => (
                      <option key={m.id} value={m.id}>{m.title}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="flex items-center gap-1 text-[11.5px] font-medium text-[#6B6E7B] mb-1">
                    <Music className="w-3.5 h-3.5" /> 卡点 BGM
                  </label>
                  <select
                    value={selectedMusicId}
                    onChange={(e) => setSelectedMusicId(e.target.value)}
                    className="w-full px-2.5 py-2 text-[12px] border border-[#E2E4EC] rounded-[9px] bg-white"
                  >
                    {data.hotMusic.map((b) => (
                      <option key={b.id} value={b.id}>{b.title} ({b.bpm}BPM)</option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={isViewer || busyAction !== null}
                onClick={handleGenerateSimple}
                className="w-full py-2.5 rounded-[11px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[13.5px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
              >
                {busyAction === 'simple' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                一键生成符合千川算法的分镜脚本（3 积分）
              </button>
            </div>
          </div>

          <div className="lg:col-span-7">{renderShotsList(project.shots)}</div>
        </div>
      )}

      {/* ==================== MODE 2: PRO (TAPNOW STYLE) ==================== */}
      {project.mode === 'pro' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Multi-turn Director Dialogue */}
          <div className="lg:col-span-5 bg-white rounded-[16px] border border-black/[0.06] flex flex-col h-[680px] overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[#F1F2F6] flex items-center justify-between">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#0F0F24]">
                <MessageSquare className="w-4 h-4 text-[#36B285]" />
                编导对话 Agent（TapNow 协作流）
              </div>
              <span className="text-[11.5px] font-mono text-[#838591]">2 积分 / 轮</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {(project.chatMessages ?? []).length === 0 && (
                <div className="rounded-[12px] bg-[#F8F9FB] border border-[#ECEEF4] p-4 text-[12.5px] text-[#525563] space-y-2">
                  <div className="font-semibold text-[#0F0F24]">直接用大白话和编导讨论创意方向：</div>
                  <p>例如：“给我 3 个主打双12 高客单转化的创意方向，先按最容易起量的那个铺开 4 镜脚本”</p>
                </div>
              )}

              {(project.chatMessages ?? []).map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-[13px] px-3.5 py-2.5 text-[13px] leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#0F0F24] text-white'
                        : 'bg-[#F5F6FA] text-[#1D2030] border border-[#ECEEF4]'
                    }`}
                  >
                    {msg.refs && msg.refs.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-1.5">
                        {msg.refs.map((r) => (
                          <span key={r} className="text-[10.5px] px-1.5 py-0.5 rounded bg-white/15">
                            {r}
                          </span>
                        ))}
                      </div>
                    )}
                    {msg.content}
                  </div>
                  <span className="text-[10.5px] text-[#9B9DA8] mt-1 px-1">{msg.createdAt}</span>
                </div>
              ))}
            </div>

            {/* Quick @ ref chips + composer */}
            <div className="p-3.5 border-t border-[#F1F2F6] bg-[#FAFBFD] space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#838591] inline-flex items-center gap-0.5">
                  <AtSign className="w-3 h-3" /> 快速引用：
                </span>
                {data.hotMemes.slice(0, 2).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setProRefs((prev) =>
                        prev.includes(`@${m.title}`) ? prev : [...prev, `@${m.title}`],
                      )
                    }
                    className="text-[11px] px-2 py-0.5 rounded bg-white border border-[#E4E6EE] hover:border-[#0F0F24]/30 text-[#3F4250] cursor-pointer"
                  >
                    + {m.title.slice(0, 10)}
                  </button>
                ))}
                {data.winningGenes.slice(0, 1).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      setProRefs((prev) =>
                        prev.includes(`@跑赢基因:${g.title}`) ? prev : [...prev, `@跑赢基因:${g.title}`],
                      )
                    }
                    className="text-[11px] px-2 py-0.5 rounded bg-[#EBF9F3] text-[#1D7A58] cursor-pointer"
                  >
                    + 高跑量基因
                  </button>
                ))}
              </div>

              {proRefs.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {proRefs.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setProRefs((prev) => prev.filter((x) => x !== r))}
                      className="text-[11px] px-2 py-0.5 rounded bg-[#0F0F24] text-white cursor-pointer"
                    >
                      {r} ×
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  disabled={isViewer || busyAction !== null}
                  value={proInput}
                  onChange={(e) => setProInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendProChat();
                    }
                  }}
                  placeholder="告诉编导想调整的节奏、卖点或具体哪一镜..."
                  className="flex-1 resize-none px-3 py-2 text-[13px] bg-white border border-[#E2E4EC] rounded-[10px] focus:outline-none focus:border-[#0F0F24]"
                />
                <button
                  type="button"
                  disabled={isViewer || busyAction !== null || !proInput.trim()}
                  onClick={() => handleSendProChat()}
                  className="w-10 h-10 rounded-[10px] bg-[#0F0F24] hover:bg-[#232346] disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {busyAction === 'pro' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowUp className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right: Live Creative Directions + Interactive Shot Canvas */}
          <div className="lg:col-span-7 space-y-4">
            {(project.creativeDirections ?? []).length > 0 && (
              <div className="bg-white rounded-[16px] border border-black/[0.06] p-4 space-y-3">
                <div className="text-[13px] font-semibold text-[#0F0F24]">创意方向备选（点击直接让编导展开）</div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {(project.creativeDirections ?? []).map((dir) => (
                    <button
                      key={dir.id}
                      type="button"
                      disabled={isViewer || busyAction !== null}
                      onClick={() =>
                        handleSendProChat(`采纳「${dir.title}」，按钩子“${dir.hookLine}”重排全部 4 镜分镜`)
                      }
                      className={`text-left p-3.5 rounded-[12px] border transition-all cursor-pointer ${
                        dir.selected
                          ? 'border-[#0F0F24] bg-[#FAFBFD]'
                          : 'border-[#E6E8EE] hover:border-[#0F0F24]/35'
                      }`}
                    >
                      <div className="text-[13px] font-semibold text-[#0F0F24]">{dir.title}</div>
                      <div className="text-[11.5px] text-[#36B285] font-medium mt-1">{dir.estimatedCtr}</div>
                      <p className="text-[12px] text-[#6B6E7B] mt-1.5 line-clamp-2">{dir.hookLine}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {renderShotsList(project.shots, false, true)}
          </div>
        </div>
      )}

      {/* ==================== MODE 3: REMAKE & BLENDER WHITE-MODEL ==================== */}
      {project.mode === 'remake' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-[16px] border border-black/[0.06] p-5 space-y-4">
              {/* Sub-mode Toggle */}
              <div className="grid grid-cols-2 p-1 rounded-[11px] bg-[#F4F5F8] text-[12.5px] font-medium">
                <button
                  type="button"
                  onClick={() => setRemakeSubMode('CROSS_CATEGORY')}
                  className={`py-2 rounded-[8px] transition-all cursor-pointer ${
                    remakeSubMode === 'CROSS_CATEGORY'
                      ? 'bg-white text-[#0F0F24] shadow-xs'
                      : 'text-[#6B6E7B]'
                  }`}
                >
                  全品类结构迁移复刻
                </button>
                <button
                  type="button"
                  onClick={() => setRemakeSubMode('WHITE_MODEL')}
                  className={`py-2 rounded-[8px] transition-all cursor-pointer ${
                    remakeSubMode === 'WHITE_MODEL'
                      ? 'bg-white text-[#0F0F24] shadow-xs'
                      : 'text-[#6B6E7B]'
                  }`}
                >
                  白模局部主体替换
                </button>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#525563] mb-1">
                  选择对标参考视频
                </label>
                <select
                  value={refVideoId}
                  onChange={(e) => setRefVideoId(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px] bg-white"
                >
                  {data.references.map((r) => (
                    <option key={r.id} value={r.id}>
                      [{r.category}] {r.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#525563] mb-1">
                  或粘贴抖音视频分享链接（安全校验官方域名）
                </label>
                <input
                  type="url"
                  value={douyinUrl}
                  onChange={(e) => setDouyinUrl(e.target.value)}
                  placeholder="https://www.douyin.com/video/..."
                  className="w-full px-3 py-2 text-[12.5px] font-mono border border-[#E2E4EC] rounded-[10px]"
                />
              </div>

              {/* Interactive White-Model Subject Replacement Viewport */}
              {remakeSubMode === 'WHITE_MODEL' && currentRef && (
                <div className="rounded-[12px] border border-[#DCE0EA] bg-[#F8F9FB] p-3.5 space-y-3">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-[#0F0F24] inline-flex items-center gap-1.5">
                      <Box className="w-4 h-4 text-[#36B285]" />
                      白模局部遮罩锁定（Blender 3D 追踪思路）
                    </span>
                    <span className="text-[11px] text-[#228561]">原片动作与镜头 100% 保留</span>
                  </div>

                  <div className="relative h-52 rounded-[10px] overflow-hidden bg-[#101223]">
                    <img
                      src={currentRef.coverUrl}
                      alt={currentRef.title}
                      className="w-full h-full object-cover opacity-85"
                    />
                    <div
                      className="absolute border-2 border-[#36B285] bg-[#36B285]/20 rounded-[8px] flex flex-col items-center justify-center text-white text-[11px] font-medium shadow-[0_0_0_9999px_rgba(15,15,36,0.28)]"
                      style={{
                        left: `${maskRegion.xPct}%`,
                        top: `${maskRegion.yPct}%`,
                        width: `${maskRegion.wPct}%`,
                        height: `${maskRegion.hPct}%`,
                      }}
                    >
                      <span className="bg-[#0F0F24]/85 px-2 py-0.5 rounded text-[10.5px]">
                        替换为：{currentSku?.name.slice(0, 14)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-[11.5px]">
                    <label className="block">
                      <span className="text-[#6B6E7B]">主体纵向定位：{maskRegion.yPct}%</span>
                      <input
                        type="range"
                        min={10}
                        max={70}
                        value={maskRegion.yPct}
                        onChange={(e) => setMaskRegion((m) => ({ ...m, yPct: Number(e.target.value) }))}
                        className="w-full accent-[#0F0F24]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[#6B6E7B]">主体区域宽度：{maskRegion.wPct}%</span>
                      <input
                        type="range"
                        min={20}
                        max={70}
                        value={maskRegion.wPct}
                        onChange={(e) => setMaskRegion((m) => ({ ...m, wPct: Number(e.target.value) }))}
                        className="w-full accent-[#0F0F24]"
                      />
                    </label>
                  </div>
                  <div className="text-[11.5px] text-[#525563]">
                    光影融合：{maskRegion.lightingMatch}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[12px] font-medium text-[#525563] mb-1">
                  复刻改编补充说明（大白话）
                </label>
                <textarea
                  rows={3}
                  value={plainBrief}
                  onChange={(e) => setPlainBrief(e.target.value)}
                  placeholder="例如：保留原片卡点节奏，把卖点全部换成我方纯白板鞋的显腿细与防折痕"
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                />
              </div>

              <button
                type="button"
                disabled={isViewer || busyAction !== null}
                onClick={handleRemakeParse}
                className="w-full py-2.5 rounded-[11px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[13.5px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
              >
                {busyAction === 'remake' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : remakeSubMode === 'WHITE_MODEL' ? (
                  <Layers className="w-4 h-4" />
                ) : (
                  <Film className="w-4 h-4" />
                )}
                {remakeSubMode === 'WHITE_MODEL'
                  ? '解析原片并生成白模局部替换分镜（5 积分）'
                  : '拆解原片结构并迁移到当前 SKU（5 积分）'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-7">{renderShotsList(project.shots)}</div>
        </div>
      )}

      {/* ==================== MODE 4: HONGGUO SHORT DRAMA ==================== */}
      {project.mode === 'drama' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-[16px] border border-black/[0.06] p-5 space-y-4">
              <div className="grid grid-cols-2 p-1 rounded-[11px] bg-[#F4F5F8] text-[12.5px] font-medium">
                <button
                  type="button"
                  onClick={() => setDramaSubMode('PLAIN_TO_HONGGUO')}
                  className={`py-2 rounded-[8px] transition-all cursor-pointer ${
                    dramaSubMode === 'PLAIN_TO_HONGGUO'
                      ? 'bg-white text-[#0F0F24] shadow-xs'
                      : 'text-[#6B6E7B]'
                  }`}
                >
                  大白话转红果剧本
                </button>
                <button
                  type="button"
                  onClick={() => setDramaSubMode('REPLICATE_DOUYIN_DRAMA')}
                  className={`py-2 rounded-[8px] transition-all cursor-pointer ${
                    dramaSubMode === 'REPLICATE_DOUYIN_DRAMA'
                      ? 'bg-white text-[#0F0F24] shadow-xs'
                      : 'text-[#6B6E7B]'
                  }`}
                >
                  复刻抖音热门短剧
                </button>
              </div>

              <div>
                <label className="block text-[12.5px] font-semibold text-[#0F0F24] mb-1">
                  大白话剧情脑洞 / 对标短剧梗概（系统自动丝滑植入当前 SKU 软广）
                </label>
                <textarea
                  rows={4}
                  value={plainBrief}
                  onChange={(e) => setPlainBrief(e.target.value)}
                  placeholder="例如：女主打拼三年回同学聚会被前任嫌弃穿得素，下一秒换上风衣和纯白 AF1 惊艳登场，主办方喊她沈总，自然带出板鞋显高高级质感"
                  className="w-full px-3.5 py-2.5 text-[13px] border border-[#E2E4EC] rounded-[11px] leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#525563] mb-1">自定义视觉与场景画风</label>
                <select
                  value={dramaSceneStyle}
                  onChange={(e) => setDramaSceneStyle(e.target.value)}
                  className="w-full px-3 py-2 text-[12.5px] border border-[#E2E4EC] rounded-[10px] bg-white"
                >
                  <option value="红果都市轻奢实拍风 · 暖金映画质感">红果都市轻奢实拍风 · 暖金映画质感</option>
                  <option value="高饱和 AI 漫剧厚涂风 · 强冲突情绪光影">高饱和 AI 漫剧厚涂风 · 强冲突情绪光影</option>
                  <option value="职场爽剧电影宽银幕风 · 冷暖对比打光">职场爽剧电影宽银幕风 · 冷暖对比打光</option>
                </select>
              </div>

              {/* Custom Drama Characters linked to Model Library */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[#525563]">自定义人物设定（支持绑定模特库定妆）</span>
                  <button
                    type="button"
                    onClick={() =>
                      setDramaChars((prev) => [
                        ...prev,
                        { name: `配角 ${prev.length + 1}`, role: '剧情助攻', modelId: undefined, trait: '表情夸张带动反转' },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-[11.5px] text-[#36B285] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> 加角色
                  </button>
                </div>
                {dramaChars.map((ch, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-2 gap-2 p-2.5 rounded-[10px] bg-[#F8F9FB] border border-[#ECEEF4]"
                  >
                    <input
                      type="text"
                      value={ch.name}
                      onChange={(e) =>
                        setDramaChars((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item)),
                        )
                      }
                      className="px-2.5 py-1.5 text-[12px] bg-white border border-[#E2E4EC] rounded-[7px]"
                      placeholder="角色名"
                    />
                    <select
                      value={ch.modelId ?? ''}
                      onChange={(e) =>
                        setDramaChars((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, modelId: e.target.value || undefined } : item,
                          ),
                        )
                      }
                      className="px-2 py-1.5 text-[12px] bg-white border border-[#E2E4EC] rounded-[7px]"
                    >
                      <option value="">AI 自由生成形象</option>
                      {data.models.map((m) => (
                        <option key={m.id} value={m.id}>
                          绑定：{m.name.split('·')[0]}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={ch.trait}
                      onChange={(e) =>
                        setDramaChars((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, trait: e.target.value } : item)),
                        )
                      }
                      className="col-span-2 px-2.5 py-1.5 text-[12px] bg-white border border-[#E2E4EC] rounded-[7px]"
                      placeholder="性格、穿搭与反差设定"
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={isViewer || busyAction !== null}
                onClick={handleDramaScript}
                className="w-full py-2.5 rounded-[11px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[13.5px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
              >
                {busyAction === 'drama-script' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Clapperboard className="w-4 h-4" />
                )}
                生成红果短剧软广剧本（5 积分）
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {project.dramaPlacementNote && (
              <div className="rounded-[12px] bg-[#F7FBF9] border border-[#D4EFE3] px-4 py-3 text-[12.5px] text-[#1D7A58] flex items-center gap-2">
                <Send className="w-4 h-4 shrink-0" />
                <span>
                  <strong>软广自然植入策略：</strong>
                  {project.dramaPlacementNote}
                </span>
              </div>
            )}
            {renderShotsList(project.shots, true, false)}
          </div>
        </div>
      )}

      {/* Brand-styled Render Points Confirmation Modal */}
      <PointsConfirmModal
        open={confirmOpen}
        title={`确认提交「${project.title}」成片渲染`}
        description={`将基于当前 ${project.shots.length} 镜分镜脚本与选中 SKU（${currentSku?.name ?? project.skuLabel}）生成 1080×1920 高清无声视频与同步 SRT 字幕包，可直接导入剪映精剪投放。`}
        cost={actualRenderCost}
        client={data.activeClient}
        busy={busyAction === 'render'}
        confirmLabel="确认并提交出片"
        onConfirm={executeRender}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
