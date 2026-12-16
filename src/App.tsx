import { useEffect, useState } from 'react';
import {
  CheckSquare,
  Code2,
  Download,
  GitBranch,
  LayoutDashboard,
  ListChecks,
  Menu,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AUDIT_FINDINGS,
  DECISION_ITEMS,
  ROUTE_AUDIT_ROWS,
  USER_JOURNEYS,
  VERIFIED_STRENGTHS,
} from './data/auditData';
import {
  AuditDimension,
  CodeJumpTarget,
  DecisionRecord,
  RepoMeta,
  Severity,
  TriageRecord,
  TriageStatus,
} from './types/audit';
import OverviewView from './components/OverviewView';
import FindingsView from './components/FindingsView';
import UxRouteDecisionView from './components/UxRouteDecisionView';
import CodeViewerView from './components/CodeViewerView';
import ChecklistView from './components/ChecklistView';
import ExportModal from './components/ExportModal';
import WorkbenchApp from './workbench/WorkbenchApp';

type AppMode = 'workbench' | 'audit';
type ActiveTab = 'overview' | 'findings' | 'ux_decisions' | 'code' | 'checklist';

const TRIAGE_STORAGE_KEY = 'guangyingyun-audit-triage-v2';
const DECISIONS_STORAGE_KEY = 'guangyingyun-audit-decisions-v1';

const TAB_TITLES: Record<ActiveTab, string> = {
  overview: '上线体检总览',
  findings: '全量问题库',
  ux_decisions: '路由、动线与入口决策台',
  code: '同步本地源码浏览器',
  checklist: '上线清零核销清单',
};

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [appMode, setAppMode] = useState<AppMode>('workbench');
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [repoMeta, setRepoMeta] = useState<RepoMeta | null>(null);

  // Findings filters
  const [dimensionFilter, setDimensionFilter] = useState<AuditDimension | 'all'>('all');
  const [severityFilter, setSeverityFilter] = useState<Severity | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<TriageStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>('SEC-01');

  // Code viewer target
  const [codeJumpTarget, setCodeJumpTarget] = useState<CodeJumpTarget | null>(null);

  // Persistent triage & owner decision stores
  const [triage, setTriage] = useState<Record<string, TriageRecord>>(() =>
    loadJsonStorage<Record<string, TriageRecord>>(TRIAGE_STORAGE_KEY, {}),
  );
  const [decisions, setDecisions] = useState<Record<string, DecisionRecord>>(() =>
    loadJsonStorage<Record<string, DecisionRecord>>(DECISIONS_STORAGE_KEY, {}),
  );

  // Export modal & toast
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/repo/meta')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RepoMeta | null) => {
        if (data) setRepoMeta(data);
      })
      .catch(() => {
        /* fallback metadata handled in views */
      });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(TRIAGE_STORAGE_KEY, JSON.stringify(triage));
    } catch {
      /* ignore storage quota errors */
    }
  }, [triage]);

  useEffect(() => {
    try {
      localStorage.setItem(DECISIONS_STORAGE_KEY, JSON.stringify(decisions));
    } catch {
      /* ignore storage quota errors */
    }
  }, [decisions]);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2600);
  };

  const updateTriage = (id: string, patch: Partial<TriageRecord>) => {
    setTriage((prev) => {
      const curr = prev[id] ?? { status: 'open' as TriageStatus, note: '', updatedAt: '' };
      return {
        ...prev,
        [id]: {
          ...curr,
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  };

  const toggleResolved = (id: string) => {
    const curr = triage[id]?.status ?? 'open';
    const next: TriageStatus = curr === 'resolved' ? 'open' : 'resolved';
    updateTriage(id, { status: next });
    notify(next === 'resolved' ? `已核销 ${id}` : `已重新打开 ${id}`);
  };

  const updateDecision = (id: string, patch: Partial<DecisionRecord>) => {
    setDecisions((prev) => {
      const curr = prev[id] ?? { decision: 'pending', note: '', updatedAt: '' };
      return {
        ...prev,
        [id]: {
          ...curr,
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  };

  const handleDrillToFindings = (opts: {
    dimension?: AuditDimension | 'all';
    severity?: Severity | 'all';
    findingId?: string;
  }) => {
    if (opts.dimension !== undefined) setDimensionFilter(opts.dimension);
    else if (opts.findingId) setDimensionFilter('all');
    if (opts.severity !== undefined) setSeverityFilter(opts.severity);
    else if (opts.findingId) setSeverityFilter('all');
    if (opts.findingId) {
      setStatusFilter('all');
      setSearchQuery('');
      setSelectedFindingId(opts.findingId);
    }
    setActiveTab('findings');
    setMobileNavOpen(false);
  };

  const handleJumpToCode = (target: CodeJumpTarget) => {
    setCodeJumpTarget({ ...target });
    setActiveTab('code');
    setMobileNavOpen(false);
  };

  const resetFilters = () => {
    setDimensionFilter('all');
    setSeverityFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  const p0Total = AUDIT_FINDINGS.filter((f) => f.severity === 'P0').length;
  const p0Open = AUDIT_FINDINGS.filter((f) => {
    if (f.severity !== 'P0') return false;
    const st = triage[f.id]?.status ?? 'open';
    return st !== 'resolved' && st !== 'accepted';
  }).length;
  const decidedCount = DECISION_ITEMS.filter(
    (d) => (decisions[d.id]?.decision ?? 'pending') !== 'pending',
  ).length;

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: typeof LayoutDashboard;
    meta?: string;
  }[] = [
    { id: 'overview', label: '上线体检总览', icon: LayoutDashboard },
    { id: 'findings', label: '全量问题库', icon: ShieldAlert, meta: `${AUDIT_FINDINGS.length}` },
    {
      id: 'ux_decisions',
      label: '路由与入口决策',
      icon: GitBranch,
      meta: `${decidedCount}/${DECISION_ITEMS.length}`,
    },
    { id: 'code', label: '同步本地源码', icon: Code2 },
    { id: 'checklist', label: '上线清零清单', icon: CheckSquare },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-14 px-5 border-b border-slate-200 flex items-center justify-between shrink-0">
        <span className="text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
          光影云 · 商业化审计台
        </span>
        <button
          type="button"
          aria-label="关闭侧栏"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="主导航">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white font-medium'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.meta && (
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 ${
                    active ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {item.meta}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* P0 Go-Live Progress Summary in Sidebar Footer */}
      <div className="p-4 border-t border-slate-200 space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-medium text-slate-700">B2B 邀请制 P0 清零</span>
          <span className="font-mono tabular-nums font-semibold text-slate-900">
            {p0Total - p0Open}/{p0Total}
          </span>
        </div>
        <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#16A34A] transition-transform duration-200 origin-left"
            style={{ transform: `scaleX(${(p0Total - p0Open) / Math.max(1, p0Total)})` }}
          />
        </div>
        <div className="text-[11px] text-slate-500 font-mono truncate">
          同步基线：{repoMeta?.shortSha ?? 'dc7f57f'}
        </div>
      </div>
    </div>
  );

  if (appMode === 'workbench') {
    return <WorkbenchApp onSwitchToAudit={() => setAppMode('audit')} />;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="w-[264px] bg-white border-r border-slate-200 h-full">
            {sidebarContent}
          </div>
          <button
            type="button"
            aria-label="关闭遮罩"
            onClick={() => setMobileNavOpen(false)}
            className="flex-1 bg-slate-900/35"
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, Dual-Mode Switch + Export CTA on right */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="打开导航"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <nav aria-label="面包屑" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-600 whitespace-nowrap shrink-0">光影云 AI-saas</span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-950 truncate">{TAB_TITLES[activeTab]}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setAppMode('workbench')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F0F24] bg-[#EBF9F3] border border-[#36B285]/40 rounded-lg hover:bg-[#DCF5EA] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#228561]" />
              打开光影云实机预览
            </button>
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              导出审查报告
            </button>
          </div>
        </header>

        {/* Active Viewport */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1560px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              meta={repoMeta}
              findings={AUDIT_FINDINGS}
              triage={triage}
              decisionItems={DECISION_ITEMS}
              decisions={decisions}
              strengths={VERIFIED_STRENGTHS}
              onDrillToFindings={handleDrillToFindings}
              onOpenDecisions={() => setActiveTab('ux_decisions')}
              onJumpToCode={handleJumpToCode}
            />
          )}

          {activeTab === 'findings' && (
            <FindingsView
              findings={AUDIT_FINDINGS}
              triage={triage}
              dimensionFilter={dimensionFilter}
              severityFilter={severityFilter}
              statusFilter={statusFilter}
              searchQuery={searchQuery}
              selectedId={selectedFindingId}
              onDimensionChange={setDimensionFilter}
              onSeverityChange={setSeverityFilter}
              onStatusChange={setStatusFilter}
              onSearchChange={setSearchQuery}
              onSelectFinding={setSelectedFindingId}
              onUpdateTriage={updateTriage}
              onResetFilters={resetFilters}
              onJumpToCode={handleJumpToCode}
            />
          )}

          {activeTab === 'ux_decisions' && (
            <UxRouteDecisionView
              decisionItems={DECISION_ITEMS}
              decisions={decisions}
              routes={ROUTE_AUDIT_ROWS}
              journeys={USER_JOURNEYS}
              onUpdateDecision={updateDecision}
              onJumpToCode={handleJumpToCode}
              onJumpToFinding={(fid) => handleDrillToFindings({ findingId: fid })}
            />
          )}

          {activeTab === 'code' && (
            <CodeViewerView
              findings={AUDIT_FINDINGS}
              jumpTarget={codeJumpTarget}
              onJumpToFinding={(fid) => handleDrillToFindings({ findingId: fid })}
            />
          )}

          {activeTab === 'checklist' && (
            <ChecklistView
              findings={AUDIT_FINDINGS}
              triage={triage}
              onToggleResolved={toggleResolved}
              onJumpToFinding={(fid) => handleDrillToFindings({ findingId: fid })}
              onJumpToCode={handleJumpToCode}
            />
          )}
        </main>
      </div>

      {/* Export Modal */}
      <ExportModal
        open={exportOpen}
        meta={repoMeta}
        allFindings={AUDIT_FINDINGS}
        triage={triage}
        decisionItems={DECISION_ITEMS}
        decisions={decisions}
        routes={ROUTE_AUDIT_ROWS}
        strengths={VERIFIED_STRENGTHS}
        onClose={() => setExportOpen(false)}
        onNotify={notify}
      />

      {/* Quiet Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg flex items-center gap-2"
        >
          <ListChecks className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
