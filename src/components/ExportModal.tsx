import { useMemo, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import {
  AuditFinding,
  DecisionItem,
  DecisionRecord,
  RepoMeta,
  RouteAuditRow,
  TriageRecord,
  VerifiedStrength,
} from '../types/audit';
import { buildMarkdownReport, downloadTextFile } from '../utils/exportReport';

interface ExportModalProps {
  open: boolean;
  meta: RepoMeta | null;
  allFindings: AuditFinding[];
  triage: Record<string, TriageRecord>;
  decisionItems: DecisionItem[];
  decisions: Record<string, DecisionRecord>;
  routes: RouteAuditRow[];
  strengths: VerifiedStrength[];
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export default function ExportModal({
  open,
  meta,
  allFindings,
  triage,
  decisionItems,
  decisions,
  routes,
  strengths,
  onClose,
  onNotify,
}: ExportModalProps) {
  const [scope, setScope] = useState<'all' | 'p0_only' | 'open_only'>('all');
  const [format, setFormat] = useState<'markdown' | 'json'>('markdown');
  const [copied, setCopied] = useState(false);

  const scopedFindings = useMemo(() => {
    if (scope === 'p0_only') return allFindings.filter((f) => f.severity === 'P0');
    if (scope === 'open_only') {
      return allFindings.filter((f) => {
        const st = triage[f.id]?.status ?? 'open';
        return st !== 'resolved' && st !== 'accepted';
      });
    }
    return allFindings;
  }, [allFindings, scope, triage]);

  const scopeLabel =
    scope === 'all'
      ? '全量 B2B 重新定级问题'
      : scope === 'p0_only'
        ? '仅 P0 上线阻塞项'
        : '仅未闭环问题';

  const previewText = useMemo(() => {
    if (format === 'json') {
      return JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          positioning: 'B2B 邀请制交付',
          commit: meta?.shortSha ?? 'dc7f57f',
          scope: scopeLabel,
          findings: scopedFindings.map((f) => ({
            ...f,
            triage: triage[f.id] ?? { status: 'open', note: '' },
          })),
          ownerDecisions: decisionItems.map((item) => ({
            ...item,
            ownerRecord: decisions[item.id] ?? { decision: 'pending', note: '' },
          })),
        },
        null,
        2,
      );
    }
    return buildMarkdownReport({
      meta,
      findings: scopedFindings,
      triage,
      decisionItems,
      decisions,
      routes,
      strengths,
      scopeLabel,
    });
  }, [format, meta, scopedFindings, triage, decisionItems, decisions, routes, strengths, scopeLabel]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(previewText);
      setCopied(true);
      onNotify('审查报告内容已复制到剪贴板');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('复制失败，请使用下载按钮保存文件');
    }
  };

  const handleDownload = () => {
    const sha = meta?.shortSha ?? 'dc7f57f';
    const ext = format === 'markdown' ? 'md' : 'json';
    const mime = format === 'markdown' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8';
    downloadTextFile(`guangyingyun-b2b-audit-${sha}.${ext}`, previewText, mime);
    onNotify(`已下载 guangyingyun-b2b-audit-${sha}.${ext}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[86vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="export-modal-title" className="text-base font-semibold text-slate-900">
              导出 B2B 商业化审查与决策报告
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              包含最新提交 {meta?.shortSha ?? 'dc7f57f'} 重新定级结果、核销进度、评审备注与 24 项入口拍板记录
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭导出窗口"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
            {(
              [
                ['all', `全量（${allFindings.length}）`],
                ['p0_only', '仅 P0 阻塞'],
                ['open_only', '仅未闭环'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setScope(k)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scope === k ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
            <button
              type="button"
              onClick={() => setFormat('markdown')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                format === 'markdown' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Markdown (.md)
            </button>
            <button
              type="button"
              onClick={() => setFormat('json')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                format === 'json' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              结构化 JSON (.json)
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-6 bg-slate-950 text-slate-100">
          <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
            {previewText}
          </pre>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-white flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? '已复制' : '复制全文'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            下载 {format === 'markdown' ? 'Markdown' : 'JSON'} 文件
          </button>
        </div>
      </div>
    </div>
  );
}
