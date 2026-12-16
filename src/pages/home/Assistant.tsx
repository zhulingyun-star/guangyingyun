import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { I, type IconName } from '../../dz/Icon';
import ChatNodeRail from '../../components/ChatNodeRail';
import { friendlyError, post } from '../../api';
import { useWorkspace } from '../../components/UI';
import { useLibrary } from '../products/data';
import { useProjectLibrary } from '../projects/data';
import { useReferenceLibrary } from '../references/data';
import SpuSkuPickerModal, { type PickedCatalogItem } from './SpuSkuPickerModal';

const SKILLS: { key: string; icon: IconName; label: string; to: string; hint: string }[] = [
  {
    key: 'hot',
    icon: 'flame',
    label: '抖音热点',
    to: '/references',
    hint: '查看热门参考片与热梗库',
  },
  {
    key: 'guard',
    icon: 'target',
    label: '竞品卖点',
    to: '/knowledge',
    hint: '查看品牌知识库与合规词库',
  },
  {
    key: 'break',
    icon: 'cut',
    label: '爆款拆解',
    to: '/references',
    hint: '上传视频或链接做镜头拆解与复刻',
  },
  {
    key: 'roi',
    icon: 'chart',
    label: '投流诊断',
    to: '/library/data/materials',
    hint: '查看千川投放消耗与 ROI 复盘',
  },
  {
    key: 'd12',
    icon: 'clap',
    label: '双12 企划',
    to: '/p/new?mode=oneclick',
    hint: '新建双12 大促信息流广告项目',
  },
];

const CREATIVE_STARTERS = [
  '帮我用大白话想 3 个早八通勤爆款信息流方向',
  '把爆款商品改成红果短剧反转软广脚本',
  '拆解最近千川跑得最好的素材和商品数据',
];

type AgentMode = 'creative' | 'data';

interface Hit {
  kind: string;
  name: string;
  to: string;
}

interface CreativeDirection {
  id: string;
  title: string;
  hook: string;
  angle: string;
  audience: string;
  mode: 'ONE_CLICK' | 'FRAMEWORK' | 'STORY';
  to: string;
}

interface Msg {
  brief?: string;
  productId?: string;
  id: string;
  role: 'user' | 'assistant';
  agentMode?: AgentMode;
  text: string;
  hits: Hit[];
  elapsedMs?: number;
  table?: { columns: string[]; rows: string[][] };
  directions?: CreativeDirection[];
  actions?: { label: string; to: string }[];
}

function Pop({
  label,
  icon,
  text,
  open,
  onOpen,
  children,
}: {
  label: string;
  icon: IconName;
  text: string;
  open: boolean;
  onOpen: (v: boolean) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open, onOpen]);
  return (
    <div className="ctl-wrap" ref={ref}>
      <button
        type="button"
        className="ctl-pill"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => onOpen(!open)}
      >
        <I n={icon} size="sm" />
        <span>{text}</span>
        <I n="chev-d" size="xs" />
      </button>
      {open && (
        <div className="ctl-pop" role="menu" aria-label={label}>
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * 首页光影云助手：支持「营销创意 Agent（大白话聊创意出方向）」与「数据检索 Agent（查商品/项目/投流数据）」双模式无缝切换。
 */
export default function Assistant({
  onThreadChange,
  modes,
}: {
  onThreadChange?: (count: number) => void;
  modes?: { to: string; icon: IconName; title: string; flow: string }[];
}) {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [agentMode, setAgentMode] = useState<AgentMode>('creative');
  const [skill, setSkill] = useState<string | null>(null);
  const [open, setOpen] = useState<'' | 'agent' | 'spu' | 'skill' | 'at' | 'ref'>('');
  const [spuModalOpen, setSpuModalOpen] = useState(false);
  const [pickedCatalog, setPickedCatalog] = useState<PickedCatalogItem[]>([]);
  const [attachedFolder, setAttachedFolder] = useState<{
    folderName: string;
    fileNames: string[];
    totalCount: number;
  } | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const threadRef = useRef<HTMLDivElement>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const refMenuWrap = useRef<HTMLDivElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  const { client, notify } = useWorkspace();
  const { products } = useLibrary();
  const { projects } = useProjectLibrary();
  const { refs } = useReferenceLibrary();
  const area = useRef<HTMLTextAreaElement>(null);
  const opener = (k: typeof open) => (v: boolean) => setOpen(v ? k : '');

  useEffect(() => {
    const input = folderInputRef.current;
    if (!input) return;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
  }, []);

  useEffect(() => {
    if (open !== 'ref') return;
    const close = (e: MouseEvent) => {
      if (!refMenuWrap.current?.contains(e.target as Node)) setOpen('');
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen('');
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const onPickLocalFolder = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!raw.length) return;
    const media = raw.filter(
      (f) =>
        f.type.startsWith('video/') ||
        f.type.startsWith('image/') ||
        /\.(mp4|mov|webm|mkv|avi|m4v|jpg|jpeg|png|webp|gif)$/i.test(f.name),
    );
    const chosen = media.length ? media : raw;
    const rel = (chosen[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const folderName = rel.includes('/') ? rel.split('/')[0] : '本机素材文件夹';
    setAttachedFolder({
      folderName,
      fileNames: chosen.slice(0, 5).map((f) => f.name),
      totalCount: chosen.length,
    });
    notify(`已选择本机文件夹「${folderName}」（共 ${chosen.length} 个素材）`);
    area.current?.focus();
  };

  const search = (asked: string): Hit[] => {
    const words = asked
      .replace(/@\S+/g, ' ')
      .split(/[\s,，。？?、]+/)
      .map((w) => w.trim().toLowerCase())
      .filter((w) => w.length >= 1);
    const mentioned = [...asked.matchAll(/@(\S+)/g)].map((m) => m[1].toLowerCase());
    if (!words.length && !mentioned.length) return [];
    const match = (name: string) => {
      const n = name.toLowerCase().replace(/\s+/g, '');
      return mentioned.some((m) => n === m) || words.some((w) => n.includes(w));
    };
    return [
      ...products
        .filter((p) => match(p.group.productName))
        .map((p) => ({ kind: '商品', name: p.group.productName, to: `/products/${p.anchorId}` })),
      ...projects
        .filter((p) => match(p.name))
        .map((p) => ({ kind: '项目', name: p.name, to: `/p/${p.id}` })),
      ...refs
        .filter((r) => match(r.name))
        .map((r) => ({ kind: '参考视频', name: r.name, to: `/references/${r.assetId}` })),
    ].slice(0, 8);
  };

  const current = SKILLS.find((x) => x.key === skill);
  const [sending, setSending] = useState(false);

  const submit = async (overrideText?: string, overrideMode?: AgentMode) => {
    const rawText = (overrideText ?? text).trim();
    const useMode = overrideMode ?? agentMode;
    if (!overrideText && current) {
      const q = rawText.replace(/@\S+/g, '').trim();
      navigate(
        current.key === 'break' && q ? `${current.to}?q=${encodeURIComponent(q)}` : current.to,
      );
      return;
    }
    const folderHint =
      !overrideText && attachedFolder
        ? `【本机文件夹：${attachedFolder.folderName} · ${attachedFolder.fileNames.join('、')}${attachedFolder.totalCount > attachedFolder.fileNames.length ? ` 等 ${attachedFolder.totalCount} 个素材` : ''}】`
        : '';
    const catalogHint =
      !overrideText && pickedCatalog.length > 0
        ? `【已选商品：${pickedCatalog
            .map((c) =>
              c.level === 'SPU'
                ? `SPU ${c.productName}（${c.spuCode} 整款）`
                : `SKU ${c.productName}·${c.specLabel}（${c.skuCode || ''}）`,
            )
            .join('、')}】`
        : '';
    const attachments = [catalogHint, folderHint].filter(Boolean).join(' ');
    const t = rawText
      ? attachments
        ? `${rawText} ${attachments}`
        : rawText
      : attachments
        ? `结合 ${attachments}，帮我提炼卖点差异与爆款视频方向`
        : '';
    if (!t || sending) return;
    setSending(true);
    seq.current += 2;
    const aid = `a${seq.current}`;
    setMessages((m) => [
      ...m,
      { id: `u${seq.current - 1}`, role: 'user', text: t, hits: [] },
      {
        id: aid,
        role: 'assistant',
        agentMode: useMode,
        text:
          useMode === 'creative'
            ? '正在检索可用于创作的商品和投放记录…'
            : '正在检索当前客户空间的商品、项目与投放数据…',
        hits: [],
      },
    ]);
    if (!overrideText) {
      setText('');
      setAttachedFolder(null);
      setPickedCatalog([]);
    }
    try {
      const r = await post<{
        summary: string;
        elapsedMs: number;
        hits: Hit[];
        table?: { columns: string[]; rows: string[][] };
        directions?: CreativeDirection[];
        actions?: { label: string; to: string }[];
      }>(`/clients/${client.id}/assistant/chat`, { message: t, mode: useMode });
      setMessages((m) =>
        m.map((x) =>
          x.id === aid
            ? {
                ...x,
                text: r.summary,
                brief: useMode === 'creative' ? t : undefined,
                productId: !overrideText && pickedCatalog.length === 1 ? pickedCatalog[0].anchorId : undefined,
                hits: r.hits ?? [],
                table: r.table,
                directions: r.directions,
                actions: r.actions,
                elapsedMs: r.elapsedMs,
              }
            : x,
        ),
      );
    } catch (e) {
      const found = search(t);
      setMessages((m) =>
        m.map((x) =>
          x.id === aid
            ? {
                ...x,
                text: `${friendlyError(e)} 已先为你检索本地空间：${found.length ? `匹配到 ${found.length} 条相关内容` : `暂未匹配到与「${t}」直接关联的记录`}`,
                hits: found,
                elapsedMs: 1,
              }
            : x,
        ),
      );
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    const t = threadRef.current;
    if (t) t.scrollTop = t.scrollHeight;
  }, [messages.length]);

  useEffect(() => {
    onThreadChange?.(messages.length);
  }, [messages.length, onThreadChange]);

  const mention = (name: string) => {
    setText((cur) => {
      const base = cur.replace(/@$/, '').trimEnd();
      return `${base}${base ? ' ' : ''}@${name.replace(/\s+/g, '')} `;
    });
    setOpen('');
    area.current?.focus();
  };

  const productItems = products.length ? (
    products.slice(0, 12).map((p) => (
      <button
        key={p.key}
        type="button"
        role="menuitem"
        onClick={() => mention(p.group.productName)}
      >
        <I n="box" size="sm" />
        <span>{p.group.productName}</span>
      </button>
    ))
  ) : (
    <span className="ctl-empty">商品库还没有商品</span>
  );

  return (
    <>
      {messages.length > 0 && (
        <div className="chat-thread-wrap">
          <div className="chat-thread" ref={threadRef} aria-live="polite" aria-label="对话记录">
            {messages.map((m) => (
              <div
                key={m.id}
                ref={(el) => {
                  msgRefs.current[m.id] = el;
                }}
                className={`msg ${m.role === 'user' ? 'is-user' : 'is-ai'}`}
              >
                {m.role === 'user' ? (
                  <div className="msg-bubble">{m.text}</div>
                ) : (
                  <div className="msg-ai-body">
                    <div className="ai-status">
                      <I n="bot" size="xs" />
                      <span>
                        {m.agentMode === 'creative' ? '营销创意 Agent' : '数据检索 Agent'}
                        {m.directions?.length
                          ? ` · 生成 ${m.directions.length} 套创意方向`
                          : ` · 命中 ${m.hits.length} 条`}
                        {m.elapsedMs ? ` · ${m.elapsedMs}ms` : ''}
                      </span>
                    </div>
                    <p>{m.text}</p>
                    {m.brief && (
                      <div className="ai-actions">
                        <Link className="ai-chip" to={'/p/new?mode=pro' + (m.productId ? '&product=' + encodeURIComponent(m.productId) : '')}
                          state={{studio:{approach:m.brief,ratio:'9:16',resolution:'720p',family:'seedance-2.5'}}}>
                          带入创作要求，核对商品后生成方向 ›
                        </Link>
                      </div>
                    )}
                    {m.directions && m.directions.length > 0 && (
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                          gap: 10,
                          margin: '10px 0',
                        }}
                      >
                        {m.directions.map((d) => (
                          <div
                            key={d.id}
                            style={{
                              border: '1px solid rgba(15, 23, 42, 0.1)',
                              borderRadius: 12,
                              padding: 12,
                              background: 'rgba(255, 255, 255, 0.88)',
                              display: 'grid',
                              gap: 6,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                              <b style={{ fontSize: 13 }}>{d.title}</b>
                              <span
                                style={{
                                  fontSize: 11,
                                  padding: '2px 7px',
                                  borderRadius: 999,
                                  background: 'rgba(15,23,42,0.06)',
                                  color: '#0f172a',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {d.hook}
                              </span>
                            </div>
                            <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.5 }}>{d.angle}</div>
                            <div style={{ fontSize: 11, color: '#64748b' }}>目标人群：{d.audience}</div>
                            <Link
                              to={d.to}
                              style={{
                                marginTop: 4,
                                fontSize: 12,
                                fontWeight: 600,
                                color: '#0f172a',
                                textDecoration: 'none',
                              }}
                            >
                              用此方向一键建项目 ›
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}
                    {m.table && m.table.rows.length > 0 && (
                      <div className="ai-table" role="table">
                        <div className="ai-row is-head" role="row">
                          {m.table.columns.map((c) => (
                            <span key={c}>{c}</span>
                          ))}
                        </div>
                        {m.table.rows.map((r, i) => (
                          <div className="ai-row" role="row" key={i}>
                            {r.map((c, j) => (
                              <span key={j} className={j > 0 ? 'num' : ''}>
                                {c}
                              </span>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                    {m.hits.length > 0 && (
                      <ul className="ast-hits-list">
                        {m.hits.map((hit) => (
                          <li key={hit.kind + hit.to}>
                            <button type="button" onClick={() => navigate(hit.to)}>
                              <small>{hit.kind}</small>
                              <span>{hit.name}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {!!m.actions?.length && (
                      <div className="ai-actions">
                        {m.actions.map((a) => (
                          <Link key={a.label} className="ai-chip" to={a.to}>
                            {a.label} ›
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          <ChatNodeRail
            items={messages.map((m) => ({
              id: m.id,
              role: m.role,
              senderLabel: m.role === 'user' ? '你' : m.agentMode === 'creative' ? '营销创意 Agent' : '数据检索 Agent',
              preview: m.text,
            }))}
            scrollContainerRef={threadRef}
            getMessageElement={(id) => msgRefs.current[id] || null}
          />
        </div>
      )}
      {messages.length > 0 && modes && (
        <nav className="chat-modes" aria-label="创作方式">
          {modes.map((m) => (
            <Link key={m.title} className="cm-card" to={m.to} title={m.flow}>
              <I n={m.icon} size="sm" />
              <span>{m.title}</span>
            </Link>
          ))}
        </nav>
      )}
      <form
        className={`composer${messages.length ? ' is-compact' : ''}`}
        aria-label="光影云智能助手"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="composer-top">
          <div className="ctl-wrap" ref={refMenuWrap}>
            <button
              type="button"
              className="ref-slot"
              title="选择参考视频库或本机素材文件夹"
              aria-haspopup="menu"
              aria-expanded={open === 'ref'}
              onClick={() => setOpen(open === 'ref' ? '' : 'ref')}
            >
              <I n={attachedFolder ? 'folder' : 'plus'} />
              <span>{attachedFolder ? `已选 ${attachedFolder.totalCount} 个` : '参考素材'}</span>
            </button>
            <input
              ref={folderInputRef}
              type="file"
              hidden
              multiple
              onChange={onPickLocalFolder}
            />
            {open === 'ref' && (
              <div className="ctl-pop" role="menu" aria-label="选择参考素材来源">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen('');
                    navigate('/references');
                  }}
                >
                  <I n="film" size="sm" />
                  <span>
                    参考视频库
                    <small>前往参考视频库挑选或拆解爆款视频</small>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen('');
                    folderInputRef.current?.click();
                  }}
                >
                  <I n="folder" size="sm" />
                  <span>
                    本机文件夹选择
                    <small>从本机电脑选择素材文件夹导入参考</small>
                  </span>
                </button>
              </div>
            )}
          </div>
          <textarea
            ref={area}
            className="composer-input"
            aria-label="描述你的想法或要查的数据"
            value={text}
            placeholder={
              agentMode === 'creative'
                ? '用大白话描述想卖的商品、目标人群和推广目的，或输入 @ 引用商品，让 AI 帮你想 3 套爆款方向…'
                : '查近 7 天千川跑量素材、商品分析状态或历史项目，输入 @ 可直接引用商品'
            }
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value.endsWith('@')) setOpen('at');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
            }}
          />
        </div>

        <div className="mention-row">
          <div className="ctl-wrap">
            <button
              type="button"
              className="mention-tag"
              aria-label="引用商品"
              aria-expanded={open === 'at'}
              onClick={() => setOpen(open === 'at' ? '' : 'at')}
            >
              <I n="at" size="xs" />
              <span>引用商品</span>
            </button>
            {open === 'at' && (
              <div className="ctl-pop" role="menu" aria-label="引用商品">
                {productItems}
              </div>
            )}
          </div>
          {pickedCatalog.map((item) => (
            <span
              key={item.id}
              className="skill-on"
              title={
                item.level === 'SPU'
                  ? `SPU 整款：${item.productName}（${item.spuCode}）`
                  : `SKU 单品：${item.productName} · ${item.specLabel}（${item.skuCode || ''}）`
              }
            >
              <I n="box" size="xs" />
              {item.level === 'SPU'
                ? `SPU · ${item.productName}`
                : `SKU · ${item.productName}（${item.specLabel}）`}
              <button
                type="button"
                aria-label={`移除 ${item.productName}`}
                onClick={() => setPickedCatalog((prev) => prev.filter((x) => x.id !== item.id))}
              >
                ×
              </button>
            </span>
          ))}
          {attachedFolder && (
            <span className="skill-on" title={attachedFolder.fileNames.join('、')}>
              <I n="folder" size="xs" />
              {attachedFolder.folderName}（{attachedFolder.totalCount} 个素材）
              <button
                type="button"
                aria-label="移除本机文件夹素材"
                onClick={() => setAttachedFolder(null)}
              >
                ×
              </button>
            </span>
          )}
          {current && (
            <span className="skill-on">
              <I n={current.icon} size="xs" />
              {current.label}
              <button type="button" aria-label="取消技能" onClick={() => setSkill(null)}>
                ×
              </button>
            </span>
          )}
          {messages.length > 0 && (
            <button
              type="button"
              className="mention-tag"
              style={{ marginLeft: 'auto' }}
              onClick={() => setMessages([])}
            >
              开启新对话
            </button>
          )}
        </div>

        <div className="composer-foot">
          <div className="foot-left">
            <Pop
              label="切换助手模式"
              icon="bot"
              text={agentMode === 'creative' ? '营销创意 Agent' : '数据检索 Agent'}
              open={open === 'agent'}
              onOpen={opener('agent')}
            >
              <button
                type="button"
                role="menuitemradio"
                aria-checked={agentMode === 'creative'}
                onClick={() => {
                  setAgentMode('creative');
                  setOpen('');
                }}
              >
                <I n="spark" size="sm" />
                <span>
                  营销创意 Agent
                  <small>大白话聊创意，多轮打磨方向并一键开拍</small>
                </span>
              </button>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={agentMode === 'data'}
                onClick={() => {
                  setAgentMode('data');
                  setOpen('');
                }}
              >
                <I n="search" size="sm" />
                <span>
                  数据检索 Agent
                  <small>检索商品档案、项目进度与千川投流 ROI</small>
                </span>
              </button>
            </Pop>
            <div className="ctl-wrap">
              <button
                type="button"
                className="ctl-pill"
                aria-label="打开商品库选择 SPU 或 SKU"
                aria-haspopup="dialog"
                aria-expanded={spuModalOpen}
                onClick={() => {
                  setOpen('');
                  setSpuModalOpen(true);
                }}
              >
                <I n="box" size="sm" />
                <span>
                  {pickedCatalog.length > 0
                    ? `SPU / SKU（已选 ${pickedCatalog.length}）`
                    : 'SPU / SKU 商品'}
                </span>
                <I n="chev-d" size="xs" />
              </button>
            </div>
            <Pop
              label="技能"
              icon="skill"
              text={current ? current.label : '技能'}
              open={open === 'skill'}
              onOpen={opener('skill')}
            >
              {SKILLS.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  role="menuitemradio"
                  aria-checked={skill === s.key}
                  onClick={() => {
                    setSkill(skill === s.key ? null : s.key);
                    setOpen('');
                  }}
                >
                  <I n={s.icon} size="sm" />
                  <span>
                    {s.label}
                    <small>{s.hint}</small>
                  </span>
                </button>
              ))}
            </Pop>
          </div>
          <div className="foot-right">
            <button
              type="submit"
              className="send-btn"
              aria-label={current ? '进入技能页' : '发送'}
              disabled={(!current && !text.trim() && !attachedFolder && pickedCatalog.length === 0) || sending}
            >
              <I n="up" />
            </button>
          </div>
        </div>
      </form>

      {spuModalOpen && (
        <SpuSkuPickerModal
          initial={pickedCatalog}
          onClose={() => setSpuModalOpen(false)}
          onConfirm={(items) => {
            setPickedCatalog(items);
            setSpuModalOpen(false);
            if (items.length > 0) {
              const spuN = items.filter((x) => x.level === 'SPU').length;
              const skuN = items.filter((x) => x.level === 'SKU').length;
              notify(`已从商品库选中 ${spuN} 个 SPU 整款、${skuN} 个 SKU 单品规格`);
            }
            area.current?.focus();
          }}
        />
      )}

      {messages.length === 0 && (
        <div style={{ display: 'grid', gap: 10 }}>
          <div className="quick-pills" aria-label="快捷大白话创意指令">
            {CREATIVE_STARTERS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="q-pill"
                onClick={() =>
                  void submit(prompt, prompt.includes('千川') ? 'data' : 'creative')
                }
              >
                <I n="spark" size="sm" />
                <span>{prompt}</span>
              </button>
            ))}
          </div>
          <div className="quick-pills" aria-label="常用工作台入口">
            {SKILLS.map((s) => (
              <Link key={s.key} className="q-pill" to={s.to} title={s.hint}>
                <I n={s.icon} size="sm" />
                <span>{s.label}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
