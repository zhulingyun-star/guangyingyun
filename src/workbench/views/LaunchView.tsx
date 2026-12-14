import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  FileSpreadsheet,
  Sparkles,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { WorkbenchBootstrap } from '../../types/workbench';
import { workbenchApi } from '../../api/workbenchClient';

interface LaunchViewProps {
  data: WorkbenchBootstrap;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const SAMPLE_QIANCHUAN_CSV = `计划名称,关联SKU,消耗,曝光,点击率,3秒留存,ROI,核心钩子
双12_AF1奶油白_红果职场反转_06,AF1 '07 奶油白生胶底 39码,15200,518000,5.28,64.5,4.12,红果总监质疑开局+慢动作上脚反转
双12_AJ1熊猫_防滑实测复刻_08,AJ1 Low 黑白熊猫 41码,8900,312000,4.15,55.2,3.41,雨天急停防滑微距+工装裤搭配`;

export default function LaunchView({ data, onRefresh, onNotify }: LaunchViewProps) {
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_QIANCHUAN_CSV);
  const [busy, setBusy] = useState(false);

  const isViewer = data.user.role === 'VIEWER';

  const summary = useMemo(() => {
    const totalSpend = data.launchRecords.reduce((acc, r) => acc + r.spend, 0);
    const avgCtr =
      data.launchRecords.length > 0
        ? data.launchRecords.reduce((acc, r) => acc + r.ctr, 0) / data.launchRecords.length
        : 0;
    const avgRoas =
      data.launchRecords.length > 0
        ? data.launchRecords.reduce((acc, r) => acc + r.roas, 0) / data.launchRecords.length
        : 0;
    const winners = data.launchRecords.filter((r) => r.verdict === 'WINNER').length;
    return { totalSpend, avgCtr, avgRoas, winners };
  }, [data.launchRecords]);

  const handleImportCsv = async () => {
    setBusy(true);
    try {
      const res = await workbenchApi.importLaunchCsv({
        clientId: data.activeClient.id,
        csvText,
      });
      await onRefresh();
      setImportOpen(false);
      onNotify(`已回流 ${res.imported} 条千川实投计划数据，系统已自动完成跑量评级`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '导入失败');
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCsvText(reader.result);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handlePromote = async (recordId: string) => {
    try {
      const res = await workbenchApi.promoteLaunchRecord(recordId);
      await onRefresh();
      onNotify(`已沉淀「${res.gene.title}」进入高跑量基因库，首页助手与专业编导将自动优先复用`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '沉淀失败');
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-7 space-y-6 gy-view-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold text-[#0F0F24] tracking-tight">投放台 · 千川数据回流与高跑量基因闭环</h1>
          <p className="text-[13px] text-[#6B6E7B] mt-1">
            导入千川投放消耗与转化报表，自动归因跑赢与衰减素材；一键沉淀高 ROI 钩子结构，反哺下轮创作越用越准。
          </p>
        </div>

        <button
          type="button"
          disabled={isViewer}
          onClick={() => setImportOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[13px] font-medium disabled:opacity-45 cursor-pointer"
        >
          <FileSpreadsheet className="w-4 h-4" />
          导入千川投放报表 CSV
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-[16px] border border-black/[0.06] p-5">
          <div className="text-[12px] text-[#838591]">累计回流消耗</div>
          <div className="mt-2 text-[26px] font-bold font-mono tabular-nums text-[#0F0F24]">
            ¥{summary.totalSpend.toLocaleString()}
          </div>
        </div>
        <div className="bg-white rounded-[16px] border border-black/[0.06] p-5">
          <div className="text-[12px] text-[#838591]">平均点击率 CTR</div>
          <div className="mt-2 text-[26px] font-bold font-mono tabular-nums text-[#0F0F24]">
            {summary.avgCtr.toFixed(2)}%
          </div>
        </div>
        <div className="bg-white rounded-[16px] border border-black/[0.06] p-5">
          <div className="text-[12px] text-[#838591]">平均投产比 ROAS</div>
          <div className="mt-2 text-[26px] font-bold font-mono tabular-nums text-[#36B285]">
            {summary.avgRoas.toFixed(2)}
          </div>
        </div>
        <div className="bg-white rounded-[16px] border border-black/[0.06] p-5">
          <div className="text-[12px] text-[#838591]">已沉淀高跑量基因</div>
          <div className="mt-2 text-[26px] font-bold font-mono tabular-nums text-[#0F0F24]">
            {data.winningGenes.length}
            <span className="text-[13px] font-normal text-[#838591] ml-1.5">条</span>
          </div>
        </div>
      </div>

      {/* Main Split: Launch Table + Winning Genes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white rounded-[16px] border border-black/[0.06] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#F1F2F6] flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#0F0F24]">千川素材实投归因明细</h2>
            <span className="text-[12px] text-[#838591]">跑赢计划 {summary.winners} 条</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[12px] font-medium text-[#838591] bg-[#FAFBFD] border-b border-[#F1F2F6]">
                  <th className="py-2.5 px-5">计划 / 关联 SKU</th>
                  <th className="py-2.5 px-3 text-right">消耗</th>
                  <th className="py-2.5 px-3 text-right">CTR</th>
                  <th className="py-2.5 px-3 text-right">3s 留存</th>
                  <th className="py-2.5 px-3 text-right">ROAS</th>
                  <th className="py-2.5 px-3">判定</th>
                  <th className="py-2.5 px-5 text-right">回流反哺</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F8] text-[12.5px]">
                {data.launchRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#FAFBFD]">
                    <td className="py-3 px-5">
                      <div className="font-medium text-[#0F0F24]">{rec.adName}</div>
                      <div className="text-[11.5px] text-[#838591] mt-0.5">
                        {rec.skuName} · 钩子：{rec.hookUsed}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F0F24]">
                      ¥{rec.spend.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-medium">
                      {rec.ctr.toFixed(2)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#525563]">
                      {rec.retention3s.toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0F0F24]">
                      {rec.roas.toFixed(2)}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded ${
                          rec.verdict === 'WINNER'
                            ? 'bg-[#EBF9F3] text-[#1D7A58]'
                            : rec.verdict === 'FATIGUED'
                              ? 'bg-[#FFF1F2] text-[#BE123C]'
                              : 'bg-[#F4F5F8] text-[#525563]'
                        }`}
                      >
                        {rec.verdict === 'WINNER'
                          ? '高跑量'
                          : rec.verdict === 'FATIGUED'
                            ? '衰减预警'
                            : '平稳'}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right">
                      {rec.promotedToGene ? (
                        <span className="inline-flex items-center gap-1 text-[11.5px] text-[#228561] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          已入基因库
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isViewer}
                          onClick={() => handlePromote(rec.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[11.5px] font-medium disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowUpRight className="w-3 h-3" />
                          沉淀基因
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Winning Genes Feedback Panel */}
        <div className="lg:col-span-4 bg-white rounded-[16px] border border-black/[0.06] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#36B285]" />
            <h2 className="text-[15px] font-semibold text-[#0F0F24]">高跑量基因库（自动反哺 AI）</h2>
          </div>
          <p className="text-[12px] text-[#6B6E7B] leading-relaxed">
            此处沉淀的实投跑赢结构会自动注入首页「数据助手」与专业编导 Agent，生成下一批脚本时直接复用高转化钩子。
          </p>
          <div className="space-y-3">
            {data.winningGenes.map((g) => (
              <div
                key={g.id}
                className="rounded-[12px] bg-[#F7FBF9] border border-[#D4EFE3] p-3.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[13.5px] font-semibold text-[#0F0F24]">{g.title}</div>
                  <span className="shrink-0 inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold text-[#1D7A58]">
                    <TrendingUp className="w-3 h-3" />
                    ROAS {g.roas}
                  </span>
                </div>
                <p className="text-[12px] text-[#4B4E5C] leading-relaxed">{g.hookPattern}</p>
                <div className="text-[11px] font-mono text-[#6B6E7B]">
                  实测 CTR {g.ctr}% · 来源：{g.sourceAdName}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* CSV Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-[#0F0F24]/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="gy-pop-in w-full max-w-[580px] bg-white rounded-[16px] border border-[#E6E8EE] shadow-[0_20px_50px_rgba(15,15,36,0.16)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#F1F2F6] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#0F0F24]">导入千川投放报表 CSV</h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="text-[13px] text-[#838591] hover:text-[#0F0F24] cursor-pointer"
              >
                关闭
              </button>
            </div>
            <div className="p-6 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] text-[#525563]">
                  格式：计划名称,关联SKU,消耗,曝光,点击率,3秒留存,ROI,核心钩子
                </span>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E2E4EC] text-[12px] font-medium text-[#0F0F24] hover:bg-[#F6F7FA] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  上传 CSV
                  <input type="file" accept=".csv,.txt" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full px-3.5 py-2.5 text-[12px] font-mono border border-[#E2E4EC] rounded-[10px]"
              />
            </div>
            <div className="px-6 py-4 bg-[#FAFAFC] border-t border-[#F1F2F6] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="px-4 py-2 text-[13px] text-[#525563] bg-white border border-[#E2E4EC] rounded-[10px] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleImportCsv}
                className="px-4 py-2 text-[13px] font-medium text-white bg-[#0F0F24] hover:bg-[#232346] rounded-[10px] disabled:opacity-50 cursor-pointer"
              >
                {busy ? '解析导入中...' : '确认回流并自动归因'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
