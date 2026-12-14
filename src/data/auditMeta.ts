import {
  AuditDimension,
  DecisionCategory,
  OwnerDecision,
  RemediationPhase,
  RouteHealth,
  Severity,
  TriageStatus,
} from '../types/audit';

export const DIMENSION_META: Record<
  AuditDimension,
  { label: string; shortLabel: string; description: string }
> = {
  security: {
    label: '安全与权限防线',
    shortLabel: '安全与权限',
    description: 'B2B 邀请制准入、登录防爆破、RBAC 守卫、HTTPS/Cookie 与 302 SSRF 边界',
  },
  flow_routes: {
    label: '操作动线与按钮/路由核查',
    shortLabel: '路由与操作体验',
    description: '跨空间表单状态、CSRF 竞态、错误边界、51 条路由归属与待共议入口',
  },
  ux_ui: {
    label: 'UI/UX 视觉与交互一致性',
    shortLabel: 'UI/UX 一致性',
    description: '新旧双壳层统一、付费确认弹窗质感、无障碍语义与顶栏导航密度',
  },
  ai_pipeline: {
    label: 'AI、多模型路由与音视频链路',
    shortLabel: 'AI 与音视频链路',
    description: 'Seedance 2.5 / Happy Wan 下载域名白名单、任务超时兜底、素材查重与违禁词拦截',
  },
  db_queue: {
    label: '数据库与异步任务队列',
    shortLabel: '数据库与队列',
    description: '视频流式下载防 OOM、轮询与渲染线程拆分、磁盘备份容灾与 JSON 查询优化',
  },
  architecture: {
    label: '系统架构与工程化质量',
    shortLabel: '架构与工程质量',
    description: 'CI 测试门禁、后端单包格式规范、前端上帝组件拆分与兜底异常处理',
  },
};

export const DIMENSION_ORDER: AuditDimension[] = [
  'security',
  'flow_routes',
  'ux_ui',
  'ai_pipeline',
  'db_queue',
  'architecture',
];

export const SEVERITY_LABELS: Record<Severity, string> = {
  P0: 'P0 上线阻塞',
  P1: 'P1 高危 / 灰度必改',
  P2: 'P2 演进优化',
};

export const PHASE_LABELS: Record<RemediationPhase, string> = {
  pre_launch: '阶段一：B2B 上线必清（72h）',
  canary: '阶段二：体验收口与灰度加固（2周）',
  roadmap: '阶段三：规模化演进重构',
};

export const TRIAGE_LABELS: Record<TriageStatus, string> = {
  open: '待处理',
  in_progress: '修复中',
  resolved: '已验证',
  accepted: '接受风险',
};

export const OWNER_DECISION_META: Record<
  OwnerDecision,
  { label: string; shortLabel: string; toneClass: string }
> = {
  pending: { label: '待您拍板', shortLabel: '待讨论', toneClass: 'text-[#64748B]' },
  keep_build: { label: '保留并补齐后端', shortLabel: '保留补齐', toneClass: 'text-[#16A34A]' },
  hide_keep_code: { label: '仅隐藏入口，保留代码', shortLabel: '先隐藏不删', toneClass: 'text-[#2563EB]' },
  merge_redirect: { label: '同意合并/重定向下线', shortLabel: '合并下线', toneClass: 'text-[#D97706]' },
};

export const DECISION_CATEGORY_LABELS: Record<DecisionCategory, string> = {
  unfinished_stub: '未接入占位 / 示例入口（6 项）',
  legacy_route: 'Legacy 旧版兼容路由（18 项）',
};

export const ROUTE_HEALTH_META: Record<
  RouteHealth,
  { label: string; toneClass: string }
> = {
  production_ready: { label: '闭环可用', toneClass: 'text-[#16A34A]' },
  shell_mismatch: { label: '壳层跳变', toneClass: 'text-[#D97706]' },
  partial_stub: { label: '含未接入占位', toneClass: 'text-[#DC2626]' },
  mock_demo: { label: '纯示例假页', toneClass: 'text-[#DC2626]' },
  legacy_wrap: { label: '旧版兼容页', toneClass: 'text-[#2563EB]' },
  routing_bug: { label: '路由归属错位', toneClass: 'text-[#DC2626]' },
};
