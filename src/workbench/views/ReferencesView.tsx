import { Film, Layers, Sparkles, Clock, TrendingUp, Box } from 'lucide-react';
import { ReferenceVideoItem, WorkbenchBootstrap } from '../../types/workbench';

interface ReferencesViewProps {
  data: WorkbenchBootstrap;
  onStartRemake: (ref: ReferenceVideoItem, subMode: 'CROSS_CATEGORY' | 'WHITE_MODEL') => Promise<void>;
}

export default function ReferencesView({ data, onStartRemake }: ReferencesViewProps) {
  const isViewer = data.user.role === 'VIEWER';

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-7 space-y-6 gy-view-in">
      <div>
        <h1 className="text-[22px] font-bold text-[#0F0F24] tracking-tight">参考视频库 · 全品类爆款与白模拆解</h1>
        <p className="text-[13px] text-[#6B6E7B] mt-1">
          收录抖音与千川跑量爆款结构，支持「全品类跨类目迁移复刻」以及「Blender 白模局部主体替换」。
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {data.references.map((ref) => (
          <div
            key={ref.id}
            className="gy-card-interactive bg-white rounded-[16px] border border-black/[0.06] overflow-hidden flex flex-col justify-between"
          >
            <div>
              <div className="relative h-52 bg-[#121324] overflow-hidden">
                <img src={ref.coverUrl} alt={ref.title} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-black/55 text-white backdrop-blur-xs">
                    {ref.sourcePlatform} · {ref.category}
                  </span>
                </div>
                <div className="absolute top-3 right-3 inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded bg-black/55 text-white">
                  <Clock className="w-3 h-3" />
                  {ref.durationSec}s
                </div>
                <div className="absolute bottom-3 left-3.5 right-3.5 text-white">
                  <div className="text-[15px] font-semibold leading-snug">{ref.title}</div>
                  <div className="mt-1 flex items-center gap-3 text-[11.5px] text-white/85">
                    <span className="inline-flex items-center gap-1">
                      <TrendingUp className="w-3.5 h-3.5 text-[#36B285]" />
                      {ref.gmvTag}
                    </span>
                    <span>CTR {ref.ctrRate}</span>
                  </div>
                </div>
              </div>

              <div className="p-4 space-y-3">
                <div className="text-[12px] text-[#3F4250] font-medium">
                  钩子结构：{ref.hookType}
                </div>

                {/* Beats timeline */}
                <div className="space-y-1.5">
                  {ref.beats.map((b, i) => (
                    <div
                      key={i}
                      className="text-[12px] bg-[#F8F9FB] rounded-[8px] px-3 py-2 border border-[#ECEEF4]"
                    >
                      <div className="flex items-center justify-between font-medium text-[#0F0F24]">
                        <span>{b.label}</span>
                        <span className="font-mono text-[11px] text-[#838591]">{b.timeRange}</span>
                      </div>
                      <div className="text-[#6B6E7B] mt-0.5">{b.detail}</div>
                    </div>
                  ))}
                </div>

                <div className="flex items-start gap-2 text-[11.5px] text-[#228561] bg-[#EBF9F3] rounded-[8px] px-3 py-2">
                  <Box className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>白模替换评估：{ref.whiteModelMaskHint}</span>
                </div>
              </div>
            </div>

            <div className="px-4 pb-4 pt-2 border-t border-[#F2F3F7] grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isViewer}
                onClick={() => onStartRemake(ref, 'CROSS_CATEGORY')}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-[9px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[12px] font-medium disabled:opacity-45 cursor-pointer"
              >
                <Film className="w-3.5 h-3.5" />
                跨品类复刻
              </button>
              <button
                type="button"
                disabled={isViewer}
                onClick={() => onStartRemake(ref, 'WHITE_MODEL')}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-[9px] border border-[#0F0F24]/20 hover:bg-[#F5F6FA] text-[#0F0F24] text-[12px] font-medium disabled:opacity-45 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                白模主体替换
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white/85 rounded-[14px] border border-black/[0.06] px-5 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-[13px] text-[#4B4E5C]">
          <Sparkles className="w-4 h-4 text-[#36B285] shrink-0" />
          <span>有新的抖音爆款链接？直接进入「复刻模式」粘贴官方分享链接即可实时拆解并迁移至任意 SKU。</span>
        </div>
      </div>
    </div>
  );
}
