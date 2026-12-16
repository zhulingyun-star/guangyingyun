import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  FileCode2,
  Folder,
  FolderOpen,
  Search,
  X,
} from 'lucide-react';
import { AuditFinding, CodeJumpTarget, RepoTreeNode } from '../types/audit';

interface CodeViewerViewProps {
  findings: AuditFinding[];
  jumpTarget: CodeJumpTarget | null;
  onJumpToFinding: (findingId: string) => void;
}

interface LoadedFile {
  path: string;
  language: string;
  lineCount: number;
  content: string;
}

function flattenFiles(nodes: RepoTreeNode[]): RepoTreeNode[] {
  const out: RepoTreeNode[] = [];
  for (const node of nodes) {
    if (node.type === 'file') out.push(node);
    else if (node.children) out.push(...flattenFiles(node.children));
  }
  return out;
}

export default function CodeViewerView({
  findings,
  jumpTarget,
  onJumpToFinding,
}: CodeViewerViewProps) {
  const [tree, setTree] = useState<RepoTreeNode[]>([]);
  const [treeLoading, setTreeLoading] = useState(true);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [treeSearch, setTreeSearch] = useState('');
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({
    backend: true,
    'backend/src': true,
    'backend/src/main': true,
    'backend/src/main/java': true,
    'backend/src/main/java/com': true,
    'backend/src/main/java/com/shangzhen': true,
    'backend/src/main/java/com/shangzhen/workbench': true,
    fronted: true,
    'fronted/src': true,
    'fronted/src/pages': true,
    deploy: true,
  });

  const [activePath, setActivePath] = useState<string>(
    jumpTarget?.path ?? 'backend/src/main/java/com/shangzhen/workbench/RegisterService.java',
  );
  const [highlightRange, setHighlightRange] = useState<{ start: number; end: number } | null>(
    jumpTarget
      ? { start: jumpTarget.lineStart, end: jumpTarget.lineEnd ?? jumpTarget.lineStart }
      : { start: 21, end: 38 },
  );
  const [fileData, setFileData] = useState<LoadedFile | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [codeSearch, setCodeSearch] = useState('');

  const lineRefs = useRef<Record<number, HTMLTableRowElement | null>>({});

  // Index findings by file path
  const findingsByFile = useMemo(() => {
    const map = new Map<string, AuditFinding[]>();
    for (const f of findings) {
      for (const loc of f.locations) {
        const list = map.get(loc.path) ?? [];
        if (!list.some((item) => item.id === f.id)) {
          list.push(f);
          map.set(loc.path, list);
        }
      }
    }
    return map;
  }, [findings]);

  // Fetch directory tree once
  useEffect(() => {
    let cancelled = false;
    setTreeLoading(true);
    fetch('/api/repo/tree')
      .then((res) => {
        if (!res.ok) throw new Error('无法读取本地源码目录树');
        return res.json();
      })
      .then((data: { tree: RepoTreeNode[] }) => {
        if (!cancelled) {
          setTree(data.tree ?? []);
          setTreeError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) setTreeError(err.message);
      })
      .finally(() => {
        if (!cancelled) setTreeLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // React to incoming jumpTarget changes
  useEffect(() => {
    if (!jumpTarget) return;
    setActivePath(jumpTarget.path);
    setHighlightRange({
      start: jumpTarget.lineStart,
      end: jumpTarget.lineEnd ?? jumpTarget.lineStart,
    });
    // Auto-expand ancestor folders
    const parts = jumpTarget.path.split('/');
    setExpandedDirs((prev) => {
      const next = { ...prev };
      let acc = '';
      for (let i = 0; i < parts.length - 1; i++) {
        acc = acc ? `${acc}/${parts[i]}` : parts[i];
        next[acc] = true;
      }
      return next;
    });
  }, [jumpTarget]);

  // Fetch active file content
  useEffect(() => {
    if (!activePath) return;
    let cancelled = false;
    setFileLoading(true);
    setFileError(null);
    fetch(`/api/repo/file?path=${encodeURIComponent(activePath)}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || '读取文件失败');
        return body as LoadedFile;
      })
      .then((data) => {
        if (!cancelled) setFileData(data);
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setFileError(err.message);
          setFileData(null);
        }
      })
      .finally(() => {
        if (!cancelled) setFileLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activePath]);

  // Scroll highlighted line into view after file loads
  useEffect(() => {
    if (!fileData || !highlightRange) return;
    const targetEl = lineRefs.current[highlightRange.start];
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [fileData, highlightRange]);

  const allFiles = useMemo(() => flattenFiles(tree), [tree]);
  const searchedFiles = useMemo(() => {
    const q = treeSearch.trim().toLowerCase();
    if (!q) return [];
    return allFiles.filter((f) => f.path.toLowerCase().includes(q)).slice(0, 80);
  }, [allFiles, treeSearch]);

  const fileFindings = findingsByFile.get(activePath) ?? [];
  const lines = useMemo(() => (fileData ? fileData.content.split('\n') : []), [fileData]);
  const codeQuery = codeSearch.trim().toLowerCase();

  const toggleDir = (dirPath: string) => {
    setExpandedDirs((prev) => ({ ...prev, [dirPath]: !prev[dirPath] }));
  };

  const renderTree = (nodes: RepoTreeNode[], depth = 0) =>
    nodes.map((node) => {
      if (node.type === 'dir') {
        const isOpen = !!expandedDirs[node.path];
        return (
          <div key={node.path}>
            <button
              type="button"
              onClick={() => toggleDir(node.path)}
              style={{ paddingLeft: `${depth * 14 + 10}px` }}
              className="w-full flex items-center gap-1.5 py-1.5 pr-3 text-left text-xs text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {isOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
              {isOpen ? (
                <FolderOpen className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              ) : (
                <Folder className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
              <span className="truncate font-medium">{node.name}</span>
            </button>
            {isOpen && node.children && renderTree(node.children, depth + 1)}
          </div>
        );
      }

      const active = activePath === node.path;
      const related = findingsByFile.get(node.path);
      return (
        <button
          key={node.path}
          type="button"
          onClick={() => {
            setActivePath(node.path);
            setHighlightRange(null);
          }}
          style={{ paddingLeft: `${depth * 14 + 26}px` }}
          className={`w-full flex items-center justify-between gap-2 py-1.5 pr-3 text-left text-xs transition-colors cursor-pointer ${
            active ? 'bg-slate-900 text-white font-medium' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <FileCode2
              className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-slate-300' : 'text-slate-400'}`}
            />
            <span className="truncate font-mono">{node.name}</span>
          </span>
          {related && related.length > 0 && (
            <span
              className={`font-mono text-[11px] tabular-nums shrink-0 ${
                active ? 'text-amber-300' : 'text-[#DC2626] font-semibold'
              }`}
            >
              {related.length}项
            </span>
          )}
        </button>
      );
    });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-h-[76vh]">
      {/* Left Local File Tree */}
      <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden max-h-[80vh]">
        <div className="p-3 border-b border-slate-200 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900">本地同步源码（ai-saas-source）</span>
            <span className="font-mono tabular-nums text-slate-400">{allFiles.length} 文件</span>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={treeSearch}
              onChange={(e) => setTreeSearch(e.target.value)}
              placeholder="筛选文件名或路径..."
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-slate-400"
            />
            {treeSearch && (
              <button
                type="button"
                aria-label="清空文件搜索"
                onClick={() => setTreeSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-1">
          {treeLoading ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-5 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : treeError ? (
            <div className="p-4 text-xs text-[#DC2626] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{treeError}</span>
            </div>
          ) : treeSearch.trim() ? (
            searchedFiles.length === 0 ? (
              <div className="p-4 text-xs text-slate-500 text-center">未找到匹配文件</div>
            ) : (
              <div>
                {searchedFiles.map((f) => {
                  const active = activePath === f.path;
                  const related = findingsByFile.get(f.path);
                  return (
                    <button
                      key={f.path}
                      type="button"
                      onClick={() => {
                        setActivePath(f.path);
                        setHighlightRange(null);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs border-b border-slate-100 transition-colors cursor-pointer ${
                        active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-medium truncate">{f.name}</span>
                        {related && (
                          <span className={`font-mono shrink-0 ${active ? 'text-amber-300' : 'text-[#DC2626]'}`}>
                            {related.length}项
                          </span>
                        )}
                      </div>
                      <div className={`font-mono text-[11px] truncate mt-0.5 ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                        {f.path}
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            renderTree(tree)
          )}
        </div>
      </aside>

      {/* Right Live Code Pane */}
      <section className="lg:col-span-8 xl:col-span-9 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden max-h-[80vh]">
        {/* File Header */}
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50">
          <div className="min-w-0">
            <div className="font-mono text-xs font-semibold text-slate-900 truncate">{activePath}</div>
            <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
              <span>{fileData?.language ?? 'text'}</span>
              <span aria-hidden="true">·</span>
              <span>{fileData?.lineCount ?? 0} 行</span>
              {highlightRange && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#2563EB] font-medium">
                    当前定位 L{highlightRange.start}
                    {highlightRange.end > highlightRange.start ? `-L${highlightRange.end}` : ''}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="relative w-full sm:w-56 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={codeSearch}
              onChange={(e) => setCodeSearch(e.target.value)}
              placeholder="文件内查找关键词..."
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
            />
            {codeSearch && (
              <button
                type="button"
                aria-label="清空文件内查找"
                onClick={() => setCodeSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Linked Findings Banner for Current File */}
        {fileFindings.length > 0 && (
          <div className="px-4 py-2.5 border-b border-slate-200 bg-amber-50/50 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-700">
              当前文件关联 {fileFindings.length} 项审查发现（点击定位高亮行或切回实证详情）：
            </div>
            <div className="space-y-1">
              {fileFindings.map((f) => {
                const loc = f.locations.find((l) => l.path === activePath);
                return (
                  <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        if (loc) {
                          setHighlightRange({ start: loc.lineStart, end: loc.lineEnd ?? loc.lineStart });
                        }
                      }}
                      className="text-left text-slate-800 hover:text-[#2563EB] truncate cursor-pointer"
                    >
                      <span
                        className={`font-mono font-semibold mr-1.5 ${
                          f.severity === 'P0' ? 'text-[#DC2626]' : f.severity === 'P1' ? 'text-[#D97706]' : 'text-[#2563EB]'
                        }`}
                      >
                        [{f.id} · {f.severity}]
                      </span>
                      {f.title}
                      {loc && (
                        <span className="ml-1.5 font-mono text-slate-500">
                          (L{loc.lineStart}{loc.lineEnd ? `-L${loc.lineEnd}` : ''})
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onJumpToFinding(f.id)}
                      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#2563EB] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      看修复方案
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Code Body */}
        <div className="flex-1 overflow-auto bg-white">
          {fileLoading ? (
            <div className="p-6 space-y-2.5">
              {Array.from({ length: 14 }).map((_, i) => (
                <div key={i} className="h-4 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : fileError ? (
            <div className="p-8 text-center space-y-2">
              <AlertCircle className="w-6 h-6 text-[#DC2626] mx-auto" />
              <p className="text-sm font-medium text-slate-900">{fileError}</p>
              <p className="text-xs text-slate-500">请在左侧目录树选择其他文本源码文件</p>
            </div>
          ) : (
            <table className="w-full border-collapse font-mono text-xs leading-6">
              <tbody>
                {lines.map((lineText, idx) => {
                  const lineNo = idx + 1;
                  const isHighlighted =
                    highlightRange !== null &&
                    lineNo >= highlightRange.start &&
                    lineNo <= highlightRange.end;
                  const isSearchMatch =
                    codeQuery.length > 0 && lineText.toLowerCase().includes(codeQuery);
                  return (
                    <tr
                      key={lineNo}
                      ref={(el) => {
                        lineRefs.current[lineNo] = el;
                      }}
                      className={
                        isHighlighted
                          ? 'bg-amber-100/70'
                          : isSearchMatch
                            ? 'bg-blue-50/80'
                            : 'hover:bg-slate-50'
                      }
                    >
                      <td className="select-none w-14 pr-3 pl-4 text-right text-slate-400 tabular-nums border-r border-slate-100 align-top">
                        {lineNo}
                      </td>
                      <td className="pl-4 pr-6 whitespace-pre text-slate-800">{lineText || ' '}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
