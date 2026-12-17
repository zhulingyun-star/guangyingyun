import QuickFilter from '../../gy/QuickFilter';
import GySelect from '../../gy/Select';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { friendlyError, post, put, request } from '../../api';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useData, useWorkspace } from '../../components/UI';
import type { Preset } from '../../types';
import { Btn, Dialog } from '../../gy/ui';
import { I, type IconName } from '../../dz/Icon';
import { Pager } from '../../dz/Pager';
import { MemeDialog } from '../references/HotMemes';
import KnowledgeServices, { type RulePrefill } from './KnowledgeServices';
import './knowledgeServices.css';
import {
  GUARD_KIND,
  useCanEditKnowledge,
  useGuardWords,
  useMemes,
  useRefreshLists,
  type GuardKind,
  type Meme,
} from './lists';

type Cat = 'all' | 'algo' | 'brand' | 'ops';
type Service = 'documents' | 'graph' | 'api' | 'logs';
const CATS: { key: Cat; label: string; icon: IconName }[] = [
  { key: 'all', label: '全部知识', icon: 'doc' },
  { key: 'algo', label: '平台算法规则', icon: 'tag' },
  { key: 'brand', label: '品牌调性与防串牌', icon: 'shield' },
  { key: 'ops', label: '运营自设话术', icon: 'msg' },
];
/** 规则的三类（设计稿 knote.is-algo / is-hard / is-ops 三种底色）；没分类的规则归运营自设 */
type RuleCat = 'ALGO' | 'BRAND' | 'OPS';
const ruleCat = (r: Preset): RuleCat =>
  r.category === 'ALGO' || r.category === 'BRAND' ? r.category : 'OPS';
const CAT_OF: Record<RuleCat, Exclude<Cat, 'all'>> = { ALGO: 'algo', BRAND: 'brand', OPS: 'ops' };
const RULE_LABEL: Record<RuleCat, string> = { ALGO: '平台算法', BRAND: '品牌硬规则', OPS: '运营话术' };
const RULE_CLASS: Record<RuleCat, string> = { ALGO: 'is-algo', BRAND: 'is-hard', OPS: 'is-ops' };
const SERVICES: { key: Service; label: string; icon: IconName; empty: string }[] = [
  {
    key: 'documents',
    label: '原文档',
    icon: 'doc',
    empty: '上传的话术文档会直接变成一条创作规则（在「创作规则」里），原文件不单独保存。',
  },
  { key: 'graph', label: '知识图谱', icon: 'graph', empty: '知识图谱还没接入。' },
  { key: 'api', label: '接口服务', icon: 'plug', empty: '知识库的对外接口还没开放。' },
  { key: 'logs', label: '问答记录', icon: 'msg', empty: 'AI 问答还没接入，所以还没有问答记录。' },
];
const NOTE_CLASS: Record<GuardKind, string> = {
  PLATFORM: '',
  BRAND: ' is-brand',
  USER: ' is-user',
};
const md = (iso?: string) => (iso ? iso.slice(5, 10) : '');

type Entry =
  | { type: 'rule'; id: string; title: string; on: boolean; date: string; rule: Preset }
  | { type: 'meme'; id: string; title: string; on: boolean; date: string; meme: Meme };

/**
 * 知识库（设计稿 v-knowledge）：左栏知识分类 + 知识服务，右边防串牌黑名单便签和知识便签卡。
 * 都是真数据：创作规则（写脚本和出片时会带上）、防串牌黑名单、团队维护的热梗。
 */
export default function Knowledge() {
  const { client, notify } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const canEdit = useCanEditKnowledge();
  const presets = useData<Preset[]>('presets');
  const guards = useGuardWords();
  const memes = useMemes();
  const refreshLists = useRefreshLists();
  // 左栏「原文档」角标：上传的原文档数量
  const docList = useQuery({
    queryKey: [client.id, 'kdocs'],
    queryFn: () =>
      request<{ id: string; name: string; sizeBytes: number; at: string }[]>(
        `/clients/${client.id}/knowledge/documents`,
      ),
  });
  const docCount = docList.data?.length ?? 0;
  const cache = useQueryClient();
  const [editRule, setEditRule] = useState<Preset | 'new' | { prefill: RulePrefill } | null>(null);
  const [editMeme, setEditMeme] = useState<Meme | 'new' | null>(null);
  const [askDraft, setAskDraft] = useState<string | null>(null);
  const [uploadSignal, setUploadSignal] = useState(0);
  const [createKeySignal, setCreateKeySignal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const file = useRef<HTMLInputElement>(null);
  const service = params.get('view') as Service | null;
  const svc = SERVICES.find((s) => s.key === service);
  const cat: Cat = (CATS.find((c) => c.key === params.get('cat'))?.key ?? 'all') as Cat;
  const go = (next: Record<string, string | null>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    setParams(p, { replace: true });
    setPage(1);
  };

  const rules = (presets.data ?? []).filter((p) => p.kind === 'RULE');
  const memeList = memes.data ?? [];
  const words = guards.data ?? [];
  const [compact,setCompact]=useState(false);
  const [filter,setFilter]=useState('');
  const term=filter.trim().toLowerCase();
  const guardMatches=(cat==='all'||cat==='brand') ? words.filter(g=>[g.word,g.note].join(' ').toLowerCase().includes(term)).length : 0;
  const source: Entry[] = [
    ...rules
      .filter((r) => cat === 'all' || CAT_OF[ruleCat(r)] === cat)
      .map((r) => ({
        type: 'rule' as const,
        id: r.id,
        title: r.name,
        on: r.enabled,
        date: r.updatedAt ?? '',
        rule: r,
      })),
    ...(cat === 'all' || cat === 'ops'
      ? memeList.map((m) => ({
          type: 'meme' as const,
          id: m.id,
          title: m.name,
          on: true,
          date: m.updatedAt,
          meme: m,
        }))
      : []),
  ];
  const entries = source.filter(e=>[e.title,...(e.type==='rule' ? [e.rule.content] : [e.meme.meaning,e.meme.fit,...e.meme.tags])].join(' ').toLowerCase().includes(term));
  const ofCat = (c: RuleCat) => rules.filter((r) => ruleCat(r) === c).length;
  const counts: Record<Cat, number> = {
    all: rules.length + memeList.length + words.length,
    algo: ofCat('ALGO'),
    brand: ofCat('BRAND') + words.length,
    ops: ofCat('OPS') + memeList.length,
  };
  const shown = entries.slice((page - 1) * size, page * size);
  const loading = presets.isPending || memes.isPending;
  const title = svc ? svc.label : CATS.find((c) => c.key === cat)!.label;

  /** 上传话术文档：读出文本存成一条创作规则（只认纯文本；PDF、Word 还解析不了） */
  const upload = async (f: File | undefined) => {
    if (!f) return;
    if (!/\.(txt|md)$/i.test(f.name) && !f.type.startsWith('text/')) {
      notify('现在只能上传 .txt 或 .md 文本；PDF、Word 请先复制成文本');
      return;
    }
    const text = (await f.text()).trim();
    if (!text) return notify('文档是空的');
    if (text.length > 10000) return notify('文档太长了，一条规则最多 1 万字，请拆开上传');
    try {
      await post(`/clients/${client.id}/presets`, {
        name: f.name.replace(/\.[^.]+$/, '').slice(0, 100),
        kind: 'RULE',
        content: text,
        enabled: true,
      });
      await presets.refetch();
      notify(`「${f.name}」已存成创作规则`);
      go({ cat: 'ops' });
    } catch (e) {
      notify((e as Error).message);
    }
  };

  return (
    <section className="dz-view view-knowledge">
      <div className="body-frame">
        <aside className="kside">
          <button
            type="button"
            className="btn-upload"
            disabled={!canEdit}
            title={canEdit ? '上传 .txt / .md，存成一条创作规则' : '只有管理员和组长可以改知识库'}
            onClick={() => file.current?.click()}
          >
            <I n="upload" size="sm" />
            <span>上传话术文档</span>
          </button>
          <input
            ref={file}
            type="file"
            hidden
            accept=".txt,.md,text/plain,text/markdown"
            aria-label="选择话术文档"
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <p className="kside-label">
            知识分类
            {canEdit && (
              <button
                type="button"
                className="kside-add"
                aria-label="新建规则"
                title="新建规则"
                onClick={() => setEditRule('new')}
              >
                <I n="plus" size="xs" />
              </button>
            )}
          </p>
          <nav aria-label="知识分类">
            {CATS.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`kside-item${!svc && cat === c.key ? ' is-active' : ''}`}
                aria-current={!svc && cat === c.key ? 'true' : undefined}
                onClick={() => go({ cat: c.key === 'all' ? null : c.key })}
              >
                <I n={c.icon} size="sm" />
                <span className="lbl">{c.label}</span>
                <span className="cnt num">{counts[c.key]}</span>
              </button>
            ))}
          </nav>
          <div className="kside-divider" />
          <p className="kside-label">知识服务</p>
          <nav aria-label="知识服务">
            {SERVICES.map((s) => (
              <button
                key={s.key}
                type="button"
                className={`kside-item${service === s.key ? ' is-active' : ''}`}
                aria-current={service === s.key ? 'page' : undefined}
                onClick={() => go({ view: s.key })}
              >
                <I n={s.icon} size="sm" />
                <span className="lbl">{s.label}</span>
                {s.key === 'documents' && !!docCount && (
                  <span className="badge-amber num">{docCount}</span>
                )}
              </button>
            ))}
          </nav>
        </aside>

        <main className="kmain">
          <div className="main-head">
            <h1 className="page-title">
              {title}{' '}
              {!svc && (
                <em className="num" aria-hidden="true">
                  {term ? entries.length+guardMatches : counts[cat]}
                </em>
              )}
            </h1>
            <div className="k-actions">
              {svc?.key === 'documents' && canEdit && (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setUploadSignal((n) => n + 1)}
                >
                  <I n="upload" size="sm" />
                  <span>上传原文档</span>
                </button>
              )}
              {svc?.key === 'api' && canEdit && (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setCreateKeySignal((n) => n + 1)}
                >
                  <I n="plus" size="sm" />
                  <span>新建 API 密钥</span>
                </button>
              )}
              <button type="button" className="btn-dark" onClick={() => setAskDraft('')}>
                <I n="bot" size="sm" />
                <span>AI 问答</span>
              </button>
            </div>
          </div>

          {svc ? (
            <KnowledgeServices
              service={svc.key}
              canEdit={canEdit}
              uploadSignal={uploadSignal}
              createKeySignal={createKeySignal}
              onPromoteRule={(prefill) => setEditRule({ prefill })}
              onAskPrefill={(question) => setAskDraft(question)}
            />
          ) : (
            <>
              <div className="gy-filterline">
                <div className="ar-switch">
                  <button aria-pressed={!compact} onClick={()=>setCompact(false)}>卡片</button>
                  <button aria-pressed={compact} onClick={()=>setCompact(true)}>列表</button>
                </div>
                <QuickFilter label="搜索规则、热梗或禁用词" value={filter} change={v=>{setPage(1);setFilter(v)}}/>
                {!!term && <span role="status">匹配 {entries.length+guardMatches} 条</span>}
              </div>
              {(cat === 'all' || cat === 'brand') && <GuardNotes canEdit={canEdit} term={term} />}
              {(
                <section className="table-card">
                  <div className={compact?"kb-notes ar-compact":"kb-notes"} role="list" aria-label="知识条目">
                    {shown.map((e) => (
                      <button
                        key={`${e.type}-${e.id}`}
                        type="button"
                        role="listitem"
                        className={`knote ${e.type === 'rule' ? RULE_CLASS[ruleCat(e.rule)] : 'is-ops'}`}
                        title={e.type === 'rule' ? e.rule.content : e.meme.meaning || e.meme.fit}
                        aria-label={`${canEdit ? '修改' : '查看'} ${e.title}`}
                        onClick={() =>
                          e.type === 'rule' ? setEditRule(e.rule) : canEdit && setEditMeme(e.meme)
                        }
                      >
                        <span className="knote-top">
                          <span className="knote-lvl">
                            {e.type === 'rule' ? RULE_LABEL[ruleCat(e.rule)] : '运营热梗'}
                          </span>
                          {e.type === 'rule' ? (
                            <span className="knote-hits num">召回 {e.rule.recalls ?? 0}</span>
                          ) : (
                            e.meme.tags.length > 0 && (
                              <span className="knote-hits">{e.meme.tags.slice(0, 2).join(' · ')}</span>
                            )
                          )}
                        </span>
                        <span className="knote-title">{e.title}</span>
                        <span className="ar-summary">{e.type==='rule'?e.rule.content:e.meme.meaning || e.meme.fit}</span>
                        <span className="knote-foot">
                          <span
                            className={`st ${!e.on ? 'is-off' : e.type === 'rule' && e.rule.level === 'MUST' ? 'is-must' : 'is-ok'}`}
                          >
                            <i />
                            {!e.on ? '已停用' : e.type === 'rule' && e.rule.level === 'MUST' ? '必达' : '生效中'}
                          </span>
                          <span className="knote-date num">{md(e.date)}</span>
                        </span>
                      </button>
                    ))}
                    {!shown.length && !(term && guardMatches) && (
                      <p className="k-none">
                        {loading
                          ? '正在加载…'
                          : term ? '未找到匹配内容，试试更短的关键词。' : cat === 'all'
                            ? '知识库还是空的。可以上传话术文档，或者新建一条规则。'
                            : '这一类还没有知识。新建规则时选好分类，就会出现在这里。'}
                      </p>
                    )}
                  </div>
                  {entries.length > 0 && (
                    <Pager
                      total={entries.length}
                      page={page}
                      size={size}
                      sizes={[10, 20]}
                      onPage={setPage}
                      onSize={(n) => {
                        setSize(n);
                        setPage(1);
                      }}
                    />
                  )}
                </section>
              )}
            </>
          )}
        </main>
      </div>
      {askDraft !== null && (
        <AskDialog
          initialQuestion={askDraft}
          onClose={() => setAskDraft(null)}
          onAnswered={() => void cache.invalidateQueries({ queryKey: [client.id, 'qa-logs'] })}
        />
      )}
      {editRule && (
        <RuleDialog
          rule={editRule === 'new' || 'prefill' in editRule ? null : editRule}
          prefill={editRule !== 'new' && 'prefill' in editRule ? editRule.prefill : null}
          canEdit={canEdit}
          onClose={() => setEditRule(null)}
          onSaved={() => {
            void presets.refetch();
            void cache.invalidateQueries({ queryKey: [client.id, 'kgraph'] });
          }}
        />
      )}
      {editMeme && (
        <MemeDialog
          meme={editMeme === 'new' ? null : editMeme}
          onClose={() => {
            setEditMeme(null);
            void refreshLists('memes');
          }}
        />
      )}
    </section>
  );
}

/** 防串牌黑名单便签：每个词一张签，按层级（平台 / 品牌 / 团队自定）上色；可以加、删 */
function GuardNotes({ canEdit, term }: { canEdit: boolean; term:string }) {
  const { client, notify } = useWorkspace();
  const q = useGuardWords();
  const refresh = useRefreshLists();
  const [word, setWord] = useState('');
  const [kind, setKind] = useState<GuardKind>('BRAND');
  const [busy, setBusy] = useState(false);
  const items = (q.data ?? []).filter(g=>[g.word,g.note].join(' ').toLowerCase().includes(term));
  const add = async () => {
    const w = word.trim();
    if (w.length < 2) return notify('至少 2 个字，太短会误伤正常台词');
    setBusy(true);
    try {
      await post(`/clients/${client.id}/guard-words`, { word: w, kind, note: '' });
      setWord('');
      await refresh('guard-words');
      notify(`「${w}」已加入防串牌黑名单`);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string, w: string) => {
    try {
      await request(`/clients/${client.id}/guard-words/${id}`, { method: 'DELETE' });
      await refresh('guard-words');
      notify(`「${w}」已移出黑名单`);
    } catch (e) {
      notify((e as Error).message);
    }
  };
  return (
    <section className="bl-notes" aria-label="防串牌黑名单">
      <div className="bl-notes-head">
        <span className="bl-label">
          <I n="ban" size="sm" />
          <span>防串牌黑名单</span>
        </span>
        <span className="muted" title="分镜和出片词里出现会被标成「防串牌」">按知识层级分签</span>
      </div>
      <div className="notes-grid">
        {items.map((g) => (
          <div key={g.id} className={`note${NOTE_CLASS[g.kind] ?? ''}`}>
            <span className="note-type">
              <i />
              {GUARD_KIND[g.kind] ?? g.kind}
            </span>
            <p>{g.note ? `${g.note}：${g.word}` : g.word}</p>
            {canEdit && (
              <button
                type="button"
                className="note-x"
                aria-label={`把 ${g.word} 移出黑名单`}
                onClick={() => void remove(g.id, g.word)}
              >
                ×
              </button>
            )}
          </div>
        ))}
        {canEdit && (
          <form
            className="note is-new"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <GySelect
              className="note-kind"
              aria-label="黑名单层级"
              value={kind}
              onChange={(e) => setKind(e.target.value as GuardKind)}
            >
              {(Object.keys(GUARD_KIND) as GuardKind[]).map((k) => (
                <option key={k} value={k}>
                  {GUARD_KIND[k]}
                </option>
              ))}
            </GySelect>
            <input
              aria-label="不能出现的词"
              placeholder="不能出现的词，回车加入"
              maxLength={40}
              value={word}
              disabled={busy}
              onChange={(e) => setWord(e.target.value)}
            />
          </form>
        )}
        {!items.length && !canEdit && <p className="k-none">还没有黑名单词。</p>}
      </div>
    </section>
  );
}

/** 创作规则：名字、内容、是否启用；启用的规则写脚本和出片时会带上 */
function RuleDialog({
  rule,
  prefill,
  canEdit,
  onClose,
  onSaved,
}: {
  rule: Preset | null;
  prefill?: RulePrefill | null;
  canEdit: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { client, notify } = useWorkspace();
  const [name, setName] = useState(rule?.name ?? prefill?.name ?? '');
  const [content, setContent] = useState(rule?.content ?? prefill?.content ?? '');
  const [enabled, setEnabled] = useState(rule?.enabled ?? true);
  const [category, setCategory] = useState<RuleCat>(
    rule ? ruleCat(rule) : prefill?.category ?? 'OPS',
  );
  const [level, setLevel] = useState<'MUST' | 'ON'>(rule?.level === 'MUST' ? 'MUST' : 'ON');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    if (!name.trim() || !content.trim()) return setErr('名字和内容都要写');
    setBusy(true);
    setErr('');
    const body = { name: name.trim(), kind: 'RULE', content: content.trim(), enabled, category, level };
    try {
      if (rule) await put(`/clients/${client.id}/presets/${rule.id}`, body);
      else await post(`/clients/${client.id}/presets`, body);
      onSaved();
      notify(rule ? '规则已保存' : '已转为生效创作规则');
      onClose();
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      title={!canEdit ? '创作规则' : rule ? '修改创作规则' : '新建创作规则'}
      onClose={onClose}
      width={620}
      footer={
        canEdit ? (
          <>
            <Btn onClick={onClose}>取消</Btn>
            <Btn variant="primary" busy={busy} onClick={() => void save()}>
              保存
            </Btn>
          </>
        ) : (
          <Btn onClick={onClose}>关闭</Btn>
        )
      }
    >
      <div className="gy-memes-form">
        <label>
          <span>规则名称</span>
          <input
            maxLength={100}
            value={name}
            disabled={!canEdit}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          <span>知识分类</span>
          <GySelect
            value={category}
            disabled={!canEdit}
            onChange={(e) => setCategory(e.target.value as RuleCat)}
          >
            {(Object.keys(RULE_LABEL) as RuleCat[]).map((k) => (
              <option key={k} value={k}>
                {RULE_LABEL[k]}
              </option>
            ))}
          </GySelect>
        </label>
        <label>
          <span>约束级别</span>
          <GySelect
            value={level}
            disabled={!canEdit}
            onChange={(e) => setLevel(e.target.value as 'MUST' | 'ON')}
          >
            <option value="ON">生效中（参考）</option>
            <option value="MUST">必达（每条成片都要满足）</option>
          </GySelect>
        </label>
        <label>
          <span>规则内容</span>
          <textarea
            rows={8}
            maxLength={10000}
            value={content}
            disabled={!canEdit}
            onChange={(e) => setContent(e.target.value)}
          />
        </label>
        <label className="gy-check">
          <input
            type="checkbox"
            checked={enabled}
            disabled={!canEdit}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          <span>启用（写脚本和出片时带上这条规则）</span>
        </label>
        {err && (
          <p className="gy-memes-err" role="alert">
            {err}
          </p>
        )}
      </div>
    </Dialog>
  );
}

/** AI 问答：POST /knowledge/ask，基于当前客户真实规则/黑名单/热梗作答并落日志 */
function AskDialog({
  initialQuestion = '',
  onClose,
  onAnswered,
}: {
  initialQuestion?: string;
  onClose: () => void;
  onAnswered?: () => void;
}) {
  const { client } = useWorkspace();
  const [q, setQ] = useState(initialQuestion);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ text: string; hits: number; elapsedMs: number } | null>(
    null,
  );
  const ask = async () => {
    if (!q.trim() || busy) return;
    setBusy(true);
    try {
      const r = await post<{ answer: string; hits: number; elapsedMs: number }>(
        `/clients/${client.id}/knowledge/ask`,
        { question: q.trim() },
      );
      setAnswer({ text: r.answer, hits: r.hits, elapsedMs: r.elapsedMs });
      onAnswered?.();
    } catch (e) {
      setAnswer({ text: friendlyError(e), hits: 0, elapsedMs: 0 });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title="AI 问答" onClose={onClose}>
      <div className="ask-box">
        <textarea
          className="ask-input"
          placeholder="问知识库：规则、防串牌黑名单、热梗、原文档里写了什么…"
          rows={3}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void ask();
            }
          }}
        />
        <button
          type="button"
          className="btn-dark"
          onClick={() => void ask()}
          disabled={busy || !q.trim()}
        >
          {busy ? '正在检索…' : '提问'}
        </button>
      </div>
      {answer && (
        <div className="ask-answer">
          <div className="ai-status">
            <I n="bot" size="xs" />
            <span>
              知识库 · 命中 {answer.hits} 条 · 用时 {answer.elapsedMs}ms
            </span>
          </div>
          <p style={{ whiteSpace: 'pre-wrap' }}>{answer.text}</p>
        </div>
      )}
    </Dialog>
  );
}
