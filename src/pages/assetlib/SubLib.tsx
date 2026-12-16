import SuggestInput from '../../gy/SuggestInput';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Music2, Plus, Search, SlidersHorizontal, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { del, fileUrl, friendlyError, post, put, request } from '../../api';
import { useWorkspace } from '../../components/UI';
import { Btn, Dialog, Field, Notice } from '../../gy/ui';
import GySelect from '../../gy/Select';
import type { Asset } from '../../types';
import DouyinBgmImportModal, { isBgmAsset } from './DouyinBgmImportModal';
import { Empty } from './parts';

type Kind = 'templates' | 'models' | 'outfits' | 'scenes' | 'voices' | 'bgm' | 'ip';
const KIND_API: Record<Kind, string> = {
  templates: 'TEMPLATE',
  models: 'MODEL',
  outfits: 'GARMENT',
  scenes: 'SCENE',
  voices: 'VOICE',
  bgm: 'VOICE',
  ip: 'IP',
};

const AGE_GROUPS = [
  '童模/青少年(6-17)',
  'Z世代(18-25)',
  '都市轻熟(26-35)',
  '精致宝妈(30-40)',
  '银发长辈(50+)',
];

const PERSONAS = [
  '职场白领',
  '运动达人',
  '生活博主',
  '专业测评师',
  '国风主播',
  '宝妈种草',
];

const META: Record<Kind, { name: string; desc: string; tags: string[]; accept: string }> = {
  templates: {
    accept: 'image/*',
    name: '套版模板',
    desc: '用于套版的模板素材，支持上传与标签管理',
    tags: ['主图', '详情', '封面', '大促贴片'],
  },
  models: {
    accept: 'image/*',
    name: '模特',
    desc: '覆盖全年龄段与细分人物角色，支持自定义长相特征与穿搭风格',
    tags: [...AGE_GROUPS, ...PERSONAS, '男', '女', '通勤', '运动'],
  },
  outfits: {
    accept: 'image/*',
    name: '穿搭',
    desc: '与商品搭配使用的穿搭素材',
    tags: ['通勤', '休闲', '冬季', '户外', '街拍'],
  },
  scenes: {
    accept: 'image/*',
    name: '场景',
    desc: '用于场景与环境参考的素材',
    tags: ['室内', '街拍', '棚拍', '通勤', '家居'],
  },
  voices: {
    accept: 'audio/*',
    name: '声音',
    desc: '口播带货、痛点实测与素人种草配音音色库',
    tags: ['男声', '女声', '爽感短剧', '实测口播', '素人种草'],
  },
  bgm: {
    accept: 'audio/*',
    name: 'BGM',
    desc: '品牌配乐库，支持上传本地音频或粘贴抖音收藏链接一键导入并在创作台直选',
    tags: ['BGM', '抖音收藏', '卡点爆量', 'TVC广告', '日常种草', '剧情反转'],
  },
  ip: {
    accept: 'image/*',
    name: 'IP',
    desc: '品牌自有 IP 角色设定、性格口头禅与外观参考，可在短剧和广告中直接复用',
    tags: ['品牌吉祥物', '3D 角色', '短剧主角', '外观锁定'],
  },
};

const day = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}月${d.getDate()}日`;
};

const metaStr = (it: Asset, key: string) => {
  const v = it.metadata?.[key];
  return typeof v === 'string' ? v : v != null ? String(v) : '';
};

interface ModelDraft {
  id?: string;
  name: string;
  gender: string;
  ageGroup: string;
  persona: string;
  style: string;
  height: string;
  appearance: string;
  outfit: string;
}

interface IpDraft {
  id?: string;
  name: string;
  ipName: string;
  owner: string;
  personality: string;
  catchphrase: string;
  visualRules: string;
  forbidden: string;
}

/**
 * 资产库的分库（套版模板 / 模特库 / 穿搭库 / 场景库 / 声音库 / IP 库）：
 * 支持真实上传落库、年龄段与角色多维筛选、自定义人像长相穿搭、品牌自有 IP 设定与短剧复用。
 */
export default function SubLib({ kind }: { kind: Kind }) {
  const meta = META[kind];
  const apiKind = KIND_API[kind];
  const navigate = useNavigate();
  const { client, notify } = useWorkspace();
  const cache = useQueryClient();
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [ageFilter, setAgeFilter] = useState('');
  const [personaFilter, setPersonaFilter] = useState('');
  const [adding, setAdding] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [over, setOver] = useState(false);
  const [modelModal, setModelModal] = useState<ModelDraft | null>(null);
  const [ipModal, setIpModal] = useState<IpDraft | null>(null);
  const [douyinModalOpen, setDouyinModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalErr, setModalErr] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const assets = useQuery({
    queryKey: [client.id, 'assets'],
    queryFn: () => request<Asset[]>(`/clients/${client.id}/assets`),
  });
  const items = useMemo(() => {
    const all = assets.data ?? [];
    if (kind === 'bgm') return all.filter((a) => isBgmAsset(a));
    if (kind === 'voices') return all.filter((a) => a.kind === 'VOICE' && !isBgmAsset(a));
    return all.filter((a) => a.kind === apiKind);
  }, [assets.data, apiKind, kind]);
  const refresh = () =>
    Promise.all([
      cache.invalidateQueries({ queryKey: [client.id, 'assets'] }),
      cache.invalidateQueries({ queryKey: [client.id, 'assets-raw'] }),
    ]);

  const upload = useMutation({
    mutationFn: async (files: FileList) => {
      for (const f of Array.from(files)) {
        const fd = new FormData();
        fd.append('kind', apiKind);
        if (kind === 'bgm') {
          fd.append('tags', 'BGM,本地上传');
          fd.append('metadata', JSON.stringify({ subKind: 'BGM', source: 'upload', mood: '本地上传' }));
        } else if (kind === 'voices') {
          fd.append('tags', '口播音色');
          fd.append('metadata', JSON.stringify({ subKind: 'VOICE' }));
        }
        fd.append('file', f);
        await post(`/clients/${client.id}/assets`, fd);
      }
    },
    onSuccess: async () => {
      await refresh();
      notify('已上传并入库');
    },
    onError: (e) => notify(friendlyError(e)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => del(`/clients/${client.id}/assets/${id}`),
    onSuccess: async () => {
      await refresh();
      notify('已删除');
    },
    onError: (e) => notify(friendlyError(e)),
  });

  const addTag = async (it: Asset, t: string) => {
    const v = t.trim();
    if (!v) return;
    const tags = it.tags ? it.tags.split(/[,，]/).filter(Boolean) : [];
    if (tags.includes(v)) return setAdding(null);
    try {
      await put(`/clients/${client.id}/assets/${it.id}`, {
        name: it.name,
        kind: it.kind,
        sku: it.sku,
        tags: [...tags, v].join(','),
        metadata: it.metadata,
      });
      await refresh();
      setAdding(null);
      setDraft('');
    } catch (e) {
      notify(friendlyError(e));
    }
  };

  const openModelEditor = (it?: Asset) => {
    setModalErr('');
    if (it) {
      setModelModal({
        id: it.id,
        name: it.name,
        gender: metaStr(it, 'gender') || '女',
        ageGroup: metaStr(it, 'ageGroup') || '都市轻熟(26-35)',
        persona: metaStr(it, 'persona') || '职场白领',
        style: metaStr(it, 'style') || '干练通勤',
        height: metaStr(it, 'height') || '168cm',
        appearance: metaStr(it, 'appearance') || '',
        outfit: metaStr(it, 'outfit') || '',
      });
    } else {
      setModelModal({
        name: '',
        gender: '女',
        ageGroup: '都市轻熟(26-35)',
        persona: '职场白领',
        style: '简约通勤',
        height: '168cm',
        appearance: '自然淡妆、亲和力笑容、清晰五官轮廓',
        outfit: '米白色针织开衫 + 浅蓝直筒牛仔裤',
      });
    }
  };

  const saveModel = async () => {
    if (!modelModal) return;
    if (!modelModal.name.trim()) {
      setModalErr('请填写模特名称，方便在创作时快速选择。');
      return;
    }
    setSaving(true);
    setModalErr('');
    try {
      const tags = [modelModal.gender, modelModal.ageGroup, modelModal.persona, modelModal.style]
        .filter(Boolean)
        .join(',');
      const metadata = {
        gender: modelModal.gender,
        ageGroup: modelModal.ageGroup,
        persona: modelModal.persona,
        style: modelModal.style,
        height: modelModal.height,
        appearance: modelModal.appearance,
        outfit: modelModal.outfit,
      };
      if (modelModal.id) {
        await put(`/clients/${client.id}/assets/${modelModal.id}`, {
          name: modelModal.name.trim(),
          kind: 'MODEL',
          tags,
          metadata,
        });
        notify(`已更新人像「${modelModal.name.trim()}」的长相与穿搭设定`);
      } else {
        await post(`/clients/${client.id}/assets`, {
          kind: 'MODEL',
          name: modelModal.name.trim(),
          tags,
          metadata,
        });
        notify(`已创建自定义人像「${modelModal.name.trim()}」`);
      }
      await refresh();
      setModelModal(null);
    } catch (e) {
      setModalErr(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  const openIpEditor = (it?: Asset) => {
    setModalErr('');
    if (it) {
      setIpModal({
        id: it.id,
        name: it.name,
        ipName: metaStr(it, 'ipName') || it.name,
        owner: metaStr(it, 'owner') || client.name,
        personality: metaStr(it, 'personality') || '',
        catchphrase: metaStr(it, 'catchphrase') || '',
        visualRules: metaStr(it, 'visualRules') || '',
        forbidden: metaStr(it, 'forbidden') || '',
      });
    } else {
      setIpModal({
        name: '',
        ipName: '',
        owner: client.name,
        personality: '元气直爽、懂产品也懂穿搭、善于帮消费者避坑',
        catchphrase: '别急着划走，实测给你看！',
        visualRules: '固定主色系与配饰比例，出镜光影自然统一',
        forbidden: '不出现竞品标识，不使用夸大或违规承诺用语',
      });
    }
  };

  const saveIp = async () => {
    if (!ipModal) return;
    const title = (ipModal.name || ipModal.ipName).trim();
    if (!title) {
      setModalErr('请填写品牌 IP 名称。');
      return;
    }
    setSaving(true);
    setModalErr('');
    try {
      const metadata = {
        ipName: (ipModal.ipName || title).trim(),
        owner: ipModal.owner.trim() || client.name,
        personality: ipModal.personality.trim(),
        catchphrase: ipModal.catchphrase.trim(),
        visualRules: ipModal.visualRules.trim(),
        forbidden: ipModal.forbidden.trim(),
        variants: 3,
      };
      if (ipModal.id) {
        await put(`/clients/${client.id}/assets/${ipModal.id}`, {
          name: title,
          kind: 'IP',
          tags: `品牌IP,${metadata.ipName},短剧复用`,
          metadata,
        });
        notify(`已更新品牌 IP「${metadata.ipName}」设定`);
      } else {
        await post(`/clients/${client.id}/assets`, {
          kind: 'IP',
          name: title,
          tags: `品牌IP,${metadata.ipName},短剧复用`,
          metadata,
        });
        notify(`已新建品牌 IP「${metadata.ipName}」`);
      }
      await refresh();
      setIpModal(null);
    } catch (e) {
      setModalErr(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  const allTags = [...new Set(items.flatMap((i) => (i.tags ? i.tags.split(/[,，]/) : [])))].filter(
    Boolean,
  );
  const list = items.filter((i) => {
    const hay = `${i.name} ${i.tags} ${JSON.stringify(i.metadata ?? {})}`.toLowerCase();
    if (q.trim() && !hay.includes(q.trim().toLowerCase())) return false;
    if (tag && !i.tags.includes(tag)) return false;
    if (kind === 'models' && ageFilter && metaStr(i, 'ageGroup') !== ageFilter && !i.tags.includes(ageFilter)) {
      return false;
    }
    if (kind === 'models' && personaFilter && metaStr(i, 'persona') !== personaFilter && !i.tags.includes(personaFilter)) {
      return false;
    }
    return true;
  });

  const tagOptions = [...new Set([...meta.tags, ...allTags])];

const shortAge = (age: string) => {
  const m = age.match(/\(([^)]+)\)/);
  return m ? m[1] : age;
};

const shortModelName = (name: string) => name.split(/[·\-—|/]/)[0]?.trim() || name;

  return (
    <div className={`sl${kind === 'models' ? ' is-models' : ''}`}>
      <header className="sl-head">
        <div>
          <h1>{meta.name}库</h1>
          <p>{kind === 'models' ? `${items.length} 位人像 · 点击卡片编辑长相与穿搭` : meta.desc}</p>
        </div>
        <label className="sl-search">
          <Search size={14} aria-hidden="true" />
          <input
            placeholder={kind === 'models' ? '搜索人像、年龄或角色' : '搜索名称或标签'}
            aria-label={`搜索${meta.name}`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        {kind === 'models' && (
          <button type="button" className="al-btn" onClick={() => openModelEditor()}>
            <Plus size={14} aria-hidden="true" />
            自定义人像
          </button>
        )}
        {kind === 'bgm' && (
          <button type="button" className="al-btn" onClick={() => setDouyinModalOpen(true)}>
            <Music2 size={14} aria-hidden="true" />
            抖音收藏导入
          </button>
        )}
        {kind === 'ip' && (
          <button type="button" className="al-btn" onClick={() => openIpEditor()}>
            <Sparkles size={14} aria-hidden="true" />
            新建品牌 IP
          </button>
        )}
        <button type="button" className="al-btn dark" onClick={() => file.current?.click()}>
          <Upload size={14} aria-hidden="true" />
          上传{meta.name}
        </button>
        <input
          ref={file}
          type="file"
          accept={meta.accept}
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) upload.mutate(e.target.files);
            e.target.value = '';
          }}
        />
      </header>

      {kind === 'models' && (
        <div className="sl-mfilters">
          <nav className="sl-mgroup" aria-label="按年龄段筛选">
            <span className="sl-mlabel">年龄</span>
            <button
              type="button"
              className={`sl-tag${ageFilter === '' ? ' is-active' : ''}`}
              onClick={() => setAgeFilter('')}
            >
              全部
            </button>
            {AGE_GROUPS.map((a) => (
              <button
                key={a}
                type="button"
                className={`sl-tag${ageFilter === a ? ' is-active' : ''}`}
                onClick={() => setAgeFilter(ageFilter === a ? '' : a)}
                title={a}
              >
                {shortAge(a)}
              </button>
            ))}
          </nav>
          <span className="sl-msep" aria-hidden="true" />
          <nav className="sl-mgroup" aria-label="按人物角色筛选">
            <span className="sl-mlabel">角色</span>
            <button
              type="button"
              className={`sl-tag${personaFilter === '' ? ' is-active' : ''}`}
              onClick={() => setPersonaFilter('')}
            >
              全部
            </button>
            {PERSONAS.map((p) => (
              <button
                key={p}
                type="button"
                className={`sl-tag${personaFilter === p ? ' is-active' : ''}`}
                onClick={() => setPersonaFilter(personaFilter === p ? '' : p)}
              >
                {p}
              </button>
            ))}
          </nav>
        </div>
      )}

      {kind !== 'models' && allTags.length > 0 && (
        <nav className="sl-tags" aria-label="标签筛选">
          <button
            type="button"
            className={`sl-tag${tag === '' ? ' is-active' : ''}`}
            onClick={() => setTag('')}
          >
            全部
          </button>
          {allTags.map((t) => (
            <button
              key={t}
              type="button"
              className={`sl-tag${tag === t ? ' is-active' : ''}`}
              onClick={() => setTag(tag === t ? '' : t)}
            >
              {t}
            </button>
          ))}
        </nav>
      )}

      <section
        className={`sl-drop${list.length > 0 ? ' has-items' : ''}${over ? ' is-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (e.dataTransfer.files.length) upload.mutate(e.dataTransfer.files);
        }}
      >
        {list.length === 0 && !assets.isPending ? (
          <Empty
            title={`当前筛选下暂无${meta.name}素材`}
            hint={`可切换筛选条件，或点击右上角上传 / 新建${meta.name}`}
          />
        ) : kind === 'models' ? (
          <div className="sl-grid is-models">
            {list.map((it) => {
              const age = shortAge(metaStr(it, 'ageGroup'));
              const persona = metaStr(it, 'persona');
              const gender = metaStr(it, 'gender');
              const title = shortModelName(it.name);
              const sub = [age, persona || gender].filter(Boolean).join(' · ');
              return (
                <article
                  key={it.id}
                  className="sl-model-card"
                  role="button"
                  tabIndex={0}
                  title={`${it.name}${sub ? `（${sub}）` : ''} · 点击编辑长相与穿搭`}
                  onClick={() => openModelEditor(it)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openModelEditor(it);
                    }
                  }}
                >
                  <div className="sl-model-face">
                    {it.mime.startsWith('image/') ? (
                      <img src={fileUrl(client.id, it.id)} alt={title} loading="lazy" />
                    ) : (
                      <span className="cover-none" />
                    )}
                    <div className="sl-model-overlay">
                      <b className="sl-model-title">{title}</b>
                      {sub && <span className="sl-model-sub">{sub}</span>}
                    </div>
                    <div className="sl-model-ops">
                      <button
                        type="button"
                        className="sl-model-op"
                        aria-label={`编辑 ${title}`}
                        title="自定义长相/穿搭"
                        onClick={(e) => {
                          e.stopPropagation();
                          openModelEditor(it);
                        }}
                      >
                        <SlidersHorizontal size={12} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="sl-model-op danger"
                        aria-label={`删除 ${title}`}
                        title="删除"
                        onClick={(e) => {
                          e.stopPropagation();
                          remove.mutate(it.id);
                        }}
                      >
                        <Trash2 size={12} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="sl-grid">
            {list.map((it) => {
              const ipName = metaStr(it, 'ipName');
              const personality = metaStr(it, 'personality');
              return (
                <article key={it.id} className="sl-card">
                  <div className="sl-img">
                    {it.mime === 'application/json' ? (<span>{kind === 'bgm' ? '音乐收藏记录' : '文字设定'}</span>) : kind === 'voices' || kind === 'bgm' ? (
                      <audio src={fileUrl(client.id, it.id)} controls preload="metadata" />
                    ) : it.mime.startsWith('image/') ? (
                      <img src={fileUrl(client.id, it.id)} alt="" loading="lazy" />
                    ) : it.mime.startsWith('video/') ? (
                      <video src={fileUrl(client.id, it.id)} preload="metadata" muted playsInline />
                    ) : (
                      <span className="cover-none" />
                    )}
                    <button
                      type="button"
                      className="sl-del"
                      aria-label={`删除 ${it.name}`}
                      onClick={() => remove.mutate(it.id)}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="sl-body">
                    <b className="sl-name" title={it.name}>
                      {it.name}
                    </b>
                    <span className="sl-date num">
                      {kind === 'bgm'
                        ? [
                            metaStr(it, 'source') === 'douyin-fav' ? '抖音收藏' : '品牌配乐',
                            metaStr(it, 'bpm') ? `${metaStr(it, 'bpm')} BPM` : '',
                            metaStr(it, 'mood'),
                            day(it.createdAt),
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : day(it.createdAt)}
                    </span>
                    {kind === 'ip' && (ipName || personality) && (
                      <div style={{ fontSize: 12, color: 'var(--gy-muted, #64748b)', lineHeight: 1.5, margin: '4px 0' }}>
                        <div>角色：{ipName || it.name}</div>
                        {personality && <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{personality}</div>}
                      </div>
                    )}
                    <div className="sl-tagrow">
                      {(it.tags ? it.tags.split(/[,，]/) : []).filter(Boolean).slice(0, 4).map((t) => (
                        <span key={t} className="sl-chip">
                          {t}
                        </span>
                      ))}
                      {adding === it.id ? (
                        <span className="sl-taginput">
                          <SuggestInput
                            autoFocus
                            value={draft}
                            suggestions={tagOptions}
                            placeholder="加标签"
                            onChange={(e) => setDraft(e.target.value)}
                            onBlur={() => void addTag(it, draft)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void addTag(it, draft);
                              if (e.key === 'Escape') {
                                setAdding(null);
                                setDraft('');
                              }
                            }}
                          />
                          <button type="button" aria-label="取消" onClick={() => setAdding(null)}>
                            <X size={12} />
                          </button>
                        </span>
                      ) : (
                        <button type="button" className="sl-addtag" onClick={() => setAdding(it.id)}>
                          + 标签
                        </button>
                      )}
                    </div>
                    {kind === 'ip' && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                        <Btn size="xs" variant="secondary" onClick={() => openIpEditor(it)}>
                          设定详情
                        </Btn>
                        <Btn
                          size="xs"
                          variant="primary"
                          onClick={() => navigate(`/p/new?mode=story`)}
                        >
                          用此 IP 建短剧
                        </Btn>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {modelModal && (
        <Dialog
          title={modelModal.id ? `自定义人像 · ${modelModal.name}` : '新建自定义模特人像'}
          width={580}
          onClose={() => setModelModal(null)}
          footer={
            <>
              <Btn variant="ghost" onClick={() => setModelModal(null)}>
                取消
              </Btn>
              <Btn variant="primary" busy={saving} onClick={() => void saveModel()}>
                保存人像设定
              </Btn>
            </>
          }
        >
          {modalErr && <Notice tone="error">{modalErr}</Notice>}
          <div style={{ display: 'grid', gap: 12, marginTop: 8 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px 120px', gap: 10 }}>
              <Field label="人像名称" required htmlFor="md-name">
                <input
                  id="md-name"
                  className="gy-input"
                  value={modelModal.name}
                  placeholder="例：林初夏 · 早八通勤女主"
                  onChange={(e) => setModelModal({ ...modelModal, name: e.target.value })}
                />
              </Field>
              <Field label="性别" htmlFor="md-gender">
                <GySelect
                  id="md-gender"
                  className="gy-input"
                  value={modelModal.gender}
                  onChange={(e) => setModelModal({ ...modelModal, gender: e.target.value })}
                >
                  <option value="女">女</option>
                  <option value="男">男</option>
                  <option value="中性">中性</option>
                </GySelect>
              </Field>
              <Field label="身高/体型" htmlFor="md-height">
                <input
                  id="md-height"
                  className="gy-input"
                  value={modelModal.height}
                  placeholder="168cm"
                  onChange={(e) => setModelModal({ ...modelModal, height: e.target.value })}
                />
              </Field>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Field label="年龄段" htmlFor="md-age">
                <GySelect
                  id="md-age"
                  className="gy-input"
                  value={modelModal.ageGroup}
                  onChange={(e) => setModelModal({ ...modelModal, ageGroup: e.target.value })}
                >
                  {AGE_GROUPS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </GySelect>
              </Field>
              <Field label="人物角色类型" htmlFor="md-persona">
                <GySelect
                  id="md-persona"
                  className="gy-input"
                  value={modelModal.persona}
                  onChange={(e) => setModelModal({ ...modelModal, persona: e.target.value })}
                >
                  {PERSONAS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </GySelect>
              </Field>
            </div>
            <Field label="长相与气质特征（自然语言描述）" htmlFor="md-face">
              <textarea
                id="md-face"
                className="gy-textarea"
                rows={2}
                value={modelModal.appearance}
                placeholder="例：鹅蛋脸、清爽高马尾、微笑有亲和力、自然光感皮肤"
                onChange={(e) => setModelModal({ ...modelModal, appearance: e.target.value })}
              />
            </Field>
            <Field label="默认穿搭方案（出片自动锁定穿搭风格）" htmlFor="md-outfit">
              <textarea
                id="md-outfit"
                className="gy-textarea"
                rows={2}
                value={modelModal.outfit}
                placeholder="例：米白西装外套 + 浅灰垂感阔腿裤，搭配待测商品鞋款"
                onChange={(e) => setModelModal({ ...modelModal, outfit: e.target.value })}
              />
            </Field>
          </div>
        </Dialog>
      )}

      {ipModal && (
        <Dialog
          title={ipModal.id ? `品牌自有 IP · ${ipModal.ipName || ipModal.name}` : '新建品牌自有 IP 设定'}
          width={600}
          onClose={() => setIpModal(null)}
          footer={
            <>
              <Btn variant="ghost" onClick={() => setIpModal(null)}>
                取消
              </Btn>
              {ipModal.id && (
                <Btn variant="secondary" onClick={() => navigate('/p/new?mode=story')}>
                  用此 IP 建短剧
                </Btn>
              )}
              <Btn variant="primary" busy={saving} onClick={() => void saveIp()}>
                保存 IP 档案
              </Btn>
            </>
          }
        >
          {modalErr && <Notice tone="error">{modalErr}</Notice>}
          <div style={{ display: 'grid', gap: 12, marginTop: 8 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Field label="IP 角色名" required htmlFor="ip-name">
                <input
                  id="ip-name"
                  className="gy-input"
                  value={ipModal.ipName}
                  placeholder="例：招财羊 / 疾风小豹"
                  onChange={(e) =>
                    setIpModal({
                      ...ipModal,
                      ipName: e.target.value,
                      name: ipModal.name || e.target.value,
                    })
                  }
                />
              </Field>
              <Field label="归属品牌 / 业务线" htmlFor="ip-owner">
                <input
                  id="ip-owner"
                  className="gy-input"
                  value={ipModal.owner}
                  onChange={(e) => setIpModal({ ...ipModal, owner: e.target.value })}
                />
              </Field>
            </div>
            <Field label="角色性格与人设" htmlFor="ip-pers">
              <textarea
                id="ip-pers"
                className="gy-textarea"
                rows={2}
                value={ipModal.personality}
                placeholder="例：毒舌但贴心的装备测评官，专治通勤穿搭踩雷"
                onChange={(e) => setIpModal({ ...ipModal, personality: e.target.value })}
              />
            </Field>
            <Field label="标志性口头禅" htmlFor="ip-catch">
              <input
                id="ip-catch"
                className="gy-input"
                value={ipModal.catchphrase}
                placeholder="例：这双鞋上脚，早八都能多睡十分钟！"
                onChange={(e) => setIpModal({ ...ipModal, catchphrase: e.target.value })}
              />
            </Field>
            <Field label="外观锁定规则（生图/分镜/视频强制遵循）" htmlFor="ip-vis">
              <textarea
                id="ip-vis"
                className="gy-textarea"
                rows={2}
                value={ipModal.visualRules}
                onChange={(e) => setIpModal({ ...ipModal, visualRules: e.target.value })}
              />
            </Field>
            <Field label="禁用动作与合规红线" htmlFor="ip-forb">
              <input
                id="ip-forb"
                className="gy-input"
                value={ipModal.forbidden}
                onChange={(e) => setIpModal({ ...ipModal, forbidden: e.target.value })}
              />
            </Field>
          </div>
        </Dialog>
      )}
      {douyinModalOpen && (
        <DouyinBgmImportModal onClose={() => setDouyinModalOpen(false)} />
      )}
    </div>
  );
}
