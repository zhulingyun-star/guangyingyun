import { Code2, RotateCcw, Search, X } from 'lucide-react';
import {
  AuditDimension,
  AuditFinding,
  CodeJumpTarget,
  Severity,
  TriageRecord,
  TriageStatus,
} from '../types/audit';
import {
  DIMENSION_META,
  DIMENSION_ORDER,
  PHASE_LABELS,
  SEVERITY_LABELS,
  TRIAGE_LABELS,
} from '../data/auditMeta';

interface FindingsViewProps {
  findings: AuditFinding[];
  triage: Record<string, TriageRecord>;
  dimensionFilter: AuditDimension | 'all';
  severityFilter: Severity | 'all';
  statusFilter: TriageStatus | 'all';
  searchQuery: string;
  selectedId: string | null;
  onDimensionChange: (v: AuditDimension | 'all') => void;
  onSeverityChange: (v: Severity | 'all') => void;
  onStatusChange: (v: TriageStatus | 'all') => void;
  onSearchChange: (v: string) => void;
  onSelectFinding: (id: string | null) => void;
  onUpdateTriage: (id: string, patch: Partial<TriageRecord>) => void;
  onResetFilters: () => void;
  onJumpToCode: (target: CodeJumpTarget) => void;
}

const SEVERITY_TEXT_CLASS: Record<Severity, string> = {
  P0: 'text-[#DC2626] font-semibold',
  P1: 'text-[#D97706] font-semibold',
  P2: 'text-[#2563EB] font-medium',
};

const TRIAGE_OPTIONS: TriageStatus[] = ['open', 'in_progress', 'resolved', 'accepted'];

export default function FindingsView({
  findings,
  triage,
  dimensionFilter,
  severityFilter,
  statusFilter,
  searchQuery,
  selectedId,
  onDimensionChange,
  onSeverityChange,
  onStatusChange,
  onSearchChange,
  onSelectFinding,
  onUpdateTriage,
  onResetFilters,
  onJumpToCode,
}: FindingsViewProps) {
  const filtered = findings.filter((f) => {
    if (dimensionFilter !== 'all' && f.dimension !== dimensionFilter) return false;
    if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
    const st = triage[f.id]?.status ?? 'open';
    if (statusFilter !== 'all' && st !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = [
        f.id,
        f.title,
        f.summary,
        f.mechanism,
        f.evidenceSnippet,
        ...f.locations.map((l) => l.path),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const selectedFinding =
    findings.find((f) => f.id === selectedId) ?? (filtered.length > 0 ? filtered[0] : null);
  const selectedTriage = selectedFinding
    ? triage[selectedFinding.id] ?? { status: 'open' as TriageStatus, note: '', updatedAt: '' }
    : null;

  const hasActiveFilter =
    dimensionFilter !== 'all' ||
    severityFilter !== 'all' ||
    statusFilter !== 'all' ||
    searchQuery.trim().length > 0;

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="按编号、问题关键词、Java/TSX 文件名或代码片段搜索..."
              className="w-full pl-9 pr-8 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'P0', 'P1', 'P2'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => onSeverityChange(sev)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    severityFilter === sev
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sev === 'all' ? '全部级别' : sev}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'open', 'in_progress', 'resolved'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onStatusChange(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'all' ? '全部状态' : TRIAGE_LABELS[st]}
                </button>
              ))}
            </div>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                重置筛选
              </button>
            )}
          </div>
        </div>

        {/* Dimension segmented strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => onDimensionChange('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              dimensionFilter === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
            }`}
          >
            全部维度（{findings.length}）
          </button>
          {DIMENSION_ORDER.map((dim) => {
            const count = findings.filter((f) => f.dimension === dim).length;
            return (
              <button
                key={dim}
                type="button"
                onClick={() => onDimensionChange(dim)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  dimensionFilter === dim
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
              >
                {DIMENSION_META[dim].shortLabel}（{count}）
              </button>
            );
          })}
        </div>
      </section>

      {/* Master-Detail Split */}
      {filtered.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900">当前筛选条件下没有匹配的审查发现</p>
          <p className="text-xs text-slate-500">可调整严重级别、维度筛选或清空关键词重新检索</p>
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            重置全部筛选条件
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Dense List */}
          <section className="lg:col-span-5 bg-white border border-slate-300/90 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-medium text-slate-700">
              <span>命中 {filtered.length} 条审查发现</span>
              <span className="font-mono tabular-nums text-slate-600">点击条目阅读详情</span>
            </div>
            <div className="divide-y divide-slate-200 max-h-[76vh] overflow-y-auto">
              {filtered.map((f) => {
                const active = selectedFinding?.id === f.id;
                const st = triage[f.id]?.status ?? 'open';
                const isP0 = f.severity === 'P0';
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onSelectFinding(f.id)}
                    className={`w-full text-left px-4 py-4 transition-colors cursor-pointer block ${
                      active
                        ? isP0
                          ? 'bg-[#FEF2F2]'
                          : 'bg-slate-100'
                        : isP0
                          ? 'bg-white hover:bg-[#FEF2F2]/60'
                          : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`font-mono ${SEVERITY_TEXT_CLASS[f.severity]}`}>{f.id}</span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className={SEVERITY_TEXT_CLASS[f.severity]}>{f.severity}</span>
                        {f.originalSeverity && (
                          <span className="text-slate-600 font-mono">(原{f.originalSeverity})</span>
                        )}
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="text-slate-700 font-medium truncate">
                          {DIMENSION_META[f.dimension].shortLabel}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 font-medium ${
                          st === 'resolved'
                            ? 'text-[#15803D]'
                            : st === 'in_progress'
                              ? 'text-[#1D4ED8]'
                              : isP0
                                ? 'text-[#B91C1C]'
                                : 'text-slate-600'
                        }`}
                      >
                        {TRIAGE_LABELS[st]}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[14.5px] font-semibold text-slate-950 leading-snug">
                      {f.title}
                    </div>
                    <div className="mt-1 text-xs text-slate-700 line-clamp-2 leading-relaxed">
                      {f.summary}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right Evidence & Remediation Sticky Drawer */}
          {selectedFinding && selectedTriage && (
            <section className="lg:col-span-7 lg:sticky lg:top-20 bg-white border border-slate-300/90 rounded-xl p-6 lg:p-7 space-y-6">
              <div className="space-y-2.5 pb-4 border-b border-slate-200">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-700">
                  <span className={`font-mono ${SEVERITY_TEXT_CLASS[selectedFinding.severity]}`}>
                    {selectedFinding.id}
                  </span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className={SEVERITY_TEXT_CLASS[selectedFinding.severity]}>
                    {SEVERITY_LABELS[selectedFinding.severity]}
                  </span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span>{DIMENSION_META[selectedFinding.dimension].label}</span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span>{PHASE_LABELS[selectedFinding.phase]}</span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="font-mono text-slate-800">预估 {selectedFinding.effort}</span>
                </div>
                <h2 className="text-xl font-semibold text-slate-950 leading-snug">
                  {selectedFinding.title}
                </h2>
                {selectedFinding.recalibrationNote && (
                  <p className="text-xs font-medium text-[#92400E] bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 leading-relaxed">
                    商业终态定级说明：{selectedFinding.recalibrationNote}
                  </p>
                )}
              </div>

              {/* Triage Controls */}
              <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">整改核销状态（自动保存）</span>
                  <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-300 rounded-lg">
                    {TRIAGE_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onUpdateTriage(selectedFinding.id, { status: opt })}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          selectedTriage.status === opt
                            ? 'bg-slate-950 text-white'
                            : 'text-slate-700 hover:text-slate-950'
                        }`}
                      >
                        {TRIAGE_LABELS[opt]}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={selectedTriage.note}
                  onChange={(e) => onUpdateTriage(selectedFinding.id, { note: e.target.value })}
                  placeholder="记录评审意见、责任人或验收备注（同步写入导出报告）..."
                  className="w-full px-3.5 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                />
              </div>

              {/* Mechanism & Impact */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold text-slate-950">触发机理与代码事实</h3>
                  <p className="text-sm text-slate-700 leading-relaxed">{selectedFinding.mechanism}</p>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold text-slate-950">B2B 商业化业务影响</h3>
                  <p className="text-sm text-slate-700 leading-relaxed">{selectedFinding.commercialImpact}</p>
                </div>
              </div>

              {/* Code Evidence Snippet */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-950">源码与配置实证摘录</h3>
                <pre className="p-4 rounded-lg bg-[#0F172A] text-slate-100 text-[12.5px] font-mono leading-relaxed overflow-x-auto">
                  {selectedFinding.evidenceSnippet}
                </pre>
              </div>

              {/* Direct Jump-to-Local-Source Links */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-950">精准本地源码定位</h3>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                  {selectedFinding.locations.map((loc, idx) => (
                    <div
                      key={`${loc.path}-${loc.lineStart}-${idx}`}
                      className="px-4 py-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-medium text-slate-950 truncate">
                          {loc.path}:{loc.lineStart}
                          {loc.lineEnd ? `-${loc.lineEnd}` : ''}
                        </div>
                        <div className="text-xs text-slate-700 mt-0.5">{loc.label}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onJumpToCode({
                            path: loc.path,
                            lineStart: loc.lineStart,
                            lineEnd: loc.lineEnd,
                            findingId: selectedFinding.id,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        在同步源码中打开
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Remediation Steps & Acceptance Criteria */}
              <div className="space-y-3 pt-4 border-t border-slate-200">
                <h3 className="text-xs font-semibold text-slate-950">推荐修复方案</h3>
                <ol className="space-y-2 text-sm text-slate-800 list-decimal list-inside leading-relaxed">
                  {selectedFinding.remediationSteps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
                <div className="pt-2 text-xs text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-950">验收标准：</span>
                  {selectedFinding.acceptanceCriteria}
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
