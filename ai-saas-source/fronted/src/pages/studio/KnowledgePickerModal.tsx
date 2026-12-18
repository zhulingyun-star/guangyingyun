import { useMemo, useState } from 'react';
import { BookOpen, Check, Flame, Search, ShieldAlert } from 'lucide-react';
import { Btn, Dialog } from '../../gy/ui';
import type { Preset } from '../../types';
import type { GuardWordItem, Meme } from '../knowledge/lists';

export interface KnowledgeSelection {
  ruleIds: string[];
  memeIds: string[];
  applyGuardWords: boolean;
}

type KbTab = 'all' | 'ALGO' | 'BRAND' | 'OPS' | 'MEME' | 'GUARD';

const TAB_ITEMS: { key: KbTab; label: string }[] = [
  { key: 'all', label: '全部规则与热梗' },
  { key: 'ALGO', label: '平台算法' },
  { key: 'BRAND', label: '品牌硬规则' },
  { key: 'OPS', label: '运营话术' },
  { key: 'MEME', label: '热梗库' },
  { key: 'GUARD', label: '防串牌词表' },
];

const CAT_LABEL: Record<string, string> = {
  ALGO: '平台算法',
  BRAND: '品牌硬规则',
  OPS: '运营话术',
};

export default function KnowledgePickerModal({
  simple,
  rules,
  memes,
  guardWords,
  initial,
  onClose,
  onConfirm,
}: {
  simple?: boolean;
  rules: Preset[];
  memes: Meme[];
  guardWords: GuardWordItem[];
  initial: KnowledgeSelection;
  onClose: () => void;
  onConfirm: (next: KnowledgeSelection) => void;
}) {
  const [tab, setTab] = useState<KbTab>('all');
  const [q, setQ] = useState('');
  const [ruleIds, setRuleIds] = useState<string[]>(initial.ruleIds);
  const [memeIds, setMemeIds] = useState<string[]>(initial.memeIds);
  const [applyGuardWords, setApplyGuardWords] = useState<boolean>(initial.applyGuardWords);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const kw = q.trim().toLowerCase();

  const filteredRules = useMemo(() => {
    return rules.filter((r) => {
      const cat = r.category === 'ALGO' || r.category === 'BRAND' ? r.category : 'OPS';
      if (tab === 'MEME' || tab === 'GUARD') return false;
      if (tab !== 'all' && cat !== tab) return false;
      if (!kw) return true;
      return `${r.name} ${r.content}`.toLowerCase().includes(kw);
    });
  }, [rules, tab, kw]);

  const filteredMemes = useMemo(() => {
    if (tab !== 'all' && tab !== 'MEME') return [];
    return memes.filter((m) => {
      if (!kw) return true;
      return `${m.name} ${m.meaning} ${m.fit} ${m.tags.join(' ')}`.toLowerCase().includes(kw);
    });
  }, [memes, tab, kw]);

  const filteredGuards = useMemo(() => {
    if (tab !== 'GUARD') return [];
    return guardWords.filter((g) => {
      if (!kw) return true;
      return `${g.word} ${g.note}`.toLowerCase().includes(kw);
    });
  }, [guardWords, tab, kw]);

  const toggleRule = (id: string) =>
    setRuleIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleMeme = (id: string) =>
    setMemeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const selectEnabledRules = () => {
    const enabled = rules.filter((r) => r.enabled).map((r) => r.id);
    setRuleIds(enabled.length ? enabled : rules.slice(0, 3).map((r) => r.id));
    setApplyGuardWords(true);
  };

  const clearAll = () => {
    setRuleIds([]);
    setMemeIds([]);
  };

  const totalPicked = ruleIds.length + memeIds.length;

  return (
    <Dialog
      title={simple?"品牌知识":"挂载品牌知识库（注入提示词与防废片校验）"}
      width={680}
      onClose={onClose}
      footer={
        <div className="ds-kb-modal-foot">
          <span className="ds-kb-foot-stat num">
            已选 {ruleIds.length} 条创作规则 · {memeIds.length} 条热梗 · 防串牌检测
            {applyGuardWords ? `已开启（${guardWords.length} 词）` : '已关闭'}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn variant="ghost" onClick={onClose}>
              取消
            </Btn>
            <Btn
              variant="primary"
              onClick={() => onConfirm({ ruleIds, memeIds, applyGuardWords })}
            >
              确认挂载（{totalPicked} 项）
            </Btn>
          </div>
        </div>
      }
    >
      <div className={simple?"ds-kb-modal fine-kb":"ds-kb-modal"}>
        <div className="ds-kb-guard-bar">
          <label className="ds-kb-guard-toggle">
            <input
              type="checkbox"
              checked={applyGuardWords}
              onChange={(e) => setApplyGuardWords(e.target.checked)}
            />
            <ShieldAlert size={15} aria-hidden="true" />
            <span>
              <b>自动启用防串牌与违禁词检测</b>
              <small>生成提示词与出片时自动核对品牌 {guardWords.length} 个禁用词</small>
            </span>
          </label>
          <div className="ds-kb-quick-acts">
            <button type="button" className="ds-link-inline" onClick={selectEnabledRules}>
              带入默认启用规则
            </button>
            <button type="button" className="ds-link-inline" onClick={clearAll}>
              清空已选
            </button>
          </div>
        </div>

        <div className="ds-kb-toolbar">
          <div className="ds-kb-tabs" role="tablist" aria-label="知识分类">
            {TAB_ITEMS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                className={`ds-kb-tab${tab === t.key ? ' is-active' : ''}`}
                onClick={() => setTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="ds-kb-search">
            <Search size={13} aria-hidden="true" />
            <input
              aria-label="搜索知识规则或热梗"
              placeholder="搜索规则名称、话术内容或热梗…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>

        <div className="ds-kb-list">
          {tab === 'GUARD' ? (
            filteredGuards.length > 0 ? (
              <div className="ds-kb-guard-grid">
                {filteredGuards.map((g) => (
                  <div key={g.id} className="ds-kb-guard-item">
                    <b>{g.word}</b>
                    <span>{g.note || '防串牌 / 平台合规词'}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ds-kb-empty">当前筛选条件下暂无防串牌词条。</div>
            )
          ) : (
            <>
              {filteredRules.map((r) => {
                const on = ruleIds.includes(r.id);
                const cat = r.category === 'ALGO' || r.category === 'BRAND' ? r.category : 'OPS';
                const expanded = expandedId === r.id;
                return (
                  <div
                    key={r.id}
                    className={`ds-kb-item${on ? ' is-on' : ''}`}
                    role="checkbox"
                    aria-checked={on}
                    tabIndex={0}
                    onClick={() => toggleRule(r.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleRule(r.id);
                      }
                    }}
                  >
                    <span className={`ds-kb-check${on ? ' is-on' : ''}`} aria-hidden="true">
                      {on && <Check size={12} />}
                    </span>
                    <div className="ds-kb-item-body">
                      <div className="ds-kb-item-head">
                        <BookOpen size={13} aria-hidden="true" />
                        <b>{r.name}</b>
                        <span className="ds-kb-item-cat">
                          {CAT_LABEL[cat]}
                          {r.enabled ? ' · 默认启用' : ''}
                        </span>
                      </div>
                      <p className={expanded ? 'is-full' : ''}>{r.content || '暂无详细正文'}</p>
                      {r.content && r.content.length > 70 && (
                        <button
                          type="button"
                          className="ds-kb-more"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedId(expanded ? null : r.id);
                          }}
                        >
                          {expanded ? '收起正文' : '展开全文'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {filteredMemes.map((m) => {
                const on = memeIds.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className={`ds-kb-item${on ? ' is-on' : ''}`}
                    role="checkbox"
                    aria-checked={on}
                    tabIndex={0}
                    onClick={() => toggleMeme(m.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleMeme(m.id);
                      }
                    }}
                  >
                    <span className={`ds-kb-check${on ? ' is-on' : ''}`} aria-hidden="true">
                      {on && <Check size={12} />}
                    </span>
                    <div className="ds-kb-item-body">
                      <div className="ds-kb-item-head">
                        <Flame size={13} aria-hidden="true" />
                        <b>热梗 · {m.name}</b>
                        <span className="ds-kb-item-cat">
                          {m.tags.slice(0, 2).join(' / ') || '热点表达'}
                        </span>
                      </div>
                      <p>
                        {m.meaning}
                        {m.fit ? ` · 适用：${m.fit}` : ''}
                      </p>
                    </div>
                  </div>
                );
              })}

              {!filteredRules.length && !filteredMemes.length && (
                <div className="ds-kb-empty">
                  知识库中暂无匹配条目，可清空搜索词或前往「知识库」栏目补充品牌规则。
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
