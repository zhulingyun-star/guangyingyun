export type AuditDimension =
  | 'ux_ui'
  | 'flow_routes'
  | 'security'
  | 'db_queue'
  | 'ai_pipeline'
  | 'architecture';

export type Severity = 'P0' | 'P1' | 'P2';

export type RemediationPhase = 'pre_launch' | 'canary' | 'roadmap';

export type TriageStatus = 'open' | 'in_progress' | 'resolved' | 'accepted';

export type OwnerDecision = 'pending' | 'keep_build' | 'hide_keep_code' | 'merge_redirect';

export type DecisionCategory = 'unfinished_stub' | 'legacy_route';

export interface CodeLocation {
  path: string;
  lineStart: number;
  lineEnd?: number;
  label: string;
}

export interface AuditFinding {
  id: string;
  title: string;
  dimension: AuditDimension;
  severity: Severity;
  originalSeverity?: Severity;
  recalibrationNote?: string;
  phase: RemediationPhase;
  effort: string;
  summary: string;
  mechanism: string;
  commercialImpact: string;
  evidenceSnippet: string;
  locations: CodeLocation[];
  remediationSteps: string[];
  acceptanceCriteria: string;
}

export interface DecisionItem {
  id: string;
  category: DecisionCategory;
  entryPath: string;
  name: string;
  section: string;
  currentBehavior: string;
  replacementStatus: string;
  recommendation: OwnerDecision;
  recommendationReason: string;
  sourceFile: string;
  line: number;
}

export interface DecisionRecord {
  decision: OwnerDecision;
  note: string;
  updatedAt: string;
}

export type RouteHealth =
  | 'production_ready'
  | 'shell_mismatch'
  | 'partial_stub'
  | 'mock_demo'
  | 'legacy_wrap'
  | 'routing_bug';

export interface RouteAuditRow {
  path: string;
  section: string;
  component: string;
  shellType: '新版 dz 布局' | '旧版 gy 壳层' | 'Legacy 兼容壳' | '重定向';
  health: RouteHealth;
  note: string;
  sourceFile: string;
  line: number;
  relatedFindingIds: string[];
}

export interface JourneyStep {
  id: string;
  stepNumber: string;
  name: string;
  entryPath: string;
  status: 'blocked' | 'friction' | 'solid';
  userGoal: string;
  observedGap: string;
  keyControls: string[];
  sourceFile: string;
  line: number;
  relatedFindingIds: string[];
}

export interface VerifiedStrength {
  id: string;
  dimension: AuditDimension;
  title: string;
  detail: string;
  sourceFile: string;
  line: number;
}

export interface TriageRecord {
  status: TriageStatus;
  note: string;
  updatedAt: string;
}

export interface RepoTreeNode {
  name: string;
  path: string;
  type: 'dir' | 'file';
  size?: number;
  children?: RepoTreeNode[];
}

export interface RepoMeta {
  repoUrl: string;
  localDir: string;
  excludedLegacy: string[];
  commit: string;
  shortSha: string;
  date: string;
  subject: string;
  stats: {
    totalFiles: number;
    totalLines: number;
    backendJavaFiles: number;
    backendJavaLines: number;
    backendTestFiles: number;
    migrationFiles: number;
    frontendSrcFiles: number;
    frontendSrcLines: number;
    frontendTestFiles: number;
  };
}

export interface CodeJumpTarget {
  path: string;
  lineStart: number;
  lineEnd?: number;
  findingId?: string;
}
