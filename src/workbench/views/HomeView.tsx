import { useMemo, useState } from 'react';
import {
  ArrowUp,
  AtSign,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Film,
  Flame,
  Folder,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Sparkles,
  Tag,
  TrendingUp,
  Scissors,
  BarChart3,
  Calendar,
  Package,
  SlidersHorizontal,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { ProjectItem, VideoMode, WorkbenchBootstrap } from '../../types/workbench';
import { workbenchApi } from '../../api/workbenchClient';

interface HomeViewProps {
  data: WorkbenchBootstrap;
  onRefresh: () => Promise<void>;
  onOpenProject: (project: ProjectItem) => void;
  onCreateModeProject: (mode: VideoMode, initialBrief?: string, skuId?: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

const MODE_LABELS: Record<VideoMode, string> = {
  simple: '简易',
  pro: '专业',
  remake: '复刻',
  drama: '短剧',
};

const QUICK_PROMPTS = [
  { icon: Flame, label: '抖音热点', text: '结合近 7 天鞋服类目抖音爆梗，给我推荐 3 个前 3 秒高完播开场钩子' },
  { icon: Tag, label: '竞品卖点', text: '拆解同价位竞品核心卖点差异，帮我找一个能打穿千川信息流的切入角度' },
  { icon: Scissors, label: '爆款拆解', text: '拆解一鞋三穿变装爆款的分镜卡点节奏，怎么迁移到我方主推 SKU' },
  { icon: BarChart3, label: '投流诊断', text: '基于近期投放台回流的高跑量基因，诊断为什么静态棚拍计划起量慢' },
  { icon: Calendar, label: '双12 企划', text: '规划一组覆盖简易口播 + 红果短剧软广的双12 测款排期' },
];

const MODE_CARDS: {
  mode: VideoMode;
  title: string;
  flow: string;
  icon: typeof Sparkles;
}[] = [
  { mode: 'simple', title: '简易', flow: '选品 › 卖点 › 分镜 › 出片', icon: Sparkles },
  { mode: 'pro', title: '专业', flow: '选品 › 方向 › 分镜 › 出片', icon: MessageSquare },
  { mode: 'remake', title: '复刻', flow: '选品 › 参考片 › 改编 › 出片', icon: Film },
  { mode: 'drama', title: '短剧', flow: '选品 › 设定 › 剧本 › 出片', icon: Clapperboard },
];

export default function HomeView({
  data,
  onRefresh,
  onOpenProject,
  onCreateModeProject,
  onNotify,
}: HomeViewProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [foldersOpen, setFoldersOpen] = useState(true);
  const [recentOpen, setRecentOpen] = useState(true);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [sidebarSearch, setSidebarSearch] = useState('');

  // Composer state
  const [prompt, setPrompt] = useState('');
  const [agentMode, setAgentMode] = useState('数据 Agent');
  const [selectedSkuId, setSelectedSkuId] = useState<string>(() => data.spus[0]?.skus[0]?.id ?? '');
  const [selectedSkill, setSelectedSkill] = useState('千川起量诊断');
  const [refDropdownOpen, setRefDropdownOpen] = useState(false);
  const [attachedRefs, setAttachedRefs] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [aiResult, setAiResult] = useState<{
    reply: string;
    suggestedMode: VideoMode;
    recommendedHook: string;
    actionChips: string[];
    pointsCharged: number;
  } | null>(null);

  const allSkus = useMemo(
    () =>
      data.spus.flatMap((spu) =>
        spu.skus.map((sku) => ({
          spuTitle: spu.title,
          ...sku,
        })),
      ),
    [data.spus],
  );

  const selectedSku = allSkus.find((s) => s.id === selectedSkuId) ?? allSkus[0];

  const filteredProjects = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    return data.projects.filter((p) => {
      if (activeFolderId && p.folderId !== activeFolderId) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.skuLabel.toLowerCase().includes(q) ||
        p.spuTitle.toLowerCase().includes(q)
      );
    });
  }, [data.projects, activeFolderId, sidebarSearch]);

  const pinnedProjects = filteredProjects.filter((p) => p.pinned);
  const recentProjects = filteredProjects.filter((p) => !p.pinned);

  const handleTogglePin = async (p: ProjectItem, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await workbenchApi.updateProject(p.id, { pinned: !p.pinned });
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '置顶更新失败');
    }
  };

  const handleSend = async (customText?: string) => {
    const text = (customText ?? prompt).trim();
    if (!text || asking) return;
    setAsking(true);
    try {
      const fullPrompt = attachedRefs.length ? `[引用：${attachedRefs.join('、')}] ${text}` : text;
      const res = await workbenchApi.askAssistant({
        clientId: data.activeClient.id,
        prompt: fullPrompt,
        agentMode: `${agentMode} · ${selectedSkill}`,
        skuId: selectedSku?.id,
      });
      setAiResult({
        reply: res.reply,
        suggestedMode: res.suggestedMode,
        recommendedHook: res.recommendedHook,
        actionChips: res.actionChips,
        pointsCharged: res.pointsCharged,
      });
      onNotify(
        res.billingMode === 'BYOK_SOFTWARE'
          ? '已完成电商策略分析（自有 API 通道）'
          : `已完成电商策略分析（消耗 ${res.pointsCharged} 积分，余额 ${res.balanceAfter}）`,
      );
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '数据助手调用失败，积分已退回');
    } finally {
      setAsking(false);
    }
  };

  const toggleRefTag = (tag: string) => {
    setAttachedRefs((prev) => (prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]));
    setRefDropdownOpen(false);
  };

  return (
    <div className="flex min-h-[calc(100vh-56px)] gy-view-in">
      {/* Left 224px Sidebar — strictly matching user screenshot */}
      <aside
        className={`${
          sidebarOpen ? 'w-[228px]' : 'w-[52px]'
        } shrink-0 border-r border-black/[0.05] bg-white/45 backdrop-blur-sm transition-all duration-200 flex flex-col justify-between`}
      >
        <div className="p-3 space-y-4 overflow-y-auto">
          {/* Collapse / Pin header */}
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label={sidebarOpen ? '收起侧栏' : '展开侧栏'}
              className="p-1 text-[#838591] hover:text-[#0F0F24] rounded-md hover:bg-black/[0.04] transition-colors cursor-pointer"
            >
              {sidebarOpen ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
            {sidebarOpen && (
              <span className="text-[#A8AAB5]">
                <Pin className="w-3.5 h-3.5" />
              </span>
            )}
          </div>

          {sidebarOpen && (
            <>
              {/* + 新建项目 */}
              <button
                type="button"
                onClick={() => onCreateModeProject('simple', '', selectedSku?.id)}
                className="w-full flex items-center gap-2 px-2.5 py-2 text-[13px] font-medium text-[#0F0F24] rounded-[10px] hover:bg-white/80 hover:shadow-[0_1px_4px_rgba(15,15,36,0.05)] transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#525563]" />
                <span>新建项目</span>
              </button>

              <div className="border-t border-black/[0.05]" />

              {/* 项目文件夹 */}
              <div className="space-y-1">
                <div className="flex items-center justify-between px-1.5 py-1 text-[11px] font-medium text-[#838591]">
                  <button
                    type="button"
                    onClick={() => setFoldersOpen((v) => !v)}
                    className="flex items-center gap-1 hover:text-[#0F0F24] cursor-pointer"
                  >
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${foldersOpen ? '' : '-rotate-90'}`}
                    />
                    <span>项目文件夹</span>
                  </button>
                  {activeFolderId && (
                    <button
                      type="button"
                      onClick={() => setActiveFolderId(null)}
                      className="text-[11px] text-[#36B285] hover:underline cursor-pointer"
                    >
                      全部
                    </button>
                  )}
                </div>
                {foldersOpen && (
                  <div className="space-y-0.5">
                    {data.folders.map((folder) => {
                      const count = data.projects.filter((p) => p.folderId === folder.id).length;
                      const active = activeFolderId === folder.id;
                      return (
                        <button
                          key={folder.id}
                          type="button"
                          onClick={() => setActiveFolderId(active ? null : folder.id)}
                          className={`w-full flex items-center justify-between px-2 py-1.5 rounded-[8px] text-[13px] transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0F0F24]/[0.06] text-[#0F0F24] font-medium'
                              : 'text-[#3F4250] hover:bg-black/[0.03]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Folder className="w-3.5 h-3.5 text-[#838591] shrink-0" />
                            <span className="truncate">{folder.name}</span>
                          </span>
                          <span className="text-[11px] font-mono text-[#9B9DA8] tabular-nums">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Pinned Projects */}
              {pinnedProjects.length > 0 && (
                <div className="space-y-1.5">
                  {pinnedProjects.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => onOpenProject(p)}
                      className="group relative px-2.5 py-2.5 rounded-[10px] bg-black/[0.045] hover:bg-black/[0.07] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#36B285] shrink-0" />
                          <span className="text-[12.5px] font-medium text-[#0F0F24] truncate">
                            {p.title}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleTogglePin(p, e)}
                          title="取消置顶"
                          className="text-[#838591] hover:text-[#0F0F24] shrink-0 cursor-pointer"
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="text-[11px] text-[#838591] mt-1 pl-3">
                        {p.updatedAt} · {MODE_LABELS[p.mode]}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 最近项目 */}
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setRecentOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-1.5 py-1 text-[11px] font-medium text-[#838591] hover:text-[#0F0F24] cursor-pointer"
                >
                  <span className="flex items-center gap-1">
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${recentOpen ? '' : '-rotate-90'}`}
                    />
                    <span>最近项目</span>
                  </span>
                  <span className="font-mono tabular-nums">{recentProjects.length}</span>
                </button>
                {recentOpen && (
                  <div className="space-y-1">
                    {recentProjects.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => onOpenProject(p)}
                        className="group px-2.5 py-2 rounded-[9px] hover:bg-white/80 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#36B285] shrink-0" />
                            <span className="text-[12.5px] font-medium text-[#1E2030] truncate">
                              {p.title}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => handleTogglePin(p, e)}
                            title="置顶项目"
                            className="opacity-0 group-hover:opacity-100 text-[#9B9DA8] hover:text-[#0F0F24] transition-opacity cursor-pointer"
                          >
                            <Pin className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="text-[11px] text-[#838591] mt-0.5 pl-3">
                          {p.updatedAt} · {MODE_LABELS[p.mode]}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Bottom Search Input */}
        {sidebarOpen && (
          <div className="p-3 border-t border-black/[0.04]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#9B9DA8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="搜索项目或商品"
                className="w-full pl-8 pr-3 py-1.5 text-[12px] bg-white/85 border border-[#E6E7EE] rounded-full text-[#0F0F24] placeholder:text-[#A4A6B2] focus:outline-none focus:border-[#0F0F24]/30"
              />
            </div>
          </div>
        )}
      </aside>

      {/* Main Centered Assistant Stage */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-10 overflow-y-auto">
        <div className="w-full max-w-[740px] space-y-6">
          <h1 className="text-center text-[28px] font-bold tracking-tight text-[#0F0F24]">
            光影云电商数据助手
          </h1>

          {/* Composer Card */}
          <div className="bg-white rounded-[18px] border border-black/[0.06] shadow-[0_8px_32px_rgba(15,15,36,0.05)] p-4 space-y-3">
            <div className="flex items-start gap-3.5">
              {/* + 参考素材 Square Drop Tile */}
              <button
                type="button"
                onClick={() => setRefDropdownOpen((v) => !v)}
                className="w-[62px] h-[62px] shrink-0 rounded-[12px] bg-[#F6F7FA] hover:bg-[#EFF1F6] border border-dashed border-[#DCDFE8] flex flex-col items-center justify-center gap-1 text-[#7D808E] hover:text-[#0F0F24] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span className="text-[11px] font-medium">参考素材</span>
              </button>

              <div className="flex-1 min-w-0">
                <textarea
                  rows={2}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="查近 7 天抖音鞋服挂车爆款、拆解竞品卖点，或输入 @ 引用商品与千川投流数据"
                  className="w-full resize-none border-0 bg-transparent text-[14px] text-[#0F0F24] placeholder:text-[#A5A7B3] focus:outline-none leading-relaxed pt-1"
                />

                {/* Attached @ refs */}
                {attachedRefs.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {attachedRefs.map((ref) => (
                      <button
                        key={ref}
                        type="button"
                        onClick={() => toggleRefTag(ref)}
                        className="inline-flex items-center gap-1 text-[11.5px] px-2 py-0.5 rounded-md bg-[#F2F4F8] text-[#0F0F24] hover:bg-[#E7EAF2] cursor-pointer"
                      >
                        <span>{ref}</span>
                        <span className="text-[#838591]">×</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* @ 引用 trigger + dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setRefDropdownOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] text-[#525563] border border-[#E7E8EE] rounded-[8px] hover:border-[#0F0F24]/25 hover:text-[#0F0F24] transition-colors cursor-pointer"
              >
                <AtSign className="w-3.5 h-3.5" />
                <span>引用</span>
              </button>

              {refDropdownOpen && (
                <div className="gy-pop-in absolute left-0 top-9 z-30 w-[340px] bg-white rounded-[12px] border border-[#E6E8EE] shadow-[0_12px_32px_rgba(15,15,36,0.12)] p-2.5 space-y-2.5">
                  <div>
                    <div className="text-[11px] font-medium text-[#838591] px-2 mb-1">商品库 SKU</div>
                    {allSkus.slice(0, 4).map((sku) => (
                      <button
                        key={sku.id}
                        type="button"
                        onClick={() => {
                          setSelectedSkuId(sku.id);
                          toggleRefTag(`@${sku.name}`);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-[8px] text-[12px] text-[#0F0F24] hover:bg-[#F5F6FA] flex items-center justify-between cursor-pointer"
                      >
                        <span className="truncate">{sku.name}</span>
                        <span className="font-mono text-[11px] text-[#838591]">¥{sku.price}</span>
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-[#F0F1F5] pt-2">
                    <div className="text-[11px] font-medium text-[#838591] px-2 mb-1">热门梗 / 高跑量基因</div>
                    {data.hotMemes.slice(0, 2).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleRefTag(`@热梗:${m.title}`)}
                        className="w-full text-left px-2 py-1.5 rounded-[8px] text-[12px] text-[#0F0F24] hover:bg-[#F5F6FA] truncate cursor-pointer"
                      >
                        🔥 {m.title}
                      </button>
                    ))}
                    {data.winningGenes.slice(0, 2).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => toggleRefTag(`@高跑量基因:${g.title}`)}
                        className="w-full text-left px-2 py-1.5 rounded-[8px] text-[12px] text-[#36B285] hover:bg-[#F2FBF7] truncate cursor-pointer"
                      >
                        ↗ {g.title}（ROAS {g.roas}）
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F4F5F8]">
              <div className="flex flex-wrap items-center gap-2">
                {/* 数据 Agent */}
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] border border-[#E7E8EE] bg-white text-[12px] text-[#3F4250] hover:border-[#0F0F24]/25 transition-colors">
                  <TrendingUp className="w-3.5 h-3.5 text-[#525563]" />
                  <select
                    value={agentMode}
                    onChange={(e) => setAgentMode(e.target.value)}
                    className="bg-transparent focus:outline-none cursor-pointer text-[12px] font-medium text-[#1F2130]"
                  >
                    <option value="数据 Agent">数据 Agent</option>
                    <option value="千川营销 Agent">千川营销 Agent</option>
                    <option value="短剧编剧 Agent">短剧编剧 Agent</option>
                  </select>
                </label>

                {/* SPU 商品 */}
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] border border-[#E7E8EE] bg-white text-[12px] text-[#3F4250] hover:border-[#0F0F24]/25 transition-colors max-w-[210px]">
                  <Package className="w-3.5 h-3.5 text-[#525563] shrink-0" />
                  <select
                    value={selectedSku?.id ?? ''}
                    onChange={(e) => setSelectedSkuId(e.target.value)}
                    className="bg-transparent focus:outline-none cursor-pointer text-[12px] font-medium text-[#1F2130] truncate"
                  >
                    {allSkus.map((sku) => (
                      <option key={sku.id} value={sku.id}>
                        {sku.name}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 技能 */}
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] border border-[#E7E8EE] bg-white text-[12px] text-[#3F4250] hover:border-[#0F0F24]/25 transition-colors">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#525563]" />
                  <select
                    value={selectedSkill}
                    onChange={(e) => setSelectedSkill(e.target.value)}
                    className="bg-transparent focus:outline-none cursor-pointer text-[12px] font-medium text-[#1F2130]"
                  >
                    <option value="千川起量诊断">千川起量诊断</option>
                    <option value="全网爆梗套用">全网爆梗套用</option>
                    <option value="竞品卖点拆解">竞品卖点拆解</option>
                    <option value="红果短剧软广策划">红果短剧软广策划</option>
                  </select>
                </label>
              </div>

              {/* Right: 热点引擎 + Send Button */}
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-[12px] text-[#6B6E7B]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#36B285]" />
                  <span>热点引擎 · 2 积分/次</span>
                </span>
                <button
                  type="button"
                  disabled={asking || !prompt.trim()}
                  onClick={() => handleSend()}
                  aria-label="发送"
                  className="w-8 h-8 rounded-[10px] bg-[#0F0F24] hover:bg-[#232346] disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUp className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* 5 Quick Prompt Tags */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {QUICK_PROMPTS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  disabled={asking}
                  onClick={() => {
                    setPrompt(item.text);
                    handleSend(item.text);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/85 hover:bg-white border border-black/[0.07] text-[12.5px] text-[#4A4D5B] hover:text-[#0F0F24] shadow-[0_1px_2px_rgba(15,15,36,0.03)] hover:shadow-[0_4px_12px_rgba(15,15,36,0.06)] transition-all cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 text-[#7A7D8B]" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Live AI Assistant Result Card */}
          {aiResult && (
            <div className="gy-pop-in bg-white rounded-[16px] border border-[#E6E8EF] shadow-[0_8px_28px_rgba(15,15,36,0.06)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#36B285]" />
                  <span className="text-[13px] font-semibold text-[#0F0F24]">
                    电商数据与营销策划建议
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[#838591]">
                  {aiResult.pointsCharged > 0 ? `本次消耗 -${aiResult.pointsCharged} 积分` : '自有 API 通道'}
                </span>
              </div>

              <div className="text-[13.5px] text-[#2A2D3A] leading-relaxed whitespace-pre-line">
                {aiResult.reply}
              </div>

              <div className="rounded-[10px] bg-[#F7FBF9] border border-[#D4EFE3] px-3.5 py-2.5">
                <div className="text-[11px] font-medium text-[#2A8A67]">推荐前 3 秒黄金开场钩子</div>
                <div className="text-[13px] font-medium text-[#0F0F24] mt-0.5">
                  “{aiResult.recommendedHook}”
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap gap-2">
                  {aiResult.actionChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setPrompt(chip)}
                      className="text-[12px] px-2.5 py-1 rounded-[8px] bg-[#F5F6FA] hover:bg-[#ECEEF5] text-[#3F4250] cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onCreateModeProject(
                      aiResult.suggestedMode,
                      `${prompt}\n推荐钩子：${aiResult.recommendedHook}`,
                      selectedSku?.id,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[12.5px] font-medium transition-colors cursor-pointer"
                >
                  <span>带策略进入「{MODE_LABELS[aiResult.suggestedMode]}模式」</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* 4 Mode Cards — matching user screenshot layout */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-2">
            {MODE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.mode}
                  type="button"
                  onClick={() => onCreateModeProject(card.mode, prompt, selectedSku?.id)}
                  className="gy-card-interactive group text-left bg-white rounded-[14px] border border-black/[0.06] p-4 shadow-[0_2px_10px_rgba(15,15,36,0.03)] cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <Icon className="w-4 h-4 text-[#6B6E7B] group-hover:text-[#0F0F24] transition-colors" />
                    <ChevronRight className="w-3.5 h-3.5 text-[#B4B6C2] group-hover:text-[#0F0F24] group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <div className="mt-3 text-[15px] font-semibold text-[#0F0F24]">{card.title}</div>
                  <div className="mt-1 text-[11.5px] text-[#838591] tracking-tight">{card.flow}</div>
                </button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
