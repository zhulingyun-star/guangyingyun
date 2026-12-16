import {
  AuditFinding,
  DecisionItem,
  DecisionRecord,
  RepoMeta,
  RouteAuditRow,
  TriageRecord,
  VerifiedStrength,
} from '../types/audit';
import {
  DECISION_CATEGORY_LABELS,
  DIMENSION_META,
  OWNER_DECISION_META,
  PHASE_LABELS,
  ROUTE_HEALTH_META,
  SEVERITY_LABELS,
  TRIAGE_LABELS,
} from '../data/auditMeta';

export function buildMarkdownReport(params: {
  meta: RepoMeta | null;
  findings: AuditFinding[];
  triage: Record<string, TriageRecord>;
  decisionItems: DecisionItem[];
  decisions: Record<string, DecisionRecord>;
  routes: RouteAuditRow[];
  strengths: VerifiedStrength[];
  scopeLabel: string;
}): string {
  const { meta, findings, triage, decisionItems, decisions, routes, strengths, scopeLabel } = params;
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const p0Total = findings.filter((f) => f.severity === 'P0').length;
  const p0Open = findings.filter((f) => {
    if (f.severity !== 'P0') return false;
    const st = triage[f.id]?.status ?? 'open';
    return st !== 'resolved' && st !== 'accepted';
  }).length;

  const lines: string[] = [
    '# 光影云（AI-saas）B2B 邀请制商业化全面审查报告',
    '',
    `- **目标仓库**：${meta?.repoUrl ?? 'https://github.com/zhulingyun-star/AI-saas'}`,
    `- **商业定位**：B2B 邀请制交付（人工开通 / 邀请码，按团队服务，当前阶段不做在线支付充值）`,
    `- **审查基线提交**：\`${meta?.shortSha ?? 'dc7f57f'}\`（${meta?.subject ?? ''}）`,
    `- **本地同步目录**：\`${meta?.localDir ?? 'ai-saas-source'}/\`（纯光影云主线，已剥离 xinliu 及早期历史原型）`,
    `- **导出范围**：${scopeLabel}（共 ${findings.length} 条审查发现，${decisionItems.length} 项待共议入口/旧页）`,
    `- **生成时间**：${now} UTC`,
    `- **上线阻断判定**：${p0Open === 0 ? '所有 B2B P0 阻塞项已核销，具备上线签发条件' : `仍有 ${p0Open} / ${p0Total} 项 B2B P0 阻塞风险未清零，建议先完成修复再开放客户邀请`}`,
    '',
    '## 一、问题汇总（按 B2B 邀请制重新定级排序）',
    '',
    '| 编号 | 级别 | 维度 | 阶段 | 核销状态 | 标题 | 核心源码位置 |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
  ];

  const sevOrder = { P0: 0, P1: 1, P2: 2 };
  const sorted = [...findings].sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);

  for (const f of sorted) {
    const st = TRIAGE_LABELS[triage[f.id]?.status ?? 'open'];
    const loc = f.locations[0] ? `\`${f.locations[0].path}:${f.locations[0].lineStart}\`` : '-';
    const recal = f.originalSeverity ? `（原 ${f.originalSeverity}）` : '';
    lines.push(
      `| ${f.id} | ${SEVERITY_LABELS[f.severity]}${recal} | ${DIMENSION_META[f.dimension].shortLabel} | ${PHASE_LABELS[f.phase]} | ${st} | ${f.title} | ${loc} |`,
    );
  }

  lines.push('', '## 二、逐项深度审查明细', '');

  for (const f of sorted) {
    const rec = triage[f.id];
    const st = TRIAGE_LABELS[rec?.status ?? 'open'];
    lines.push(`### [${f.id}] ${f.title}`);
    lines.push('');
    lines.push(
      `- **严重级别**：${SEVERITY_LABELS[f.severity]} · **维度**：${DIMENSION_META[f.dimension].label} · **建议阶段**：${PHASE_LABELS[f.phase]} · **预估工时**：${f.effort} · **核销状态**：${st}`,
    );
    if (f.recalibrationNote) {
      lines.push(`- **B2B 重新定级说明**：${f.recalibrationNote}`);
    }
    if (rec?.note?.trim()) {
      lines.push(`- **评审备注**：${rec.note.trim()}`);
    }
    lines.push('- **源码定位**：');
    for (const loc of f.locations) {
      lines.push(
        `  - \`${loc.path}:${loc.lineStart}${loc.lineEnd ? `-${loc.lineEnd}` : ''}\` — ${loc.label}`,
      );
    }
    lines.push(`- **问题机理**：${f.mechanism}`);
    lines.push(`- **商业化影响**：${f.commercialImpact}`);
    lines.push('- **代码/配置实证**：');
    lines.push('```text');
    lines.push(f.evidenceSnippet);
    lines.push('```');
    lines.push('- **修复方案**：');
    f.remediationSteps.forEach((step, idx) => {
      lines.push(`  ${idx + 1}. ${step}`);
    });
    lines.push(`- **验收标准**：${f.acceptanceCriteria}`);
    lines.push('');
  }

  lines.push('## 三、未接入占位与 18 条旧版兼容页逐项决策记录（不擅自删除原则）', '');
  lines.push('| 编号 | 分类 | 入口路径 | 名称 | 您的拍板 | 顾问建议 | 备注 |');
  lines.push('| :--- | :--- | :--- | :--- | :--- | :--- | :--- |');
  for (const item of decisionItems) {
    const rec = decisions[item.id];
    const picked = OWNER_DECISION_META[rec?.decision ?? 'pending'].label;
    const adv = OWNER_DECISION_META[item.recommendation].shortLabel;
    lines.push(
      `| ${item.id} | ${DECISION_CATEGORY_LABELS[item.category]} | \`${item.entryPath}\` | ${item.name} | **${picked}** | ${adv} | ${rec?.note?.trim() || '—'} |`,
    );
  }

  lines.push('', '## 四、全量路由健康核查摘要', '');
  lines.push('| 路由路径 | 所属栏目 | 壳层类型 | 健康状态 | 源码位置 | 核查结论 |');
  lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
  for (const r of routes) {
    lines.push(
      `| \`${r.path}\` | ${r.section} | ${r.shellType} | ${ROUTE_HEALTH_META[r.health].label} | \`${r.sourceFile}:${r.line}\` | ${r.note} |`,
    );
  }

  lines.push('', '## 五、已验证的工程亮点', '');
  for (const s of strengths) {
    lines.push(
      `- **${s.title}**（${DIMENSION_META[s.dimension].shortLabel} · \`${s.sourceFile}:${s.line}\`）：${s.detail}`,
    );
  }

  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
