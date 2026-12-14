import { useMemo, useState } from 'react';
import {
  Clapperboard,
  Film,
  Folder,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { ProjectItem, VideoMode, WorkbenchBootstrap } from '../../types/workbench';

interface ProjectsViewProps {
  data: WorkbenchBootstrap;
  onOpenProject: (project: ProjectItem) => void;
  onCreateModeProject: (mode: VideoMode) => Promise<void>;
}

const MODE_META: Record<VideoMode, { label: string; badgeClass: string; icon: typeof Sparkles }> = {
  simple: { label: '简易模式', badgeClass: 'bg-[#F3F4F8] text-[#0F0F24]', icon: Sparkles },
  pro: { label: '专业编导', badgeClass: 'bg-[#EEF2FF] text-[#3730A3]', icon: MessageSquare },
  remake: { label: '爆款复刻', badgeClass: 'bg-[#EBF9F3] text-[#1D7A58]', icon: Film },
  drama: { label: '红果短剧', badgeClass: 'bg-[#FFF7ED] text-[#C2410C]', icon: Clapperboard },
};

export default function ProjectsView({
  data,
  onOpenProject,
  onCreateModeProject,
}: ProjectsViewProps) {
  const [modeFilter, setModeFilter] = useState<VideoMode | 'all'>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const isViewer = data.user.role === 'VIEWER';

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.projects.filter((p) => {
      if (modeFilter !== 'all' && p.mode !== modeFilter) return false;
      if (folderFilter !== 'all' && p.folderId !== folderFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.skuLabel.toLowerCase().includes(q) ||
        p.plainBrief.toLowerCase().includes(q)
      );
    });
  }, [data.projects, modeFilter, folderFilter, search]);

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-7 space-y-6 gy-view-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold text-[#0F0F24] tracking-tight">项目工作区</h1>
          <p className="text-[13px] text-[#6B6E7B] mt-1">
            管理当前客户空间下的所有短视频项目，按简易、专业、复刻、红果短剧快速切入创作台。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['simple', 'pro', 'remake', 'drama'] as VideoMode[]).map((m) => (
            <button
              key={m}
              type="button"
              disabled={isViewer}
              onClick={() => onCreateModeProject(m)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-[12.5px] font-medium transition-colors cursor-pointer disabled:opacity-45 ${
                m === 'simple'
                  ? 'bg-[#0F0F24] text-white hover:bg-[#232346]'
                  : 'bg-white border border-[#E2E4EC] text-[#0F0F24] hover:border-[#0F0F24]/30'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              新建{MODE_META[m].label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white/90 rounded-[14px] border border-black/[0.06] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'simple', 'pro', 'remake', 'drama'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModeFilter(m)}
              className={`px-3 py-1.5 rounded-[8px] text-[12.5px] font-medium cursor-pointer transition-colors ${
                modeFilter === m
                  ? 'bg-[#0F0F24] text-white'
                  : 'text-[#525563] hover:bg-[#F4F5F8]'
              }`}
            >
              {m === 'all' ? '全部模式' : MODE_META[m].label}
            </button>
          ))}
          <div className="h-4 w-px bg-[#E7E8EE] mx-1" />
          <select
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            className="px-2.5 py-1.5 text-[12.5px] border border-[#E2E4EC] rounded-[8px] bg-white text-[#3F4250]"
          >
            <option value="all">全部文件夹</option>
            {data.folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full sm:w-[260px]">
          <Search className="w-4 h-4 text-[#9B9DA8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索项目标题或关联 SKU"
            className="w-full pl-9 pr-3 py-1.5 text-[12.5px] bg-[#F8F9FB] border border-[#E5E7EE] rounded-[9px] focus:outline-none focus:border-[#0F0F24]/30"
          />
        </div>
      </div>

      {/* Project Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {list.map((p) => {
          const meta = MODE_META[p.mode];
          const Icon = meta.icon;
          const folderName = data.folders.find((f) => f.id === p.folderId)?.name ?? '默认项目';
          return (
            <div
              key={p.id}
              onClick={() => onOpenProject(p)}
              className="gy-card-interactive bg-white rounded-[16px] border border-black/[0.06] p-5 flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-[11.5px] font-medium px-2.5 py-0.5 rounded-md ${meta.badgeClass}`}
                  >
                    <Icon className="w-3 h-3" />
                    {meta.label}
                  </span>
                  <div className="flex items-center gap-2 text-[11.5px] text-[#838591]">
                    {p.pinned && <Pin className="w-3.5 h-3.5 text-[#0F0F24]" />}
                    <span>{p.updatedAt}</span>
                  </div>
                </div>

                <h3 className="text-[15.5px] font-semibold text-[#0F0F24] leading-snug">{p.title}</h3>
                <div className="text-[12px] text-[#525563] font-medium truncate">
                  关联 SKU：{p.skuLabel}
                </div>
                <p className="text-[12.5px] text-[#6B6E7B] line-clamp-2 leading-relaxed">
                  {p.plainBrief || '已关联商品，点击进入创作台输入大白话即可生成分镜。'}
                </p>
              </div>

              <div className="pt-3 border-t border-[#F2F3F7] flex items-center justify-between text-[12px]">
                <span className="inline-flex items-center gap-1.5 text-[#838591]">
                  <Folder className="w-3.5 h-3.5" />
                  {folderName} · {p.shots.length} 镜
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-[#0F0F24]">
                  进入创作台
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
