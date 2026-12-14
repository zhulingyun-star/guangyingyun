import { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Film,
  Layers,
  Loader2,
  Mic,
  Plus,
  Scissors,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Volume2,
  AlertTriangle,
  ListChecks,
} from 'lucide-react';
import { RenderJobItem, WorkbenchBootstrap } from '../../types/workbench';
import { workbenchApi } from '../../api/workbenchClient';

interface AssetsViewProps {
  data: WorkbenchBootstrap;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type AssetTab = 'videos' | 'models' | 'voices' | 'batch' | 'studio' | 'queue';

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AssetsView({ data, onRefresh, onNotify }: AssetsViewProps) {
  const [tab, setTab] = useState<AssetTab>('videos');

  // Custom Model creation state
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [mName, setMName] = useState('');
  const [mGender, setMGender] = useState<'女' | '男'>('女');
  const [mAge, setMAge] = useState('23-27岁');
  const [mFace, setMFace] = useState('清冷骨相 · 淡颜高级脸');
  const [mVibe, setMVibe] = useState('都市松弛感 / 通勤轻奢');
  const [mTop, setMTop] = useState('燕麦色羊绒针织 + 短款风衣');
  const [mBottom, setMBottom] = useState('高腰垂感黑色阔腿裤');
  const [mShoes, setMShoes] = useState("Nike Air Force 1 '07 纯白");
  const [mAcc, setMAcc] = useState('银色细耳圈 + 极简托特包');
  const [creatingModel, setCreatingModel] = useState(false);

  // Batch Matrix state
  const [batchSkuCount, setBatchSkuCount] = useState(2);
  const [batchAngleCount, setBatchAngleCount] = useState(4);
  const [batchHookCount, setBatchHookCount] = useState(2);
  const [batchBusy, setBatchBusy] = useState(false);

  // Studio 0-cost local rough-cut state
  const [studioJobId, setStudioJobId] = useState(data.renderJobs[0]?.id ?? '');
  const [studioSpeed, setStudioSpeed] = useState(1.1);
  const [studioCaptionText, setStudioCaptionText] = useState(
    data.renderJobs[0]?.srtContent ?? '1\n00:00:00,000 --> 00:00:04,000\n上脚显腿细的纯白百搭款\n',
  );

  // Voice tone audition
  const audioCtxRef = useRef<AudioContext | null>(null);
  const isViewer = data.user.role === 'VIEWER';

  const selectedStudioJob = useMemo(
    () => data.renderJobs.find((j) => j.id === studioJobId) ?? data.renderJobs[0],
    [data.renderJobs, studioJobId],
  );

  const handleExportJianyingPack = (job: RenderJobItem) => {
    const srtName = `${job.projectTitle.replace(/\s+/g, '_')}_剪映字幕.srt`;
    downloadTextFile(srtName, job.srtContent);
    const manifestName = `${job.projectTitle.replace(/\s+/g, '_')}_分镜交付清单.json`;
    downloadTextFile(
      manifestName,
      JSON.stringify(
        {
          jobId: job.id,
          projectTitle: job.projectTitle,
          skuName: job.skuName,
          deliverySpec: 'V1 无声高清成片 + SRT 字幕轨（直接拖入剪映精剪配音）',
          resolution: job.resolution,
          durationSec: job.durationSec,
          shots: job.shotsSummary,
        },
        null,
        2,
      ),
    );
    onNotify(`已导出剪映交付包：SRT 字幕与分镜清单（${job.projectTitle}）`);
  };

  const handleCreateModel = async () => {
    if (!mName.trim()) {
      onNotify('请输入自定义模特名称');
      return;
    }
    setCreatingModel(true);
    try {
      const res = await workbenchApi.createCustomModel({
        clientId: data.activeClient.id,
        name: mName.trim(),
        gender: mGender,
        ageRange: mAge,
        faceStyle: mFace,
        vibe: mVibe,
        outfitTop: mTop,
        outfitBottom: mBottom,
        outfitShoes: mShoes,
        outfitAccessory: mAcc,
      });
      await onRefresh();
      setModelModalOpen(false);
      setMName('');
      onNotify(`自定义模特定妆完成（消耗 ${res.pointsCharged} 积分），已同步至四模式选人面板`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '定妆生成失败');
    } finally {
      setCreatingModel(false);
    }
  };

  const handlePreviewVoice = (pitchHz: number, name: string) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = audioCtxRef.current ?? new AudioCtx();
      audioCtxRef.current = ctx;
      [pitchHz, pitchHz * 1.18, pitchHz * 1.06].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + i * 0.16;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.1, start + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.15);
      });
      onNotify(`正在试听音色参考声调：${name}`);
    } catch {
      onNotify(`已选中音色参考：${name}`);
    }
  };

  const handleRunBatch = async () => {
    const total = Math.min(20, batchSkuCount * batchAngleCount * batchHookCount);
    setBatchBusy(true);
    try {
      const res = await workbenchApi.generateBatch({
        clientId: data.activeClient.id,
        count: total,
        skuName: data.spus[0]?.title ?? '主推货盘',
      });
      await onRefresh();
      onNotify(`已批量排产 ${res.generatedCount} 条差异化测试草稿（消耗 ${res.pointsCharged} 积分）`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '批量排产失败');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleReview = async (jobId: string, status: 'APPROVED' | 'CHANGES_REQUESTED') => {
    try {
      await workbenchApi.reviewJob(
        jobId,
        status,
        status === 'APPROVED' ? '画面质感与节奏达标，允许进剪映配音投放' : '请调整前 3 秒字幕字号后重新提交',
      );
      await onRefresh();
      onNotify(status === 'APPROVED' ? '审片已通过' : '已标记退回微调');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '更新审片状态失败');
    }
  };

  const handleSimulateFailRefund = async () => {
    const p = data.projects[0];
    if (!p) return;
    try {
      const res = await workbenchApi.submitRender({ projectId: p.id, simulateFailure: true });
      await onRefresh();
      onNotify(
        res.refunded
          ? `模拟上游渲染超时完成：先扣 ${res.pointsCharged} 积分，系统已自动全额退回（当前余额 ${res.balanceAfter}）`
          : '模拟上游超时完成（自有 API 通道不扣平台积分）',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '演练失败');
    }
  };

  const tabs: { id: AssetTab; label: string; icon: typeof Film; badge?: number }[] = [
    { id: 'videos', label: '成片交付库', icon: Film, badge: data.renderJobs.filter((j) => j.status === 'SUCCEEDED').length },
    { id: 'models', label: '自定义模特库', icon: UserCheck, badge: data.models.length },
    { id: 'voices', label: '音色库', icon: Mic, badge: data.voices.length },
    { id: 'batch', label: '批量排产矩阵', icon: Layers },
    { id: 'studio', label: '0 成本本地粗剪', icon: Scissors },
    { id: 'queue', label: '排产队列与审片', icon: ListChecks, badge: data.renderJobs.length },
  ];

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-7 space-y-6 gy-view-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold text-[#0F0F24] tracking-tight">资产库 · 模特、音色与 DP 产片工坊</h1>
          <p className="text-[13px] text-[#6B6E7B] mt-1">
            管理可自定义长相穿搭的模特库、音色库、剪映 SRT 交付包，以及批量矩阵排产与 0 成本本地粗剪台。
          </p>
        </div>
        {tab === 'models' && !isViewer && (
          <button
            type="button"
            onClick={() => setModelModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[13px] font-medium cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            自定义新模特 & 穿搭（4 积分）
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-black/[0.06] pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] text-[13px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F0F24] text-white'
                  : 'bg-white/80 text-[#4B4E5C] border border-black/[0.06] hover:bg-white hover:text-[#0F0F24]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
              {t.badge !== undefined && (
                <span className={`text-[11px] font-mono ${active ? 'text-white/75' : 'text-[#838591]'}`}>
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Finished Videos Library */}
      {tab === 'videos' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {data.renderJobs
            .filter((j) => j.status === 'SUCCEEDED')
            .map((job) => (
              <div
                key={job.id}
                className="gy-card-interactive bg-white rounded-[16px] border border-black/[0.06] overflow-hidden flex flex-col"
              >
                <div className="relative h-48 bg-[#121324] overflow-hidden">
                  <img src={job.coverUrl} alt={job.projectTitle} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-black/55 text-white backdrop-blur-xs">
                      {job.resolution}
                    </span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-black/55 text-white backdrop-blur-xs">
                      {job.durationSec}s
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <div className="text-[14px] font-semibold truncate">{job.projectTitle}</div>
                    <div className="text-[11.5px] text-white/80 truncate">{job.skuName}</div>
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5 text-[12px] text-[#525563]">
                    <div className="flex items-center justify-between">
                      <span>交付格式</span>
                      <span className="font-medium text-[#0F0F24]">无声高清成片 + SRT 字幕</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>计费记录</span>
                      <span className="font-mono text-[#0F0F24]">
                        {job.billingMode === 'BYOK_SOFTWARE' ? '自有 API (0 积分)' : `-${job.pointsCharged} 积分`}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-[#F2F3F7]">
                    <button
                      type="button"
                      onClick={() => handleExportJianyingPack(job)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-[9px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[12px] font-medium cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      导出剪映 SRT 包
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStudioJobId(job.id);
                        setStudioCaptionText(job.srtContent);
                        setTab('studio');
                      }}
                      className="py-2 px-3 rounded-[9px] border border-[#E2E4EC] hover:bg-[#F6F7FA] text-[#0F0F24] text-[12px] font-medium cursor-pointer"
                    >
                      进粗剪台
                    </button>
                  </div>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Custom Model Library */}
      {tab === 'models' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {data.models.map((model) => (
            <div
              key={model.id}
              className="bg-white rounded-[16px] border border-black/[0.06] overflow-hidden flex flex-col"
            >
              <div className="flex items-start gap-4 p-4">
                <img
                  src={model.avatarUrl}
                  alt={model.name}
                  className="w-24 h-32 rounded-[12px] object-cover border border-black/[0.06] shrink-0"
                />
                <div className="min-w-0 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-[15px] font-semibold text-[#0F0F24] truncate">{model.name}</h3>
                  </div>
                  <div className="text-[12px] text-[#6B6E7B]">
                    {model.gender} · {model.ageRange} · {model.faceStyle}
                  </div>
                  <div className="text-[12px] text-[#3F4250]">气质：{model.vibe}</div>
                  <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#228561] bg-[#EBF9F3] px-2 py-0.5 rounded">
                    <ShieldCheck className="w-3 h-3" />
                    商用肖像已授权（至 {model.authExpiry}）
                  </div>
                </div>
              </div>
              <div className="px-4 pb-4 space-y-2 text-[12px] border-t border-[#F2F3F7] pt-3">
                <div className="font-medium text-[#0F0F24]">当前锁定服饰穿搭方案：</div>
                <div className="grid grid-cols-2 gap-1.5 text-[#525563]">
                  <div className="bg-[#F8F9FB] rounded-md px-2.5 py-1.5 truncate">上装：{model.outfitTop}</div>
                  <div className="bg-[#F8F9FB] rounded-md px-2.5 py-1.5 truncate">下装：{model.outfitBottom}</div>
                  <div className="bg-[#F8F9FB] rounded-md px-2.5 py-1.5 truncate">鞋履：{model.outfitShoes}</div>
                  <div className="bg-[#F8F9FB] rounded-md px-2.5 py-1.5 truncate">配饰：{model.outfitAccessory}</div>
                </div>
                <p className="text-[11.5px] text-[#838591] pt-1 leading-relaxed">
                  视觉锁定：{model.lookbookPromptSummary}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Voice Library */}
      {tab === 'voices' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.voices.map((v) => (
            <div
              key={v.id}
              className="bg-white rounded-[16px] border border-black/[0.06] p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold text-[#0F0F24]">{v.name}</h3>
                  <span className="text-[11.5px] font-medium text-[#525563] bg-[#F5F6FA] px-2.5 py-0.5 rounded">
                    {v.gender}声 · {v.speedLabel}
                  </span>
                </div>
                <div className="text-[12.5px] text-[#525563]">音色风格：{v.tone} · 适用：{v.scene}</div>
                <div className="text-[12.5px] text-[#2A2D3A] bg-[#F8F9FB] rounded-[10px] p-3 border border-[#ECEEF4]">
                  “{v.sampleScript}”
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#F2F3F7]">
                <span className="text-[11.5px] text-[#838591]">{v.phaseNote}</span>
                <button
                  type="button"
                  onClick={() => handlePreviewVoice(v.pitchHz, v.name)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#0F0F24] text-white text-[12px] font-medium hover:bg-[#232346] cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  试听声调
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Batch Matrix Production */}
      {tab === 'batch' && (
        <div className="bg-white rounded-[16px] border border-black/[0.06] p-6 space-y-5">
          <div>
            <h2 className="text-[16px] font-semibold text-[#0F0F24]">批量矩阵排产（最高 20 条千川赛马变体）</h2>
            <p className="text-[13px] text-[#6B6E7B] mt-1">
              按「SKU × 卖点角度 × 前 3 秒热梗钩子」自动交叉组合，一次性生成差异化分镜草稿供批量投放赛马。
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-[12px] bg-[#F8F9FB] border border-[#ECEEF4]">
              <label className="block text-[12px] font-medium text-[#525563] mb-2">覆盖 SKU 数量：{batchSkuCount}</label>
              <input
                type="range"
                min={1}
                max={4}
                value={batchSkuCount}
                onChange={(e) => setBatchSkuCount(Number(e.target.value))}
                className="w-full accent-[#0F0F24]"
              />
            </div>
            <div className="p-4 rounded-[12px] bg-[#F8F9FB] border border-[#ECEEF4]">
              <label className="block text-[12px] font-medium text-[#525563] mb-2">卖点角度数：{batchAngleCount}</label>
              <input
                type="range"
                min={1}
                max={5}
                value={batchAngleCount}
                onChange={(e) => setBatchAngleCount(Number(e.target.value))}
                className="w-full accent-[#0F0F24]"
              />
            </div>
            <div className="p-4 rounded-[12px] bg-[#F8F9FB] border border-[#ECEEF4]">
              <label className="block text-[12px] font-medium text-[#525563] mb-2">钩子变体数：{batchHookCount}</label>
              <input
                type="range"
                min={1}
                max={3}
                value={batchHookCount}
                onChange={(e) => setBatchHookCount(Number(e.target.value))}
                className="w-full accent-[#0F0F24]"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#F1F2F6]">
            <div className="text-[13.5px] text-[#0F0F24]">
              本次预计排产{' '}
              <span className="font-mono font-bold text-[18px] text-[#36B285]">
                {Math.min(20, batchSkuCount * batchAngleCount * batchHookCount)}
              </span>{' '}
              条赛马分镜草稿（批处理算力仅消耗 3 积分）
            </div>
            <button
              type="button"
              disabled={batchBusy || isViewer}
              onClick={handleRunBatch}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[13px] font-medium disabled:opacity-45 cursor-pointer"
            >
              {batchBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              立即生成批量矩阵排产
            </button>
          </div>
        </div>
      )}

      {/* 0-Cost Local Rough-Cut Studio */}
      {tab === 'studio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white rounded-[16px] border border-black/[0.06] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[#0F0F24]">0 成本本地粗剪预览</h3>
              <span className="text-[11.5px] font-medium text-[#228561] bg-[#EBF9F3] px-2.5 py-0.5 rounded">
                本地执行 · 0 积分消耗
              </span>
            </div>
            <select
              value={selectedStudioJob?.id ?? ''}
              onChange={(e) => {
                setStudioJobId(e.target.value);
                const found = data.renderJobs.find((j) => j.id === e.target.value);
                if (found) setStudioCaptionText(found.srtContent);
              }}
              className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px] bg-white"
            >
              {data.renderJobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.projectTitle}（{j.durationSec}s）
                </option>
              ))}
            </select>
            {selectedStudioJob && (
              <div className="relative rounded-[14px] overflow-hidden bg-[#0F0F24] aspect-[9/14] max-h-[380px] mx-auto">
                <img
                  src={selectedStudioJob.coverUrl}
                  alt={selectedStudioJob.projectTitle}
                  className="w-full h-full object-cover opacity-90"
                />
                <div className="absolute inset-x-4 bottom-8 bg-black/65 backdrop-blur-xs text-white text-center px-3 py-2 rounded-[10px] text-[13px] font-medium">
                  {studioCaptionText.split('\n').find((l) => l && !/^\d+$/.test(l) && !l.includes('-->')) ||
                    '点击右侧实时调整 SRT 字幕'}
                </div>
                <div className="absolute top-3 right-3 text-[11px] font-mono bg-black/60 text-white px-2 py-0.5 rounded">
                  倍速 {studioSpeed.toFixed(2)}x
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white rounded-[16px] border border-black/[0.06] p-5 space-y-4">
            <h3 className="text-[15px] font-semibold text-[#0F0F24]">时间轴倍速与 SRT 字幕精调</h3>
            <div>
              <label className="block text-[12px] font-medium text-[#525563] mb-1.5">
                节奏倍速调节（信息流推荐 1.08x - 1.18x）：<span className="font-mono">{studioSpeed.toFixed(2)}x</span>
              </label>
              <input
                type="range"
                min={0.9}
                max={1.35}
                step={0.05}
                value={studioSpeed}
                onChange={(e) => setStudioSpeed(Number(e.target.value))}
                className="w-full accent-[#0F0F24]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#525563] mb-1.5">
                SRT 字幕轨（修改后直接导出进剪映对齐音轨）
              </label>
              <textarea
                rows={10}
                value={studioCaptionText}
                onChange={(e) => setStudioCaptionText(e.target.value)}
                className="w-full px-3.5 py-2.5 text-[12.5px] font-mono border border-[#E2E4EC] rounded-[10px] focus:outline-none focus:border-[#0F0F24]"
              />
            </div>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  downloadTextFile('光影云粗剪字幕_剪映直导.srt', studioCaptionText);
                  onNotify('已导出本地粗剪 SRT 字幕文件（0 积分消耗）');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[13px] font-medium cursor-pointer"
              >
                <Download className="w-4 h-4" />
                导出更新后的剪映 SRT
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Production Queue & Review */}
      {tab === 'queue' && (
        <div className="space-y-4">
          <div className="bg-white rounded-[14px] border border-black/[0.06] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[13px] text-[#4B4E5C]">
              全局排产与审片队列 · 所有上游通道失败任务自动触发原子退分并写入积分流水。
            </div>
            {!isViewer && (
              <button
                type="button"
                onClick={handleSimulateFailRefund}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[9px] border border-[#F59E0B]/40 bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7] text-[12.5px] font-medium cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                演练上游失败并验证自动退积分
              </button>
            )}
          </div>

          <div className="bg-white rounded-[16px] border border-black/[0.06] overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[12px] font-medium text-[#838591] bg-[#FAFBFD] border-b border-[#F1F2F6]">
                  <th className="py-3 px-5">项目 / SKU</th>
                  <th className="py-3 px-4">渲染状态</th>
                  <th className="py-3 px-4">积分扣退</th>
                  <th className="py-3 px-4">审片结论</th>
                  <th className="py-3 px-5 text-right">审片操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F8] text-[13px]">
                {data.renderJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-[#FAFBFD]">
                    <td className="py-3.5 px-5">
                      <div className="font-medium text-[#0F0F24]">{job.projectTitle}</div>
                      <div className="text-[11.5px] text-[#838591]">{job.skuName}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      {job.status === 'SUCCEEDED' ? (
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#228561]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          已完成（{job.durationSec}s）
                        </span>
                      ) : (
                        <div>
                          <span className="text-[12px] font-medium text-[#BE123C]">失败已中止</span>
                          {job.failReason && (
                            <div className="text-[11px] text-[#838591] mt-0.5">{job.failReason}</div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[12.5px]">
                      {job.billingMode === 'BYOK_SOFTWARE' ? (
                        <span className="text-[#525563]">自有 API (0)</span>
                      ) : job.refunded ? (
                        <span className="text-[#228561]">-{job.pointsCharged} → 已退 +{job.pointsCharged}</span>
                      ) : (
                        <span className="text-[#0F0F24]">-{job.pointsCharged} 积分</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`text-[11.5px] font-medium px-2 py-0.5 rounded ${
                          job.reviewStatus === 'APPROVED'
                            ? 'bg-[#EBF9F3] text-[#228561]'
                            : job.reviewStatus === 'CHANGES_REQUESTED'
                              ? 'bg-[#FFF1F2] text-[#BE123C]'
                              : 'bg-[#F4F5F8] text-[#525563]'
                        }`}
                      >
                        {job.reviewStatus === 'APPROVED'
                          ? '审核通过'
                          : job.reviewStatus === 'CHANGES_REQUESTED'
                            ? '退回微调'
                            : '待审片'}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {job.status === 'SUCCEEDED' && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleReview(job.id, 'APPROVED')}
                            className="px-2.5 py-1 rounded-[7px] bg-[#0F0F24] text-white text-[12px] font-medium cursor-pointer"
                          >
                            通过
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReview(job.id, 'CHANGES_REQUESTED')}
                            className="px-2.5 py-1 rounded-[7px] border border-[#E2E4EC] text-[#525563] text-[12px] cursor-pointer"
                          >
                            打回
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Custom Model Builder Modal */}
      {modelModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0F0F24]/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="gy-pop-in w-full max-w-[560px] bg-white rounded-[16px] border border-[#E6E8EE] shadow-[0_20px_50px_rgba(15,15,36,0.16)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#F1F2F6] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#0F0F24]">自定义模特长相与服饰穿搭（消耗 4 积分）</h3>
              <button
                type="button"
                onClick={() => setModelModalOpen(false)}
                className="text-[13px] text-[#838591] hover:text-[#0F0F24] cursor-pointer"
              >
                关闭
              </button>
            </div>
            <div className="p-6 grid grid-cols-2 gap-3.5">
              <div className="col-span-2">
                <label className="block text-[12px] font-medium text-[#525563] mb-1">模特名称</label>
                <input
                  type="text"
                  value={mName}
                  onChange={(e) => setMName(e.target.value)}
                  placeholder="例如：许清歌 · 轻奢通勤女模"
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#525563] mb-1">性别</label>
                <select
                  value={mGender}
                  onChange={(e) => setMGender(e.target.value as '女' | '男')}
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px] bg-white"
                >
                  <option value="女">女模</option>
                  <option value="男">男模</option>
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#525563] mb-1">视觉年龄段</label>
                <input
                  type="text"
                  value={mAge}
                  onChange={(e) => setMAge(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#525563] mb-1">长相五官设定</label>
                <input
                  type="text"
                  value={mFace}
                  onChange={(e) => setMFace(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#525563] mb-1">整体风格气质</label>
                <input
                  type="text"
                  value={mVibe}
                  onChange={(e) => setMVibe(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#525563] mb-1">上装穿搭</label>
                <input
                  type="text"
                  value={mTop}
                  onChange={(e) => setMTop(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#525563] mb-1">下装穿搭</label>
                <input
                  type="text"
                  value={mBottom}
                  onChange={(e) => setMBottom(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#525563] mb-1">鞋履搭配</label>
                <input
                  type="text"
                  value={mShoes}
                  onChange={(e) => setMShoes(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#525563] mb-1">配饰细节</label>
                <input
                  type="text"
                  value={mAcc}
                  onChange={(e) => setMAcc(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-[#FAFAFC] border-t border-[#F1F2F6] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setModelModalOpen(false)}
                className="px-4 py-2 text-[13px] text-[#525563] bg-white border border-[#E2E4EC] rounded-[10px] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={creatingModel}
                onClick={handleCreateModel}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-white bg-[#0F0F24] hover:bg-[#232346] rounded-[10px] disabled:opacity-50 cursor-pointer"
              >
                {creatingModel && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                生成并锁定定妆形象（4 积分）
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
