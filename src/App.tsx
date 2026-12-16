import GySelect from './gy/Select';
import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { Route, Routes, useParams, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { request, post, resetCsrf, friendlyError } from './api';
import { Workspace, Loading, ErrorState, Modal, Field } from './components/UI';
import type { Client } from './types';
import { categories } from './types';
import Shell from './gy/Shell';
import { StudioTasksProvider } from './pages/studio/StudioTasksContext';

class AppErrorBoundary extends Component<
  { children: ReactNode; onGoHome: () => void; resetKey?: string },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidUpdate(prevProps: { resetKey?: string }) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }
  render() {
    if (!this.state.error) return this.props.children;
    const msg = friendlyError(this.state.error);
    return (
      <div className="gy-page gy-new" style={{ maxWidth: 640, margin: '48px auto' }}>
        <div
          className="gy-card"
          style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <h2 style={{ margin: 0, fontSize: 18 }}>页面遇到异常，已自动保护现场</h2>
          <p style={{ margin: 0, color: '#475569', lineHeight: 1.6 }}>{msg}</p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="gy-btn primary"
              onClick={() => {
                this.setState({ error: null });
                window.location.reload();
              }}
            >
              刷新当前页面
            </button>
            <button
              type="button"
              className="gy-btn secondary"
              onClick={() => {
                this.setState({ error: null });
                this.props.onGoHome();
              }}
            >
              返回工作台首页
            </button>
          </div>
        </div>
      </div>
    );
  }
}
import DetailFrame from './components/DetailFrame';
import Login from './pages/login/Login';
import Home from './pages/home/Home';
import type { Me } from './pages/team/data';

const LAZY_RELOAD_KEY = 'gy-lazy-reload-ts';

function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Loading chunk') ||
    msg.includes('Outdated Optimize Dep')
  );
}

/**
 * 带自动重试与陈旧依赖自愈的懒加载封装：
 * 解决开发代理瞬断或 Vite 依赖重编译导致的 dynamic import 偶发失败，避免 React.lazy 永久缓存异常。
 */
function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const mod = await loader();
        try {
          sessionStorage.removeItem(LAZY_RELOAD_KEY);
        } catch {
          /* ignore storage errors */
        }
        return mod;
      } catch (err) {
        lastError = err;
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
        }
      }
    }
    if (isChunkLoadError(lastError)) {
      try {
        const prev = Number(sessionStorage.getItem(LAZY_RELOAD_KEY) || '0');
        if (!prev || Date.now() - prev > 15_000) {
          sessionStorage.setItem(LAZY_RELOAD_KEY, String(Date.now()));
          window.location.reload();
          return new Promise<{ default: T }>(() => {});
        }
      } catch {
        /* ignore storage errors */
      }
    }
    throw lastError;
  });
}

// 各页面按需加载：首屏只下载外壳和当前页面，不再一次下载全部页面
const ProductList = lazyWithRetry(() => import('./pages/products/ProductList'));
const ProductNew = lazyWithRetry(() => import('./pages/products/ProductNew'));
const ProductDetail = lazyWithRetry(() => import('./pages/products/ProductDetail'));
const ProductReview = lazyWithRetry(() => import('./pages/products/ProductReview'));
const ReferenceList = lazyWithRetry(() => import('./pages/references/ReferenceList'));
const ReferenceDetail = lazyWithRetry(() => import('./pages/references/ReferenceDetail'));
const ProjectList = lazyWithRetry(() => import('./pages/projects/ProjectList'));
const CampaignWorkspace = lazyWithRetry(() => import('./pages/projects/CampaignWorkspace'));
const Dialogue = lazyWithRetry(() => import('./pages/create/Dialogue'));
const DirectStudio = lazyWithRetry(() => import('./pages/studio/DirectStudio'));
const AssetLibrary = lazyWithRetry(() => import('./pages/assetlib/AssetLibrary'));
const Knowledge = lazyWithRetry(() => import('./pages/knowledge/Knowledge'));
const Billing = lazyWithRetry(() => import('./pages/billing/Billing'));
const ProjectNew = lazyWithRetry(() => import('./pages/projects/ProjectNew'));
const ProjectDetail = lazyWithRetry(() => import('./pages/projects/ProjectDetail'));
const VideoList = lazyWithRetry(() => import('./pages/library/VideoList'));
const VideoDetail = lazyWithRetry(() => import('./pages/library/VideoDetail'));
const ImportPage = lazyWithRetry(() => import('./pages/library/ImportPage'));
const DataBoard = lazyWithRetry(() => import('./pages/library/DataBoard'));
const LaunchFrame = lazyWithRetry(() => import('./pages/library/LaunchFrame'));
const Suggestions = lazyWithRetry(() => import('./pages/library/Suggestions'));
const Members = lazyWithRetry(() => import('./pages/team/Members'));
const TeamFrame = lazyWithRetry(() => import('./pages/team/TeamFrame'));
const MemberNew = lazyWithRetry(() => import('./pages/team/MemberNew'));
const Roles = lazyWithRetry(() => import('./pages/team/Roles'));
const Workload = lazyWithRetry(() => import('./pages/team/Workload'));

export default function App() {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => request<Me>('/auth/me').then((m) => m ?? null),
  });
  const clients = useQuery({
    queryKey: ['clients'],
    queryFn: () => request<Client[]>('/clients'),
    enabled: !!me.data,
  });
  const [active, setActive] = useState(() => localStorage.getItem('guangyingyun-client') ?? '');
  const [toast, setToast] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  useEffect(() => {
    const onUnauthorized = () => {
      cache.setQueryData(['me'], null);
    };
    window.addEventListener('unauthorized', onUnauthorized);
    return () => window.removeEventListener('unauthorized', onUnauthorized);
  }, [cache]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  const client = clients.data?.find((c) => c.id === active) ?? clients.data?.[0];
  if (me.isPending) return <Loading />;
  if (!me.data)
    return (
      <Login
        onLogin={() => {
          cache.clear();
          navigate('/home', { replace: true });
          me.refetch();
        }}
      />
    );
  if (clients.isPending) return <Loading />;
  if (clients.error) return <ErrorState error={clients.error} retry={() => clients.refetch()} />;
  const createDialog = creating && (
    <Modal title="新建客户空间" onClose={() => setCreating(false)}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          setCreateError('');
          try {
            const c = await post<Client>('/clients', Object.fromEntries(fd));
            await cache.invalidateQueries({ queryKey: ['clients'] });
            setActive(c.id);
            localStorage.setItem('guangyingyun-client', c.id);
            setCreating(false);
            navigate('/');
          } catch (err) {
            setCreateError((err as Error).message);
          }
        }}
      >
        <Field label="客户名称">
          <input name="name" required maxLength={100} placeholder="例如：新品牌 · 内容组" />
        </Field>
        <Field label="主营品类">
          <GySelect name="category">
            {categories.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </GySelect>
        </Field>
        {createError && <ErrorState error={new Error(createError)} />}
        <button className="primary" type="submit">
          创建客户空间
        </button>
      </form>
    </Modal>
  );
  if (!client && me.data.canManage === false)
    return (
      <div className="login">
        <section className="login-form">
          <h2>暂无可访问的客户</h2>
          <p>请联系团队管理员，在「团队管理 · 成员与权限」中为你分配客户。</p>
          <button
            onClick={async () => {
              await request('/auth/logout', { method: 'POST' });
              resetCsrf();
              try {
                localStorage.removeItem('guangyingyun-client');
              } catch {
                /* 存储不可用时忽略 */
              }
              cache.clear();
              me.refetch();
            }}
          >
            退出登录
          </button>
        </section>
      </div>
    );
  if (!client)
    return (
      <>
        <button onClick={() => setCreating(true)}>创建第一个客户</button>
        {createDialog}
      </>
    );
  return (
    <Workspace.Provider
      value={{
        client,
        username: me.data.username,
        notify: setToast,
        clients: clients.data ?? [],
        switchClient: (id) => {
          setActive(id);
          localStorage.setItem('guangyingyun-client', id);
        },
      }}
    >
      <StudioTasksProvider>
      <Shell
        client={client}
        clients={clients.data ?? []}
        username={me.data.username}
        displayName={me.data.displayName || me.data.username}
        roleLabel={me.data.roleLabel}
        canCreateClient={me.data.canManage !== false}
        onSwitch={(id) => {
          setActive(id);
          localStorage.setItem('guangyingyun-client', id);
          navigate('/');
        }}
        onCreateClient={() => setCreating(true)}
        onLogout={async () => {
          await request('/auth/logout', { method: 'POST' });
          resetCsrf();
          try {
            localStorage.removeItem('guangyingyun-client');
          } catch {
            /* 存储不可用时忽略 */
          }
          cache.clear();
          navigate('/');
          me.refetch();
        }}
      >
        <AppErrorBoundary onGoHome={() => navigate('/home')} resetKey={location.pathname}>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/home" element={<Home />} />
              <Route path="/asset-library" element={<AssetLibrary />} />
              <Route path="/create" element={<Dialogue />} />
              <Route path="/create/simple" element={<DirectStudio mode="ONE_CLICK" />} />
              <Route path="/create/pro" element={<DirectStudio mode="FRAMEWORK" />} />
              <Route path="/create/remake" element={<DirectStudio mode="REMAKE" />} />
              <Route path="/create/story" element={<DirectStudio mode="STORY" />} />
              <Route path="/launch/*" element={<Navigate to="/library/data/materials" replace />} />
              <Route path="/knowledge" element={<Knowledge />} />
              <Route path="/billing" element={<Billing />} />
              <Route path="/" element={<ProjectList />} />
              <Route path="/campaigns/:id" element={<CampaignWorkspace />} />
              <Route path="/p/new" element={<ProjectNew />} />
              <Route path="/p/:id" element={<ProjectDetail />} />
              <Route path="/campaigns" element={<Moved to="/" />} />
              <Route path="/projects/:id/*" element={<CampaignRedirect />} />
              <Route path="/content" element={<Moved to="/create" />} />
              <Route path="/gallery" element={<Moved to="/library" />} />
              {/* 团队管理：成员与权限、分团队与资产权限、新增成员、角色与权限、工作负荷；以前的分工联系人挪到 /team/contacts */}
              <Route path="/team" element={<Members />} />
              <Route path="/team/groups" element={<Moved to="/team" />} />
              <Route
                path="/team/new"
                element={
                  <TeamFrame>
                    <MemberNew />
                  </TeamFrame>
                }
              />
              <Route
                path="/team/roles"
                element={
                  <TeamFrame>
                    <Roles />
                  </TeamFrame>
                }
              />
              <Route
                path="/team/workload"
                element={
                  <TeamFrame>
                    <Workload />
                  </TeamFrame>
                }
              />
              <Route path="/team/contacts" element={<Moved to="/team" />} />
              <Route path="/studio" element={<Moved to="/create/simple" />} />
              <Route path="/studio/:id" element={<ProjectRedirect />} />
              <Route path="/batch" element={<Moved to="/create" />} />
              <Route path="/queue" element={<Moved to="/library" />} />
              <Route path="/review" element={<Moved to="/library" />} />
              <Route path="/products" element={<ProductList />} />
              <Route path="/products/new" element={<ProductNew />} />
              <Route
                path="/products/:id"
                element={
                  <DetailFrame>
                    <ProductDetail />
                  </DetailFrame>
                }
              />
              <Route
                path="/products/:id/review"
                element={
                  <DetailFrame>
                    <ProductReview />
                  </DetailFrame>
                }
              />
              {/* 资产库：项目出好的成片；数据组 = 投流看板（素材 / 商品 / 账户 / 效果对比）、数据导入、投放建议（含素材衰退） */}
              <Route path="/library" element={<VideoList />} />
              <Route
                path="/library/data"
                element={<Navigate to="/library/data/materials" replace />}
              />
              <Route
                path="/library/data/materials"
                element={
                  <LaunchFrame>
                    <DataBoard tab="materials" />
                  </LaunchFrame>
                }
              />
              <Route
                path="/library/data/products"
                element={
                  <LaunchFrame>
                    <DataBoard tab="products" />
                  </LaunchFrame>
                }
              />
              <Route
                path="/library/data/accounts"
                element={
                  <LaunchFrame>
                    <DataBoard tab="accounts" />
                  </LaunchFrame>
                }
              />
              <Route
                path="/library/data/win"
                element={
                  <LaunchFrame>
                    <DataBoard tab="win" />
                  </LaunchFrame>
                }
              />
              <Route
                path="/library/data/import"
                element={
                  <LaunchFrame>
                    <ImportPage />
                  </LaunchFrame>
                }
              />
              <Route
                path="/library/data/suggestions"
                element={
                  <LaunchFrame>
                    <Suggestions />
                  </LaunchFrame>
                }
              />
              {/* 以前的地址：跳到新位置（带上查询参数） */}
              <Route path="/library/import" element={<Moved to="/library/data/import" />} />
              <Route path="/library/win" element={<Moved to="/library/data/win" />} />
              <Route
                path="/library/tired"
                element={<Moved to="/library/data/suggestions" extra="tab=tired" />}
              />
              <Route path="/library/:id" element={<VideoDetail />} />
              {['assets', 'models', 'wardrobe', 'voices'].map(path => (
                <Route key={path} path={'/' + path} element={<Moved to="/asset-library" />} />
              ))}
              <Route path="/references" element={<ReferenceList />} />
              <Route
                path="/references/:id"
                element={
                  <DetailFrame>
                    <ReferenceDetail />
                  </DetailFrame>
                }
              />
              {/* 旧的参考片拆解页地址，跳到新的参考视频库 */}
              <Route path="/reference" element={<Navigate to="/references" replace />} />
              <Route path="/analytics" element={<Moved to="/library/data/materials" />} />
              <Route path="/presets" element={<Moved to="/knowledge" />} />
              <Route path="*" element={<Navigate to="/home" replace />} />
            </Routes>
          </Suspense>
        </AppErrorBoundary>
      </Shell>
      </StudioTasksProvider>
      {toast && (
        <div className="gy-toast gy-new" role="status">
          {toast}
        </div>
      )}
      {createDialog}
    </Workspace.Provider>
  );
}
/** 旧地址跳到新位置，保留查询参数 */
function CampaignRedirect() {
  return <Moved to={'/campaigns/' + encodeURIComponent(useParams().id!)} />;
}

function ProjectRedirect() {
  return <Moved to={'/p/' + encodeURIComponent(useParams().id!)} />;
}

function Moved({ to, extra }: { to: string; extra?: string }) {
  const { search } = useLocation();
  const q = [search.replace(/^\?/, ''), extra].filter(Boolean).join('&');
  return <Navigate to={q ? `${to}?${q}` : to} replace />;
}
