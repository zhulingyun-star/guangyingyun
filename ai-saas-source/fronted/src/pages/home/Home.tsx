import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { post, put } from '../../api';
import { useWorkspace } from '../../components/UI';
import { I, type IconName } from '../../dz/Icon';
import { InlineName } from '../../gy/folders';
import {
  inFolder,
  MODE_LABEL,
  projectPath,
  useProjectLibrary,
  useRefreshProjects,
  utc,
} from '../projects/data';
import type { PickedCatalogItem } from './SpuSkuPickerModal';
import Assistant from './Assistant';
import './home.css';

/** 四种创作方式（设计稿 .modes-grid）：对应新建项目里的 mode 参数，专业进「对话 + 确认」的界面预览。 */
const MODES: { to: string; icon: IconName; title: string; flow: string }[] = [
  { to: '/create/simple', icon: 'spark', title: '简易', flow: '选好商品，快速出片' },
  { to: '/create/pro', icon: 'msg', title: '专业', flow: '逐镜控制画面和台词' },
  { to: '/create/remake', icon: 'film', title: '复刻', flow: '沿用参考片的节奏' },
  { to: '/create/story', icon: 'clap', title: '短剧', flow: '用剧情带出商品' },
];

const day = (v: string) => {
  const d = utc(v);
  return d ? `${d.getMonth() + 1}月${d.getDate()}日` : '';
};

function readCollapsed() {
  try {
    return localStorage.getItem('dz-home-side') === '1';
  } catch {
    return false;
  }
}

/** 首页（设计稿 view-home）：左栏项目文件夹和最近项目，主舞台是数据助手和四种创作方式。 */
export default function Home() {
  const { client, notify } = useWorkspace();
  const navigate = useNavigate();
  const { folders, projects } = useProjectLibrary();
  const refresh = useRefreshProjects();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [creating, setCreating] = useState(false);
  const [handoff,setHandoff]=useState<{idea:string;catalog:PickedCatalogItem[]}>({idea:'',catalog:[]});
  const [hasMessages, setHasMessages] = useState(false);
  const [q, setQ] = useState('');
  const [foldersOpen, setFoldersOpen] = useState(true);
  const [recentOpen, setRecentOpen] = useState(true);
  const recent = [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3);
  // 置顶的项目始终在最上面（设计稿 recent-item 选中图钉后 order:-1，排到「最近项目」标题之前）
  const pinned = projects.filter((p) => p.pinned);
  const unpinned = recent.filter((p) => !p.pinned);
  const togglePin = async (id: string, next: boolean) => {
    try {
      await put(`/clients/${client.id}/projects/${id}/pin`, { pinned: next });
      await refresh();
      notify(next ? '已置顶' : '已取消置顶');
    } catch (e) {
      notify((e as Error).message);
    }
  };
  const recentRow = (p: (typeof projects)[number]) => (
    <div key={p.id} className={`recent-item${p.pinned ? ' is-pinned' : ''}`}>
      <Link className="recent-link" to={projectPath(p)}>
        <span className="recent-dot" />
        <span className="recent-body">
          <b title={p.name}>{p.name}</b>
          <small>
            {day(p.updatedAt)} · {MODE_LABEL[p.mode] ?? '其他'}
          </small>
        </span>
      </Link>
      <button
        type="button"
        className="pin-btn"
        aria-label={p.pinned ? `取消置顶 ${p.name}` : `置顶 ${p.name}`}
        aria-pressed={!!p.pinned}
        onClick={() => void togglePin(p.id, !p.pinned)}
      >
        <I n="pin" size="xs" />
      </button>
    </div>
  );
  const top = folders.filter((f) => !f.parentId);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem('dz-home-side', next ? '1' : '0');
    } catch {
      /* 浏览器不让存也没关系 */
    }
  };
  const createFolder = async (value: string | null) => {
    setCreating(false);
    const name = value?.trim();
    if (!name) return;
    try {
      await post(`/clients/${client.id}/project-folders`, { name, parentId: null });
      await refresh();
      notify(`已新建文件夹「${name}」`);
    } catch (e) {
      notify((e as Error).message);
    }
  };

  return (
    <section className="dz-view view-home">
      <div className={`body-frame${collapsed ? ' is-collapsed' : ''}`}>
        <aside className="sidebar" aria-label="首页导航">
          <div className="side-head">
            <button
              type="button"
              className="side-tool"
              aria-label={collapsed ? '展开左栏' : '收起左栏'}
              aria-expanded={!collapsed}
              onClick={toggle}
            >
              <I n={collapsed ? 'chev-r' : 'chev-l'} />
            </button>
          </div>
          <Link className="side-action" to="/create/simple">
            <I n="plus" />
            <span>新建项目</span>
          </Link>
          <div className="side-divider" />
          <div className="side-sec">
            <div className="side-sec-head">
              <button
                type="button"
                className="side-sec-toggle"
                aria-expanded={foldersOpen}
                onClick={() => setFoldersOpen(!foldersOpen)}
              >
                <I n={foldersOpen ? 'chev-d' : 'chev-r'} size="xs" />
                <span>项目文件夹</span>
              </button>
              <button
                type="button"
                className="side-sec-add"
                aria-label="新建文件夹"
                title="新建文件夹"
                onClick={() => {
                  setFoldersOpen(true);
                  setCreating(true);
                }}
              >
                <I n="plus" size="xs" />
              </button>
            </div>
            {foldersOpen && (
              <>
                {top.map((f) => (
                  <Link key={f.id} className="side-item" to={`/?folder=${encodeURIComponent(f.id)}`}>
                    <I n="folder" />
                    <span className="lbl">{f.name}</span>
                    <span className="cnt num">{inFolder(projects, folders, f.id).length}</span>
                  </Link>
                ))}
                {creating && (
                  <div className="side-item is-input">
                    <I n="folder" />
                    <InlineName
                      label="新文件夹名称"
                      initial=""
                      className="side-rename"
                      onDone={(v) => void createFolder(v)}
                    />
                  </div>
                )}
                {!top.length && !creating && <p className="side-empty">还没有文件夹</p>}
              </>
            )}
          </div>
          <div className="side-sec">
            {pinned.map(recentRow)}
            <div className="side-sec-head">
              <button
                type="button"
                className="side-sec-toggle"
                aria-expanded={recentOpen}
                title={recentOpen ? '收起最近项目' : '展开最近项目'}
                onClick={() => setRecentOpen(!recentOpen)}
              >
                <I n={recentOpen ? 'chev-d' : 'chev-r'} size="xs" />
                <span>最近项目</span>
                <span className="side-sec-cnt num">{recent.length}</span>
              </button>
            </div>
            {recentOpen && unpinned.map(recentRow)}
            {recentOpen && !recent.length && !pinned.length && <p className="side-empty">还没有项目</p>}
          </div>
          <form
            className="side-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              const t = q.trim();
              navigate(t ? `/?view=tasks&q=${encodeURIComponent(t)}` : '/');
            }}
          >
            <I n="search" size="sm" />
            <input
              aria-label="搜索项目或商品"
              placeholder="搜索项目或商品"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </form>
        </aside>

        <main className={`stage${hasMessages ? ' is-chat' : ''}`}>
          <div className="stage-inner">
            {!hasMessages && <h1 className="stage-title">今天，为哪款商品创作？</h1>}
            <Assistant key={client.id} onInput={setHandoff} onThreadChange={(n) => setHasMessages(n > 0)} modes={MODES} />
            {!hasMessages && (
              <nav className="modes-grid" aria-label="创作方式">
                {MODES.map((m) => (
                  <Link key={m.title} className="mode-card" to={m.to} state={{...handoff,clientId:client.id}}>
                    <div className="mode-top">
                      <I n={m.icon} />
                      <I n="chev-r" size="xs" />
                    </div>
                    <b>{m.title}</b>
                    <span className="mode-flow">{m.flow}</span>
                  </Link>
                ))}
              </nav>
            )}
            {!hasMessages && <div className="ar-continue">
              {recent[0] && <Link to={projectPath(recent[0])}>继续上次 · {recent[0].name}</Link>}
              <Link to="/?view=tasks&stage=review">待审片 {projects.reduce((n,p)=>n+p.versions.unreviewed,0)} →</Link>
            </div>}
          </div>
        </main>
      </div>
    </section>
  );
}
