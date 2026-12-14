import { useState } from 'react';
import { ArrowUpRight, Code2 } from 'lucide-react';
import {
  CodeJumpTarget,
  DecisionCategory,
  DecisionItem,
  DecisionRecord,
  JourneyStep,
  OwnerDecision,
  RouteAuditRow,
  RouteHealth,
} from '../types/audit';
import {
  DECISION_CATEGORY_LABELS,
  OWNER_DECISION_META,
  ROUTE_HEALTH_META,
} from '../data/auditMeta';

interface UxRouteDecisionViewProps {
  decisionItems: DecisionItem[];
  decisions: Record<string, DecisionRecord>;
  routes: RouteAuditRow[];
  journeys: JourneyStep[];
  initialSubTab?: 'decisions' | 'routes' | 'journeys';
  onUpdateDecision: (id: string, patch: Partial<DecisionRecord>) => void;
  onJumpToCode: (target: CodeJumpTarget) => void;
  onJumpToFinding: (findingId: string) => void;
}

const DECISION_CHOICES: OwnerDecision[] = ['pending', 'keep_build', 'hide_keep_code', 'merge_redirect'];

export default function UxRouteDecisionView({
  decisionItems,
  decisions,
  routes,
  journeys,
  initialSubTab = 'decisions',
  onUpdateDecision,
  onJumpToCode,
  onJumpToFinding,
}: UxRouteDecisionViewProps) {
  const [subTab, setSubTab] = useState<'decisions' | 'routes' | 'journeys'>(initialSubTab);
  const [catFilter, setCatFilter] = useState<DecisionCategory | 'all'>('all');
  const [healthFilter, setHealthFilter] = useState<RouteHealth | 'all'>('all');

  const filteredDecisions = decisionItems.filter((item) =>
    catFilter === 'all' ? true : item.category === catFilter,
  );
  const decidedCount = decisionItems.filter(
    (item) => (decisions[item.id]?.decision ?? 'pending') !== 'pending',
  ).length;

  const filteredRoutes = routes.filter((r) =>
    healthFilter === 'all' ? true : r.health === healthFilter,
  );

  return (
    <div className="space-y-5">
      {/* Top Sub-View Switcher */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSubTab('decisions')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'decisions'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            待共议入口与旧页决策台（{decidedCount}/{decisionItems.length}）
          </button>
          <button
            type="button"
            onClick={() => setSubTab('routes')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'routes'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            全量路由健康矩阵
          </button>
          <button
            type="button"
            onClick={() => setSubTab('journeys')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'journeys'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            8 条 B2B 端到端动线走查
          </button>
        </div>

        <div className="text-xs text-slate-500">
          严格遵循“不擅自删除任何存量内容”原则 · 全部拍板意见自动保存并写入导出报告
        </div>
      </section>

      {/* Sub-view 1: Per-Item Owner Decision Queue */}
      {subTab === 'decisions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
              <button
                type="button"
                onClick={() => setCatFilter('all')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  catFilter === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                全部（{decisionItems.length}）
              </button>
              <button
                type="button"
                onClick={() => setCatFilter('unfinished_stub')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  catFilter === 'unfinished_stub'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {DECISION_CATEGORY_LABELS.unfinished_stub}
              </button>
              <button
                type="button"
                onClick={() => setCatFilter('legacy_route')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  catFilter === 'legacy_route'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {DECISION_CATEGORY_LABELS.legacy_route}
              </button>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              已拍板 {decidedCount} / {decisionItems.length} 项
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
            {filteredDecisions.map((item) => {
              const rec = decisions[item.id] ?? { decision: 'pending' as OwnerDecision, note: '', updatedAt: '' };
              const adviceMeta = OWNER_DECISION_META[item.recommendation];
              return (
                <div key={item.id} className="p-5 space-y-3.5">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-900">{item.id}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-700">{item.entryPath}</span>
                        <span aria-hidden="true">·</span>
                        <span>所属栏目：{item.section}</span>
                        <span aria-hidden="true">·</span>
                        <span className={adviceMeta.toneClass}>
                          顾问建议：{adviceMeta.label}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900">{item.name}</h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => onJumpToCode({ path: item.sourceFile, lineStart: item.line })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 self-start cursor-pointer"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      打开源码 :{item.line}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs leading-relaxed">
                    <div>
                      <div className="font-semibold text-slate-700 mb-1">当前实际表现</div>
                      <p className="text-slate-600">{item.currentBehavior}</p>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-700 mb-1">新版替代情况</div>
                      <p className="text-slate-600">{item.replacementStatus}</p>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-700 mb-1">直白评估与建议</div>
                      <p className="text-slate-600">{item.recommendationReason}</p>
                    </div>
                  </div>

                  {/* Interactive Owner Decision Controls */}
                  <div className="pt-3 border-t border-slate-100 flex flex-col xl:flex-row xl:items-center gap-3 justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-slate-700 whitespace-nowrap">您的拍板：</span>
                      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                        {DECISION_CHOICES.map((choice) => (
                          <button
                            key={choice}
                            type="button"
                            onClick={() => onUpdateDecision(item.id, { decision: choice })}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              rec.decision === choice
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {OWNER_DECISION_META[choice].shortLabel}
                          </button>
                        ))}
                      </div>
                    </div>

                    <input
                      type="text"
                      value={rec.note}
                      onChange={(e) => onUpdateDecision(item.id, { note: e.target.value })}
                      placeholder="补充您的保留理由或改造要求..."
                      className="flex-1 max-w-md px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-slate-400"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-view 2: Full Route Matrix */}
      {subTab === 'routes' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'production_ready', 'shell_mismatch', 'partial_stub', 'mock_demo', 'legacy_wrap', 'routing_bug'] as const).map(
                (h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHealthFilter(h)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      healthFilter === h
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {h === 'all' ? '全部状态' : ROUTE_HEALTH_META[h].label}
                  </button>
                ),
              )}
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              当前显示 {filteredRoutes.length} 组路由（覆盖 App.tsx 全量 51 条路由）
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                  <th className="py-3 px-5 w-56">路由路径</th>
                  <th className="py-3 px-4 w-32">所属栏目</th>
                  <th className="py-3 px-4 w-32">壳层类型</th>
                  <th className="py-3 px-4 w-32">健康状态</th>
                  <th className="py-3 px-4">核查结论与关联问题</th>
                  <th className="py-3 px-5 w-28 text-right">源码</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredRoutes.map((r) => (
                  <tr key={r.path} className="hover:bg-slate-50 transition-colors align-top">
                    <td className="py-3.5 px-5 font-mono text-slate-950 font-semibold">{r.path}</td>
                    <td className="py-3.5 px-4 text-slate-800 whitespace-nowrap">{r.section}</td>
                    <td className="py-3.5 px-4 text-slate-800 whitespace-nowrap">{r.shellType}</td>
                    <td className={`py-3.5 px-4 font-semibold whitespace-nowrap ${ROUTE_HEALTH_META[r.health].toneClass}`}>
                      {ROUTE_HEALTH_META[r.health].label}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 leading-relaxed">
                      <div>{r.note}</div>
                      {r.relatedFindingIds.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span className="text-slate-400">关联问题：</span>
                          {r.relatedFindingIds.map((fid) => (
                            <button
                              key={fid}
                              type="button"
                              onClick={() => onJumpToFinding(fid)}
                              className="font-mono text-[#2563EB] hover:underline cursor-pointer"
                            >
                              {fid}
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onJumpToCode({ path: r.sourceFile, lineStart: r.line })}
                        className="inline-flex items-center gap-1 text-slate-700 hover:text-[#2563EB] font-mono cursor-pointer"
                      >
                        <Code2 className="w-3.5 h-3.5" />:{r.line}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sub-view 3: 8 End-to-End B2B Journeys */}
      {subTab === 'journeys' && (
        <div className="space-y-3">
          {journeys.map((j) => {
            const statusText =
              j.status === 'blocked'
                ? '存在上线阻塞'
                : j.status === 'friction'
                  ? '存在体验断层'
                  : '链路顺畅';
            const statusClass =
              j.status === 'blocked'
                ? 'text-[#DC2626]'
                : j.status === 'friction'
                  ? 'text-[#D97706]'
                  : 'text-[#16A34A]';
            return (
              <section key={j.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs font-semibold text-slate-400">{j.stepNumber}.</span>
                    <h3 className="text-base font-semibold text-slate-900">{j.name}</h3>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-mono text-xs text-slate-500">{j.entryPath}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className={`text-xs font-semibold ${statusClass}`}>{statusText}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onJumpToCode({ path: j.sourceFile, lineStart: j.line })}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-[#2563EB] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    查看核心源码
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="text-xs font-semibold text-slate-500 mb-1">用户操作目标</div>
                    <p className="text-slate-700 leading-relaxed">{j.userGoal}</p>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-500 mb-1">实测发现的卡点与断层</div>
                    <p className="text-slate-700 leading-relaxed">{j.observedGap}</p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="text-slate-500">
                    <span className="font-medium text-slate-700">涉及关键交互控件：</span>
                    {j.keyControls.join(' · ')}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-400">关联缺陷：</span>
                    {j.relatedFindingIds.map((fid) => (
                      <button
                        key={fid}
                        type="button"
                        onClick={() => onJumpToFinding(fid)}
                        className="inline-flex items-center gap-0.5 font-mono text-[#2563EB] hover:underline cursor-pointer"
                      >
                        {fid}
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
