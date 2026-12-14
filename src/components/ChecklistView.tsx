import { useState } from 'react';
import { ArrowUpRight, CheckSquare, Code2, Square } from 'lucide-react';
import {
  AuditFinding,
  CodeJumpTarget,
  RemediationPhase,
  TriageRecord,
} from '../types/audit';
import { DIMENSION_META, PHASE_LABELS, SEVERITY_LABELS } from '../data/auditMeta';

interface ChecklistViewProps {
  findings: AuditFinding[];
  triage: Record<string, TriageRecord>;
  onToggleResolved: (id: string) => void;
  onJumpToFinding: (id: string) => void;
  onJumpToCode: (target: CodeJumpTarget) => void;
}

const PHASES: RemediationPhase[] = ['pre_launch', 'canary', 'roadmap'];

export default function ChecklistView({
  findings,
  triage,
  onToggleResolved,
  onJumpToFinding,
  onJumpToCode,
}: ChecklistViewProps) {
  const [onlyOpen, setOnlyOpen] = useState(false);

  const isClosed = (id: string) => {
    const st = triage[id]?.status ?? 'open';
    return st === 'resolved' || st === 'accepted';
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">B2B 邀请制上线清零核销清单</h1>
          <p className="text-xs text-slate-500 mt-1">
            按“阶段一 72h 上线必清 → 阶段二 灰度加固 → 阶段三 规模演进”组织；勾选状态实时保存至本地浏览器并同步至导出报告
          </p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-center shrink-0">
          <button
            type="button"
            onClick={() => setOnlyOpen(false)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              !onlyOpen ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            全部行动项（{findings.length}）
          </button>
          <button
            type="button"
            onClick={() => setOnlyOpen(true)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              onlyOpen ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            仅看未闭环（{findings.filter((f) => !isClosed(f.id)).length}）
          </button>
        </div>
      </section>

      {PHASES.map((phase) => {
        const phaseAll = findings.filter((f) => f.phase === phase);
        const phaseClosed = phaseAll.filter((f) => isClosed(f.id)).length;
        const visible = onlyOpen ? phaseAll.filter((f) => !isClosed(f.id)) : phaseAll;
        const pct = Math.round((phaseClosed / Math.max(1, phaseAll.length)) * 100);

        return (
          <section key={phase} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">{PHASE_LABELS[phase]}</h2>
                <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                  已核销 {phaseClosed} / {phaseAll.length} 项（{pct}%）
                </div>
              </div>
              <div className="w-full sm:w-44 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-slate-900 transition-transform duration-200 origin-left"
                  style={{ transform: `scaleX(${pct / 100})` }}
                />
              </div>
            </div>

            {visible.length === 0 ? (
              <div className="p-6 text-xs text-[#16A34A] text-center font-medium">
                当前阶段所有行动项均已核销完成
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {visible.map((f) => {
                  const done = isClosed(f.id);
                  const loc = f.locations[0];
                  const isP0 = f.severity === 'P0';
                  return (
                    <div
                      key={f.id}
                      className={`px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors ${
                        !done && isP0 ? 'bg-[#FEF2F2]/40 hover:bg-[#FEF2F2]/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          aria-label={done ? `取消勾选 ${f.id}` : `标记 ${f.id} 已验证`}
                          onClick={() => onToggleResolved(f.id)}
                          className="mt-0.5 text-slate-600 hover:text-slate-950 shrink-0 cursor-pointer"
                        >
                          {done ? (
                            <CheckSquare className="w-4 h-4 text-[#15803D]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`font-mono font-semibold ${
                                f.severity === 'P0'
                                  ? 'text-[#B91C1C]'
                                  : f.severity === 'P1'
                                    ? 'text-[#B45309]'
                                    : 'text-[#1D4ED8]'
                              }`}
                            >
                              {f.id} · {SEVERITY_LABELS[f.severity]}
                            </span>
                            <span aria-hidden="true" className="text-slate-400">·</span>
                            <span className="font-medium text-slate-700">{DIMENSION_META[f.dimension].shortLabel}</span>
                            <span aria-hidden="true" className="text-slate-400">·</span>
                            <span className="font-mono text-slate-700">预估 {f.effort}</span>
                          </div>
                          <div
                            className={`mt-1 text-[15px] font-semibold leading-snug ${
                              done ? 'line-through text-slate-500' : 'text-slate-950'
                            }`}
                          >
                            {f.title}
                          </div>
                          <div className="mt-1 text-xs text-slate-700 leading-relaxed">
                            验收标准：{f.acceptanceCriteria}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 pl-7 lg:pl-0 shrink-0">
                        {loc && (
                          <button
                            type="button"
                            onClick={() =>
                              onJumpToCode({
                                path: loc.path,
                                lineStart: loc.lineStart,
                                lineEnd: loc.lineEnd,
                                findingId: f.id,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap cursor-pointer"
                          >
                            <Code2 className="w-3.5 h-3.5" />
                            源码 :{loc.lineStart}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onJumpToFinding(f.id)}
                          className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer"
                        >
                          详情
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
