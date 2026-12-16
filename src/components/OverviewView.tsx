import { ArrowUpRight, CheckCircle2, Code2, ShieldAlert } from 'lucide-react';
import {
  AuditDimension,
  AuditFinding,
  CodeJumpTarget,
  DecisionItem,
  DecisionRecord,
  RepoMeta,
  Severity,
  TriageRecord,
  VerifiedStrength,
} from '../types/audit';
import {
  DIMENSION_META,
  DIMENSION_ORDER,
  SEVERITY_LABELS,
  TRIAGE_LABELS,
} from '../data/auditMeta';

interface OverviewViewProps {
  meta: RepoMeta | null;
  findings: AuditFinding[];
  triage: Record<string, TriageRecord>;
  decisionItems: DecisionItem[];
  decisions: Record<string, DecisionRecord>;
  strengths: VerifiedStrength[];
  onDrillToFindings: (filter: { dimension?: AuditDimension | 'all'; severity?: Severity | 'all'; findingId?: string }) => void;
  onOpenDecisions: () => void;
  onJumpToCode: (target: CodeJumpTarget) => void;
}

export default function OverviewView({
  meta,
  findings,
  triage,
  decisionItems,
  decisions,
  strengths,
  onDrillToFindings,
  onOpenDecisions,
  onJumpToCode,
}: OverviewViewProps) {
  const isClosed = (id: string) => {
    const st = triage[id]?.status ?? 'open';
    return st === 'resolved' || st === 'accepted';
  };

  const p0Findings = findings.filter((f) => f.severity === 'P0');
  const p0Open = p0Findings.filter((f) => !isClosed(f.id));
  const p1Open = findings.filter((f) => f.severity === 'P1' && !isClosed(f.id));
  const recalibrated = findings.filter((f) => f.originalSeverity && f.originalSeverity !== f.severity);
  const decidedCount = decisionItems.filter((d) => (decisions[d.id]?.decision ?? 'pending') !== 'pending').length;
  const closedTotal = findings.filter((f) => isClosed(f.id)).length;

  return (
    <div className="space-y-8">
      {/* Executive Go-Live Verdict */}
      <section className="bg-white border border-slate-300/90 rounded-xl p-6 lg:p-7 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-6">
          <div className="space-y-2.5 max-w-4xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-700">
              <span>商业定位：B2B 邀请制 · 主攻 DP 代运营与多品牌投流机构</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="font-mono text-slate-900">基线提交 {meta?.shortSha ?? 'dc7f57f'}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>已核验与线上站一致</span>
            </div>
            <h1 className="text-2xl lg:text-[26px] font-semibold tracking-tight text-slate-950 text-balance leading-snug">
              {p0Open.length === 0
                ? 'DP 机构商业化上线 P0 阻塞项已全部清零，可进入签发流程'
                : `按已对齐的商业终态重算：当前共有 ${p0Open.length} 项 P0 上线阻塞待清零`}
            </h1>
            <p className="text-sm text-slate-700 leading-relaxed">
              {meta?.subject ? `最新提交：${meta.subject}。` : ''}
              已按四项商业化共识重算全量定级：将「积分制余额账本 + 自有 API 双轨架构（BIZ-01）」与「DP 批量下载防 OOM（DB-03）」纳入 P0 阻塞，并将配音明确归入二期（V2）不阻塞首发。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onDrillToFindings({ severity: 'P0' })}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#B91C1C] rounded-lg hover:bg-[#991B1B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4" />
              直达 {p0Open.length} 项 P0 阻塞
            </button>
            <button
              type="button"
              onClick={onOpenDecisions}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              入口逐项拍板（{decidedCount}/{decisionItems.length}）
            </button>
          </div>
        </div>

        {/* Locked-in 4 Commercial Pillars */}
        <div className="mt-5 pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3">
            <div className="font-medium text-slate-600">1. 目标客群</div>
            <div className="mt-1 text-sm font-semibold text-slate-950">DP 代运营 / 多品牌投流机构</div>
            <div className="mt-0.5 text-slate-700">重多客户隔离、分权协同与批量产片</div>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3">
            <div className="font-medium text-slate-600">2. 收费与算力双轨</div>
            <div className="mt-1 text-sm font-semibold text-slate-950">平台 API 积分制 + 自有 API 软件费</div>
            <div className="mt-0.5 text-slate-700">全链路调模型分档扣分，失败自动退分</div>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3">
            <div className="font-medium text-slate-600">3. 功能边界与视觉</div>
            <div className="mt-1 text-sm font-semibold text-slate-950">极光新版统一全链路与垂直能力</div>
            <div className="mt-0.5 text-slate-700">弱化提示词 · 选 SKU + 大白话出片</div>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3">
            <div className="font-medium text-slate-600">4. 首发成片底线</div>
            <div className="mt-1 text-sm font-semibold text-slate-950">V1 无声视频 + SRT 进剪映精剪</div>
            <div className="mt-0.5 text-slate-700">Seed Audio 1.5 配音划归二期（V2）</div>
          </div>
        </div>

        {/* 4-column metric strip separated by hairline divider */}
        <div className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <div className="text-xs font-medium text-slate-700">P0 上线阻塞（未闭环 / 总计）</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-3xl font-bold font-mono tabular-nums text-[#B91C1C]">
                {p0Open.length}
              </span>
              <span className="text-sm font-mono tabular-nums text-slate-600">/ {p0Findings.length}</span>
            </div>
            <div className="mt-1 text-xs text-slate-600">含积分/BYOK 双轨、防 OOM、无门禁注册</div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700">P1 高危与灰度必改（未闭环）</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-3xl font-bold font-mono tabular-nums text-[#B45309]">
                {p1Open.length}
              </span>
              <span className="text-sm font-mono tabular-nums text-slate-600">
                / {findings.filter((f) => f.severity === 'P1').length}
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-600">含 {recalibrated.length} 项结合商业终态动态重定级</div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700">待共议入口与旧页拍板进度</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-3xl font-bold font-mono tabular-nums text-slate-950">
                {decidedCount}
              </span>
              <span className="text-sm font-mono tabular-nums text-slate-600">/ {decisionItems.length}</span>
            </div>
            <div className="mt-1 text-xs text-slate-600">6 处占位（含 V2 配音）· 18 条旧页升级</div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700">全量问题核销率</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-3xl font-bold font-mono tabular-nums text-[#15803D]">
                {Math.round((closedTotal / Math.max(1, findings.length)) * 100)}%
              </span>
              <span className="text-sm font-mono tabular-nums text-slate-600">
                ({closedTotal}/{findings.length})
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-600">
              {meta
                ? `Java ${meta.stats.backendJavaFiles} 类 · 前端 ${meta.stats.frontendSrcFiles} 文件`
                : '同步源码已就绪'}
            </div>
          </div>
        </div>
      </section>

      {/* Priority P0 Blockers Table — Elevated above recalibration for immediate desktop scanning */}
      <section className="bg-white border border-red-200/90 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="px-6 py-4 border-b border-red-200/80 bg-[#FEF2F2]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-950">
              B2B 商业化上线前必须清零的 P0 阻塞项（{p0Open.length} 项待闭环 / 共 {p0Findings.length} 项）
            </h2>
            <p className="text-xs text-slate-700 mt-0.5">
              点击任意条目展开完整代码实证与验收标准，或直接跳转本地同步源码精确行号
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDrillToFindings({ severity: 'P0' })}
            className="text-xs font-semibold text-[#1D4ED8] hover:text-blue-900 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
          >
            在问题库中筛选全部 P0 →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                <th className="py-3 px-6 w-28">编号</th>
                <th className="py-3 px-4 w-36">所属维度</th>
                <th className="py-3 px-4">阻塞问题描述与商业影响</th>
                <th className="py-3 px-4 w-28">核销状态</th>
                <th className="py-3 px-6 w-40 text-right">精准定位</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {p0Findings.map((f) => {
                const st = triage[f.id]?.status ?? 'open';
                const closed = st === 'resolved' || st === 'accepted';
                const primaryLoc = f.locations[0];
                return (
                  <tr
                    key={f.id}
                    className={`transition-colors ${
                      closed ? 'bg-white hover:bg-slate-50' : 'bg-white hover:bg-[#FEF2F2]/60'
                    }`}
                  >
                    <td className="py-4 px-6 font-mono text-xs font-bold text-[#B91C1C] whitespace-nowrap align-top">
                      {f.id}
                    </td>
                    <td className="py-4 px-4 text-xs font-medium text-slate-700 whitespace-nowrap align-top">
                      {DIMENSION_META[f.dimension].shortLabel}
                    </td>
                    <td className="py-4 px-4 align-top">
                      <button
                        type="button"
                        onClick={() => onDrillToFindings({ findingId: f.id })}
                        className="text-left text-[15px] font-semibold text-slate-950 hover:text-[#1D4ED8] transition-colors cursor-pointer leading-snug"
                      >
                        {f.title}
                      </button>
                      <div className="mt-1 text-xs text-slate-700 leading-relaxed max-w-4xl">
                        {f.summary}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-xs whitespace-nowrap align-top">
                      <span
                        className={
                          st === 'resolved'
                            ? 'text-[#15803D] font-semibold'
                            : st === 'in_progress'
                              ? 'text-[#1D4ED8] font-semibold'
                              : 'text-[#B91C1C] font-semibold'
                        }
                      >
                        {TRIAGE_LABELS[st]}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-right whitespace-nowrap align-top">
                      {primaryLoc && (
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToCode({
                              path: primaryLoc.path,
                              lineStart: primaryLoc.lineStart,
                              lineEnd: primaryLoc.lineEnd,
                              findingId: f.id,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                        >
                          <Code2 className="w-3.5 h-3.5" />
                          源码 :{primaryLoc.lineStart}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* B2B Recalibration Transparency Panel */}
      <section className="bg-white border border-slate-300/90 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-950">按「DP 机构双轨商业化终态」动态定级说明</h2>
            <p className="text-xs text-slate-700 mt-0.5">
              既不套用公网百万并发标准误伤节奏，也不放过 DP 机构批量产片的高危瓶颈（含上调与下调项）
            </p>
          </div>
          <span className="text-xs font-mono font-medium tabular-nums text-slate-700 whitespace-nowrap shrink-0">
            共动态调整 {recalibrated.length} 项定级
          </span>
        </div>
        <div className="divide-y divide-slate-200">
          {recalibrated.map((item) => (
            <div
              key={item.id}
              className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-slate-950">{item.id}</span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="font-mono text-slate-600 line-through">{item.originalSeverity}</span>
                  <span className="text-slate-500">→</span>
                  <span className={`font-semibold ${item.severity === 'P0' ? 'text-[#B91C1C]' : 'text-[#B45309]'}`}>
                    {SEVERITY_LABELS[item.severity]}
                  </span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="text-slate-700">{DIMENSION_META[item.dimension].shortLabel}</span>
                </div>
                <div className="text-sm font-semibold text-slate-950">{item.title}</div>
                <p className="text-xs text-slate-700 leading-relaxed">{item.recalibrationNote}</p>
              </div>
              <button
                type="button"
                onClick={() => onDrillToFindings({ findingId: item.id })}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:text-blue-900 whitespace-nowrap shrink-0 self-start md:self-center cursor-pointer"
              >
                查看详情
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 6-Dimension Breakdown Grid */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="pb-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">六大商业化审查维度风险矩阵</h2>
          <p className="text-xs text-slate-500 mt-0.5">点击任意维度卡片直接切入该维度的源码级问题清单</p>
        </div>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {DIMENSION_ORDER.map((dim) => {
            const list = findings.filter((f) => f.dimension === dim);
            const cP0 = list.filter((f) => f.severity === 'P0').length;
            const cP1 = list.filter((f) => f.severity === 'P1').length;
            const cP2 = list.filter((f) => f.severity === 'P2').length;
            const metaInfo = DIMENSION_META[dim];
            return (
              <button
                key={dim}
                type="button"
                onClick={() => onDrillToFindings({ dimension: dim })}
                className="text-left p-4 rounded-lg border border-slate-200 hover:border-slate-400 hover:bg-slate-50/70 transition-colors cursor-pointer flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{metaInfo.label}</span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                      {list.length} 项
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">{metaInfo.description}</p>
                </div>
                <div className="pt-2.5 border-t border-slate-100 flex items-center gap-3 text-xs font-mono tabular-nums">
                  <span className={cP0 > 0 ? 'text-[#DC2626] font-semibold' : 'text-slate-400'}>
                    P0: {cP0}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className={cP1 > 0 ? 'text-[#D97706] font-medium' : 'text-slate-400'}>
                    P1: {cP1}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-[#2563EB]">P2: {cP2}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Two-Column Bottom Row: Verified Strengths + Synced Codebase Profile */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-stretch">
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-6">
          <div className="pb-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">已验证的高质量工程实践（客观保留亮点）</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              审查拒绝唯负面论：以下项目既有基础在商业化演进中应重点保持
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {strengths.map((st) => (
              <div key={st.id} className="py-3.5 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                    <span>{st.title}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed pl-6">{st.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToCode({ path: st.sourceFile, lineStart: st.line })}
                  className="text-xs font-mono text-slate-500 hover:text-[#2563EB] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  看源码 :{st.line}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="pb-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">本地同步源码体量画像</h2>
              <p className="text-xs text-slate-500 mt-0.5">实时统计自本地目录 ai-saas-source/</p>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">后端主线 Java 类</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {meta?.stats.backendJavaFiles ?? 57} 个 · {(meta?.stats.backendJavaLines ?? 9651).toLocaleString()} 行
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">后端自动化测试类</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {meta?.stats.backendTestFiles ?? 32} 个
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">Flyway SQL 迁移脚本</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  V1 – V{meta?.stats.migrationFiles ?? 24}（{meta?.stats.migrationFiles ?? 24} 个）
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">前端 React/TS/CSS 源码</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {meta?.stats.frontendSrcFiles ?? 128} 个 · {(meta?.stats.frontendSrcLines ?? 56245).toLocaleString()} 行
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">Playwright E2E 套件</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {meta?.stats.frontendTestFiles ?? 17} 个
                </dd>
              </div>
            </dl>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
            <div className="font-medium text-slate-700">已按要求剥离的历史冗余目录：</div>
            <div className="font-mono leading-relaxed">
              {(meta?.excludedLegacy ?? ['xinliu/', 'production-workbench/', '电商生产台.html', 'shangzhen-*.png']).join(' · ')}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
