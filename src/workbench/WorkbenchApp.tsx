import { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  Coins,
  KeyRound,
  LayoutDashboard,
  LogOut,
  CheckCircle2,
  UserCog,
} from 'lucide-react';
import {
  ProjectItem,
  ReferenceVideoItem,
  UserRole,
  VideoMode,
  WorkbenchBootstrap,
} from '../types/workbench';
import { getAuthToken, setAuthToken, workbenchApi } from '../api/workbenchClient';
import AuthGateModal from './components/AuthGateModal';
import HomeView from './views/HomeView';
import ProjectsView from './views/ProjectsView';
import ProductsView from './views/ProductsView';
import ReferencesView from './views/ReferencesView';
import AssetsView from './views/AssetsView';
import LaunchView from './views/LaunchView';
import KnowledgeView from './views/KnowledgeView';
import TeamBillingView from './views/TeamBillingView';
import CreateStudioView from './views/CreateStudioView';

type WorkbenchSection =
  | 'home'
  | 'projects'
  | 'products'
  | 'references'
  | 'assets'
  | 'launch'
  | 'knowledge'
  | 'team'
  | 'studio';

interface WorkbenchAppProps {
  onSwitchToAudit: () => void;
}

const NAV_SECTIONS: { id: Exclude<WorkbenchSection, 'studio'>; label: string }[] = [
  { id: 'home', label: '首页' },
  { id: 'projects', label: '项目' },
  { id: 'products', label: '商品库' },
  { id: 'references', label: '参考视频' },
  { id: 'assets', label: '资产库' },
  { id: 'launch', label: '投放台' },
  { id: 'knowledge', label: '知识库' },
  { id: 'team', label: '团队管理' },
];

const ROLE_SWITCH_PRESETS: { label: string; role: UserRole; phone: string }[] = [
  { label: '管理员 · 瑟提', role: 'ADMIN', phone: '13800138001' },
  { label: '负责人 · 林川', role: 'LEAD', phone: '13800138002' },
  { label: '编导 · 陈一诺', role: 'MAKER', phone: '13800138003' },
  { label: '投手 · 周凯', role: 'BUYER', phone: '13800138004' },
  { label: '品牌只读 · 复核', role: 'VIEWER', phone: '13800138005' },
];

export default function WorkbenchApp({ onSwitchToAudit }: WorkbenchAppProps) {
  const [data, setData] = useState<WorkbenchBootstrap | null>(null);
  const [activeClientId, setActiveClientId] = useState<string | undefined>(undefined);
  const [section, setSection] = useState<WorkbenchSection>('home');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [teamInitialTab, setTeamInitialTab] = useState<'billing' | 'members'>('billing');
  const [authReady, setAuthReady] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const loadBootstrap = useCallback(async (targetClientId?: string) => {
    const boot = await workbenchApi.bootstrap(targetClientId);
    setData(boot);
    setActiveClientId(boot.activeClient.id);
    return boot;
  }, []);

  // Auto-authenticate default demo admin session on initial load so user sees the Aurora workspace immediately,
  // while still supporting real logout, invite-code registration, and 5-role switching.
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        if (!getAuthToken()) {
          const loginRes = await workbenchApi.login('13800138001', 'Demo@2026');
          if (cancelled) return;
          setAuthToken(loginRes.token);
        }
        await loadBootstrap();
        if (!cancelled) {
          setNeedsLogin(false);
          setAuthReady(true);
        }
      } catch {
        if (!cancelled) {
          setNeedsLogin(true);
          setAuthReady(true);
        }
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [loadBootstrap]);

  const handleRefresh = useCallback(async () => {
    await loadBootstrap(activeClientId);
  }, [activeClientId, loadBootstrap]);

  const handleSwitchClient = async (nextId: string) => {
    try {
      const boot = await loadBootstrap(nextId);
      setActiveProjectId(null);
      if (section === 'studio') setSection('projects');
      notify(`已切换客户工作空间：${boot.activeClient.name}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : '切换客户空间失败');
    }
  };

  const handleOpenProject = (p: ProjectItem) => {
    setActiveProjectId(p.id);
    setSection('studio');
  };

  const handleCreateModeProject = async (mode: VideoMode, initialBrief = '', skuId?: string) => {
    if (!data) return;
    try {
      const res = await workbenchApi.createProject({
        clientId: data.activeClient.id,
        mode,
        skuId,
        plainBrief: initialBrief,
      });
      await loadBootstrap(data.activeClient.id);
      setActiveProjectId(res.project.id);
      setSection('studio');
    } catch (err) {
      notify(err instanceof Error ? err.message : '新建项目失败');
    }
  };

  const handleStartRemake = async (
    ref: ReferenceVideoItem,
    subMode: 'CROSS_CATEGORY' | 'WHITE_MODEL',
  ) => {
    if (!data) return;
    try {
      const res = await workbenchApi.createProject({
        clientId: data.activeClient.id,
        mode: 'remake',
        title: `${ref.title.slice(0, 14)} · ${subMode === 'WHITE_MODEL' ? '白模替换' : '复刻'}`,
        plainBrief: `对标「${ref.title}」进行${subMode === 'WHITE_MODEL' ? '白模局部主体替换' : '全品类结构迁移复刻'}`,
      });
      await workbenchApi.updateProject(res.project.id, {
        remakeSubMode: subMode,
        referenceVideoId: ref.id,
      });
      await loadBootstrap(data.activeClient.id);
      setActiveProjectId(res.project.id);
      setSection('studio');
    } catch (err) {
      notify(err instanceof Error ? err.message : '创建复刻项目失败');
    }
  };

  const handleSwitchRoleDemo = async (phone: string, label: string) => {
    setAvatarMenuOpen(false);
    try {
      const res = await workbenchApi.login(phone, 'Demo@2026');
      setAuthToken(res.token);
      await loadBootstrap();
      setSection('home');
      notify(`已切换角色身份：${label}（${res.user.role}）`);
    } catch (err) {
      notify(err instanceof Error ? err.message : '切换角色失败');
    }
  };

  const handleLogout = async () => {
    setAvatarMenuOpen(false);
    try {
      await workbenchApi.logout();
    } catch {
      /* ignore */
    }
    setAuthToken(null);
    setData(null);
    setNeedsLogin(true);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen gy-aurora flex items-center justify-center text-[13px] text-[#6B6E7B]">
        正在加载光影云工作台...
      </div>
    );
  }

  if (needsLogin || !data) {
    return (
      <AuthGateModal
        onSwitchToAudit={onSwitchToAudit}
        onSuccess={async () => {
          await loadBootstrap();
          setNeedsLogin(false);
        }}
      />
    );
  }

  const activeProject =
    data.projects.find((p) => p.id === activeProjectId) ?? data.projects[0] ?? null;

  return (
    <div className="min-h-screen gy-aurora text-[#0F0F24] flex flex-col">
      {/* 56px Sticky Aurora Topbar — pixel-matched to user screenshot */}
      <header className="h-[56px] sticky top-0 z-30 bg-white/78 backdrop-blur-md border-b border-black/[0.05] px-4 lg:px-5 flex items-center justify-between gap-3">
        {/* Left: Brand + 8 Sections */}
        <div className="flex items-center gap-1 lg:gap-2 min-w-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSection('home')}
            className="flex items-center gap-2 pr-3 shrink-0 cursor-pointer"
          >
            <span className="w-6 h-6 rounded-[7px] bg-[#0F0F24] text-white flex items-center justify-center text-[12px] font-bold">
              光
            </span>
            <span className="text-[15px] font-bold tracking-tight text-[#0F0F24]">光影云</span>
          </button>

          <nav aria-label="光影云主导航" className="flex items-center gap-0.5 lg:gap-1">
            {NAV_SECTIONS.map((item) => {
              const active =
                section === item.id || (section === 'studio' && item.id === 'projects');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'team') setTeamInitialTab('members');
                    setSection(item.id);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[13px] transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#0F0F24] text-white font-medium shadow-[0_2px_8px_rgba(15,15,36,0.16)]'
                      : 'text-[#525563] hover:text-[#0F0F24] hover:bg-black/[0.04]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right: Client Switcher + Live Points Balance + Audit Mode Switch + Avatar */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Client Workspace Selector */}
          <label className="hidden sm:inline-flex items-center gap-1.5 text-[12.5px] text-[#838591] px-2.5 py-1 rounded-lg hover:bg-black/[0.03] transition-colors">
            <span>客户</span>
            <select
              value={data.activeClient.id}
              onChange={(e) => handleSwitchClient(e.target.value)}
              className="bg-transparent font-semibold text-[#0F0F24] focus:outline-none cursor-pointer"
            >
              {data.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          {/* Live Points / BYOK Balance Badge */}
          <button
            type="button"
            onClick={() => {
              setTeamInitialTab('billing');
              setSection('team');
            }}
            title="查看积分明细与算力通道"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/90 border border-black/[0.07] hover:border-[#0F0F24]/25 text-[12px] font-mono font-semibold text-[#0F0F24] transition-colors cursor-pointer"
          >
            {data.activeClient.billingMode === 'BYOK_SOFTWARE' ? (
              <>
                <KeyRound className="w-3.5 h-3.5 text-[#36B285]" />
                <span>自有 API</span>
              </>
            ) : (
              <>
                <Coins className="w-3.5 h-3.5 text-[#FFA717]" />
                <span className="tabular-nums">{data.activeClient.pointsBalance.toLocaleString()}</span>
                <span className="font-sans font-normal text-[#838591]">积分</span>
              </>
            )}
          </button>

          {/* Subtle Dual-Mode Switch to Commercialization Audit Dashboard */}
          <button
            type="button"
            onClick={onSwitchToAudit}
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-black/[0.08] bg-white/75 hover:bg-white text-[12px] font-medium text-[#525563] hover:text-[#0F0F24] transition-colors cursor-pointer"
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>审查看板</span>
          </button>

          {/* Avatar Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setAvatarMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EFEFF3] hover:bg-[#E5E6EC] text-[12px] font-medium text-[#0F0F24] transition-colors cursor-pointer"
            >
              <span>{data.user.avatarText}</span>
              <ChevronDown className="w-3 h-3 text-[#6B6E7B]" />
            </button>

            {avatarMenuOpen && (
              <div className="gy-pop-in absolute right-0 top-10 z-40 w-[236px] bg-white rounded-[14px] border border-[#E6E8EE] shadow-[0_14px_36px_rgba(15,15,36,0.12)] p-2 space-y-1">
                <div className="px-2.5 py-2 border-b border-[#F2F3F7]">
                  <div className="text-[13px] font-semibold text-[#0F0F24]">{data.user.name}</div>
                  <div className="text-[11px] font-mono text-[#838591]">
                    角色：{data.user.role} · {data.user.phone}
                  </div>
                </div>

                <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-[#838591] flex items-center gap-1">
                  <UserCog className="w-3 h-3" />
                  切换角色体验权限隔离
                </div>
                {ROLE_SWITCH_PRESETS.map((preset) => (
                  <button
                    key={preset.phone}
                    type="button"
                    onClick={() => handleSwitchRoleDemo(preset.phone, preset.label)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-[8px] text-[12px] flex items-center justify-between cursor-pointer ${
                      data.user.phone === preset.phone
                        ? 'bg-[#0F0F24] text-white'
                        : 'text-[#3F4250] hover:bg-[#F5F6FA]'
                    }`}
                  >
                    <span>{preset.label}</span>
                    <span className="font-mono text-[10.5px] opacity-75">{preset.role}</span>
                  </button>
                ))}

                <div className="border-t border-[#F2F3F7] pt-1 mt-1 space-y-0.5">
                  <button
                    type="button"
                    onClick={onSwitchToAudit}
                    className="md:hidden w-full text-left px-2.5 py-1.5 rounded-[8px] text-[12px] text-[#3F4250] hover:bg-[#F5F6FA] flex items-center gap-2 cursor-pointer"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    切换至商业化审查看板
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full text-left px-2.5 py-1.5 rounded-[8px] text-[12px] text-[#BE123C] hover:bg-[#FFF1F2] flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    退出登录 / 测试邀请码注册
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Active Section Viewport */}
      <div className="flex-1 min-w-0">
        {section === 'home' && (
          <HomeView
            data={data}
            onRefresh={handleRefresh}
            onOpenProject={handleOpenProject}
            onCreateModeProject={handleCreateModeProject}
            onNotify={notify}
          />
        )}

        {section === 'projects' && (
          <ProjectsView
            data={data}
            onOpenProject={handleOpenProject}
            onCreateModeProject={(mode) => handleCreateModeProject(mode)}
          />
        )}

        {section === 'products' && (
          <ProductsView
            data={data}
            onRefresh={handleRefresh}
            onCreateWithSku={(mode, skuId) => handleCreateModeProject(mode, '', skuId)}
            onNotify={notify}
          />
        )}

        {section === 'references' && (
          <ReferencesView data={data} onStartRemake={handleStartRemake} />
        )}

        {section === 'assets' && (
          <AssetsView data={data} onRefresh={handleRefresh} onNotify={notify} />
        )}

        {section === 'launch' && (
          <LaunchView data={data} onRefresh={handleRefresh} onNotify={notify} />
        )}

        {section === 'knowledge' && (
          <KnowledgeView
            data={data}
            onRefresh={handleRefresh}
            onApplyToCreate={(mode, brief) => handleCreateModeProject(mode, brief)}
            onNotify={notify}
          />
        )}

        {section === 'team' && (
          <TeamBillingView
            data={data}
            initialSubTab={teamInitialTab}
            onRefresh={handleRefresh}
            onNotify={notify}
          />
        )}

        {section === 'studio' && activeProject && (
          <CreateStudioView
            data={data}
            project={activeProject}
            onBack={() => setSection('projects')}
            onRefresh={handleRefresh}
            onProjectUpdated={(updated) => {
              setData((prev) =>
                prev
                  ? {
                      ...prev,
                      projects: prev.projects.map((p) => (p.id === updated.id ? updated : p)),
                    }
                  : prev,
              );
            }}
            onGoAssets={() => setSection('assets')}
            onNotify={notify}
          />
        )}
      </div>

      {/* Quiet Toast */}
      {toast && (
        <div
          role="status"
          className="gy-pop-in fixed bottom-5 right-5 z-50 bg-[#0F0F24] text-white text-[12.5px] font-medium px-4 py-2.5 rounded-[11px] shadow-[0_10px_28px_rgba(15,15,36,0.22)] flex items-center gap-2 max-w-[440px]"
        >
          <CheckCircle2 className="w-4 h-4 text-[#36B285] shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
