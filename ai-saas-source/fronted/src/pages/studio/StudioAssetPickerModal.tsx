import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Mic,
  Music2,
  Pause,
  Play,
  Search,
  Sparkles,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { fileUrl } from '../../api';
import { useWorkspace } from '../../components/UI';
import { Btn, Dialog } from '../../gy/ui';
import type { Asset } from '../../types';
import './studioAssetPicker.css';

export type StudioAssetPickerKind = 'model' | 'scene' | 'voice' | 'bgm';

export interface PresetVoiceOption {
  value: string;
  label: string;
  desc: string;
}

const KIND_META: Record<
  StudioAssetPickerKind,
  {
    title: string;
    subtitle: string;
    libTab: string;
    searchPlaceholder: string;
    emptyText: string;
    aiLabel: string;
    aiDesc: string;
  }
> = {
  model: {
    title: '从模特库选择出镜人物',
    subtitle: '挑选品牌模特库人像资产，或保持 AI 自动匹配商品受众与穿搭气质',
    libTab: 'models',
    searchPlaceholder: '搜索模特名称、年龄段、人设或穿搭标签…',
    emptyText: '模特库暂无匹配资产，可前往资产库上传模特参考图',
    aiLabel: 'AI 自动匹配模特',
    aiDesc: '按所选商品类目与目标人群自动择优出镜形象',
  },
  scene: {
    title: '从场景库选择拍摄环境',
    subtitle: '锁定视频主场景与光线氛围，或保持 AI 按卖点自动编排实拍环境',
    libTab: 'scenes',
    searchPlaceholder: '搜索场景名称、空间风格或光线标签…',
    emptyText: '场景库暂无匹配资产，可前往资产库上传场景参考图',
    aiLabel: 'AI 自动匹配场景',
    aiDesc: '根据带货模式与卖点自动组合最适合的实景/棚拍光影',
  },
  voice: {
    title: '从声音与音色库选择配音',
    subtitle: '支持品牌自有音色试听选用、千川高频内置声线或无声纯画面版本',
    libTab: 'voices',
    searchPlaceholder: '搜索音色名称、性别或口播风格标签…',
    emptyText: '音色库暂无匹配资产，可直接使用推荐声线或前往资产库上传',
    aiLabel: 'AI 自动配音',
    aiDesc: '按拍摄模式与口播节奏自动匹配高完播声线',
  },
  bgm: {
    title: '从 BGM 音乐库选择配乐',
    subtitle: '支持试听品牌配乐库曲目、导入抖音收藏热歌，或选择无 BGM / AI 自动配乐',
    libTab: 'bgm',
    searchPlaceholder: '搜索 BGM 曲名、节奏标签或抖音来源…',
    emptyText: 'BGM 库暂无匹配曲目，可点击「抖音收藏导入」快速入库',
    aiLabel: 'AI 自动配乐（推荐）',
    aiDesc: '根据成片节奏与剪辑卡点自动匹配高转化免版权热曲',
  },
};

const parseTags = (raw?: string): string[] =>
  (raw || '')
    .split(/[,，\s/]+/)
    .map((s) => s.trim())
    .filter(Boolean);

const metaStr = (asset: Asset, key: string): string => {
  const v = asset.metadata?.[key];
  return typeof v === 'string' ? v.trim() : v != null ? String(v) : '';
};

const formatSize = (bytes: number): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * 创作台视听资产库弹窗选择器（与首页 SPU/SKU 多选弹窗同源的极光浅玻璃宽屏工作台）
 * - 模特 / 场景：左侧分类 + 右侧视觉缩略图网格 + AI 自动匹配项
 * - 音色 / BGM：左侧分组 + 右侧可在线试听的音频条目列表 + 无声版 / 无 BGM / 抖音导入入口
 */
export default function StudioAssetPickerModal({
  kind,
  assets,
  selectedValue,
  presetVoices = [],
  onClose,
  onConfirm,
  onOpenDouyinImport,
}: {
  kind: StudioAssetPickerKind;
  assets: Asset[];
  selectedValue: string;
  presetVoices?: PresetVoiceOption[];
  onClose: () => void;
  onConfirm: (value: string) => void;
  onOpenDouyinImport?: () => void;
}) {
  const { client } = useWorkspace();
  const meta = KIND_META[kind];

  const [picked, setPicked] = useState<string>(selectedValue);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setPicked(selectedValue);
  }, [selectedValue]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingId(null);
  };

  const toggleAudition = (assetId: string) => {
    if (playingId === assetId) {
      stopAudio();
      return;
    }
    stopAudio();
    const audio = new Audio(fileUrl(client.id, assetId));
    audioRef.current = audio;
    setPlayingId(assetId);
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => setPlayingId(null);
    void audio.play().catch(() => setPlayingId(null));
  };

  // 提取左侧分类统计（基于标签与来源）
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of assets) {
      if (kind === 'bgm' && item.metadata?.source === 'douyin-fav') {
        counts.set('抖音收藏', (counts.get('抖音收藏') ?? 0) + 1);
      }
      const persona = metaStr(item, 'persona');
      const style = metaStr(item, 'style');
      if (persona) counts.set(persona, (counts.get(persona) ?? 0) + 1);
      if (style) counts.set(style, (counts.get(style) ?? 0) + 1);
      for (const t of parseTags(item.tags).slice(0, 3)) {
        if (t === 'BGM' || t === '抖音收藏') continue;
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));
  }, [assets, kind]);

  const kw = query.trim().toLowerCase();

  const filteredAssets = useMemo(() => {
    return assets.filter((item) => {
      if (category === 'douyin') {
        if (item.metadata?.source !== 'douyin-fav') return false;
      } else if (category !== 'all' && category !== 'presets') {
        const hay = `${item.tags} ${metaStr(item, 'persona')} ${metaStr(item, 'style')} ${
          item.metadata?.source === 'douyin-fav' ? '抖音收藏' : ''
        }`;
        if (!hay.includes(category)) return false;
      }
      if (!kw) return true;
      const text = `${item.name} ${item.tags} ${metaStr(item, 'persona')} ${metaStr(
        item,
        'style',
      )} ${metaStr(item, 'ageGroup')} ${metaStr(item, 'author')}`.toLowerCase();
      return text.includes(kw);
    });
  }, [assets, category, kw]);

  const filteredPresetVoices = useMemo(() => {
    if (kind !== 'voice') return [];
    if (category !== 'all' && category !== 'presets') return [];
    if (!kw) return presetVoices;
    return presetVoices.filter((v) => `${v.label} ${v.desc}`.toLowerCase().includes(kw));
  }, [kind, category, kw, presetVoices]);

  const pickedSummary = useMemo(() => {
    if (kind === 'model' || kind === 'scene') {
      if (!picked) return meta.aiLabel;
      const hit = assets.find((a) => a.id === picked);
      return hit ? hit.name : meta.aiLabel;
    }
    if (kind === 'voice') {
      if (picked.startsWith('ASSET:')) {
        const id = picked.slice(6);
        const hit = assets.find((a) => a.id === id);
        return hit ? `音色库 · ${hit.name}` : meta.aiLabel;
      }
      const preset = presetVoices.find((v) => v.value === picked);
      return preset ? preset.label : meta.aiLabel;
    }
    if (picked === 'AUTO' || !picked) return meta.aiLabel;
    if (picked === 'NONE') return '无 BGM';
    if (picked.startsWith('ASSET:')) {
      const id = picked.slice(6);
      const hit = assets.find((a) => a.id === id);
      return hit ? `BGM · ${hit.name}` : meta.aiLabel;
    }
    return meta.aiLabel;
  }, [kind, picked, assets, presetVoices, meta.aiLabel]);

  const isVisualGrid = kind === 'model' || kind === 'scene';

  return (
    <Dialog
      title={meta.title}
      width={1040}
      onClose={() => {
        stopAudio();
        onClose();
      }}
      footer={
        <div className="sap-foot">
          <div className="sap-foot-left">
            <span className="sap-picked-summary">
              当前选用：<b>{pickedSummary}</b>
            </span>
            <Link
              className="sap-manage-link"
              to={`/asset-library?library=${meta.libTab}`}
              onClick={() => {
                stopAudio();
                onClose();
              }}
            >
              <span>前往资产库管理</span>
              <ExternalLink size={12} aria-hidden="true" />
            </Link>
          </div>
          <div className="sap-foot-actions">
            <Btn
              variant="ghost"
              onClick={() => {
                stopAudio();
                onClose();
              }}
            >
              取消
            </Btn>
            <Btn
              variant="primary"
              onClick={() => {
                stopAudio();
                onConfirm(picked);
              }}
            >
              确认选用
            </Btn>
          </div>
        </div>
      }
    >
      <div className="sap-wrap">
        <div className="sap-bar">
          <div className="sap-search">
            <Search size={14} aria-hidden="true" />
            <input
              aria-label={meta.searchPlaceholder}
              placeholder={meta.searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="sap-search-clear"
                aria-label="清空搜索"
                onClick={() => setQuery('')}
              >
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>

          <span className="sap-scope-stat num">
            资产库共 <b>{assets.length}</b> 项
          </span>

          {kind === 'bgm' && onOpenDouyinImport && (
            <button
              type="button"
              className="sap-douyin-btn"
              onClick={() => {
                stopAudio();
                onOpenDouyinImport();
              }}
            >
              <Music2 size={13} aria-hidden="true" />
              <span>抖音收藏导入</span>
            </button>
          )}
        </div>

        <div className="sap-body">
          {/* 左侧分类导航 */}
          <nav className="sap-tree" aria-label="资产库分类筛选">
            <div className="sap-tree-head">资产分类</div>
            <button
              type="button"
              className={`sap-folder${category === 'all' ? ' is-active' : ''}`}
              onClick={() => setCategory('all')}
            >
              <Layers size={14} aria-hidden="true" />
              <span className="lbl">全部资产</span>
              <span className="cnt num">{assets.length}</span>
            </button>

            {kind === 'voice' && (
              <button
                type="button"
                className={`sap-folder${category === 'presets' ? ' is-active' : ''}`}
                onClick={() => setCategory('presets')}
              >
                <Volume2 size={14} aria-hidden="true" />
                <span className="lbl">推荐声线与无声</span>
                <span className="cnt num">{presetVoices.length}</span>
              </button>
            )}

            {kind === 'bgm' && (
              <button
                type="button"
                className={`sap-folder${category === 'douyin' ? ' is-active' : ''}`}
                onClick={() => setCategory('douyin')}
              >
                <Music2 size={14} aria-hidden="true" />
                <span className="lbl">抖音收藏入库</span>
                <span className="cnt num">
                  {assets.filter((a) => a.metadata?.source === 'douyin-fav').length}
                </span>
              </button>
            )}

            {categories.map((c) => (
              <button
                key={c.name}
                type="button"
                className={`sap-folder${category === c.name ? ' is-active' : ''}`}
                onClick={() => setCategory(c.name)}
              >
                {kind === 'model' ? (
                  <UserRound size={14} aria-hidden="true" />
                ) : kind === 'scene' ? (
                  <ImageIcon size={14} aria-hidden="true" />
                ) : kind === 'voice' ? (
                  <Mic size={14} aria-hidden="true" />
                ) : (
                  <Music2 size={14} aria-hidden="true" />
                )}
                <span className="lbl">{c.name}</span>
                <span className="cnt num">{c.count}</span>
              </button>
            ))}
          </nav>

          {/* 右侧资产内容区 */}
          <div className="sap-main">
            {/* 顶部快捷智能模式（AI 自动 / 无声 / 无 BGM） */}
            <div className="sap-quick-row">
              {(kind === 'model' || kind === 'scene') && (
                <button
                  type="button"
                  className={`sap-quick-card${picked === '' ? ' is-active' : ''}`}
                  onClick={() => setPicked('')}
                >
                  <span className="sap-quick-ico">
                    <Sparkles size={15} aria-hidden="true" />
                  </span>
                  <div className="sap-quick-info">
                    <b>{meta.aiLabel}</b>
                    <small>{meta.aiDesc}</small>
                  </div>
                  <span className={`sap-radio${picked === '' ? ' is-on' : ''}`}>
                    {picked === '' && <Check size={12} />}
                  </span>
                </button>
              )}

              {kind === 'bgm' && (
                <>
                  <button
                    type="button"
                    className={`sap-quick-card${picked === 'AUTO' ? ' is-active' : ''}`}
                    onClick={() => setPicked('AUTO')}
                  >
                    <span className="sap-quick-ico">
                      <Sparkles size={15} aria-hidden="true" />
                    </span>
                    <div className="sap-quick-info">
                      <b>AI 自动配乐（推荐）</b>
                      <small>按镜头剪辑卡点智能匹配热曲</small>
                    </div>
                    <span className={`sap-radio${picked === 'AUTO' ? ' is-on' : ''}`}>
                      {picked === 'AUTO' && <Check size={12} />}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`sap-quick-card${picked === 'NONE' ? ' is-active' : ''}`}
                    onClick={() => setPicked('NONE')}
                  >
                    <span className="sap-quick-ico">
                      <VolumeX size={15} aria-hidden="true" />
                    </span>
                    <div className="sap-quick-info">
                      <b>无 BGM（仅人声/原声）</b>
                      <small>适合纯口播干货或后期剪辑配乐</small>
                    </div>
                    <span className={`sap-radio${picked === 'NONE' ? ' is-on' : ''}`}>
                      {picked === 'NONE' && <Check size={12} />}
                    </span>
                  </button>
                </>
              )}
            </div>

            {isVisualGrid ? (
              filteredAssets.length === 0 ? (
                <div className="sap-empty">{meta.emptyText}</div>
              ) : (
                <div className="sap-visual-grid">
                  {filteredAssets.map((item) => {
                    const isSelected = picked === item.id;
                    const tags = [
                      metaStr(item, 'ageGroup'),
                      metaStr(item, 'persona'),
                      metaStr(item, 'style'),
                      ...parseTags(item.tags),
                    ]
                      .filter(Boolean)
                      .filter((v, i, arr) => arr.indexOf(v) === i)
                      .slice(0, 3);
                    const isImage = item.mime.startsWith('image/');

                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`sap-vcard${isSelected ? ' is-selected' : ''}`}
                        onClick={() => setPicked(item.id)}
                        onDoubleClick={() => {
                          stopAudio();
                          onConfirm(item.id);
                        }}
                      >
                        <div className="sap-vcard-media">
                          {isImage ? (
                            <img
                              src={fileUrl(client.id, item.id)}
                              alt={item.name}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="sap-vcard-fallback">
                              {kind === 'model' ? (
                                <UserRound size={26} aria-hidden="true" />
                              ) : (
                                <ImageIcon size={26} aria-hidden="true" />
                              )}
                            </div>
                          )}
                          <span className={`sap-vcard-check${isSelected ? ' is-on' : ''}`}>
                            {isSelected && <Check size={12} />}
                          </span>
                        </div>
                        <div className="sap-vcard-body">
                          <b title={item.name}>{item.name}</b>
                          <small>{tags.length > 0 ? tags.join(' · ') : '品牌资产库'}</small>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )
            ) : (
              <div className="sap-audio-sections">
                {/* 音色内置与无声预设 */}
                {kind === 'voice' && filteredPresetVoices.length > 0 && (
                  <div className="sap-audio-group">
                    <div className="sap-section-label">推荐声线与无声模式</div>
                    <div className="sap-preset-grid">
                      {filteredPresetVoices.map((pv) => {
                        const isSelected = picked === pv.value;
                        const isSilent = pv.value === 'SILENT';
                        return (
                          <button
                            key={pv.value}
                            type="button"
                            className={`sap-preset-item${isSelected ? ' is-selected' : ''}`}
                            onClick={() => setPicked(pv.value)}
                            onDoubleClick={() => {
                              stopAudio();
                              onConfirm(pv.value);
                            }}
                          >
                            <span className="sap-preset-ico">
                              {isSilent ? (
                                <VolumeX size={14} aria-hidden="true" />
                              ) : pv.value === 'AUTO' ? (
                                <Sparkles size={14} aria-hidden="true" />
                              ) : (
                                <Volume2 size={14} aria-hidden="true" />
                              )}
                            </span>
                            <div className="sap-preset-text">
                              <b>{pv.label}</b>
                              <small>{pv.desc}</small>
                            </div>
                            <span className={`sap-radio${isSelected ? ' is-on' : ''}`}>
                              {isSelected && <Check size={12} />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 资产库真实音频资产列表（支持在线试听） */}
                {category !== 'presets' && (
                  <div className="sap-audio-group">
                    <div className="sap-section-label">
                      {kind === 'voice' ? '品牌音色库资产' : '品牌 BGM 音乐库'}（{filteredAssets.length}）
                    </div>
                    {filteredAssets.length === 0 ? (
                      <div className="sap-empty">{meta.emptyText}</div>
                    ) : (
                      <div className="sap-audio-list">
                        {filteredAssets.map((item) => {
                          const val = `ASSET:${item.id}`;
                          const isSelected = picked === val;
                          const isPlaying = playingId === item.id;
                          const author = metaStr(item, 'author');
                          const isDouyin = item.metadata?.source === 'douyin-fav';
                          const tags = parseTags(item.tags)
                            .filter((t) => t !== 'BGM')
                            .slice(0, 3);
                          const sizeStr = formatSize(item.sizeBytes);
                          const subtitleParts = [
                            isDouyin ? '抖音收藏导入' : '',
                            author ? `作者：${author}` : '',
                            ...tags,
                            sizeStr,
                          ].filter(Boolean);

                          return (
                            <div
                              key={item.id}
                              className={`sap-audio-row${isSelected ? ' is-selected' : ''}`}
                              role="radio"
                              aria-checked={isSelected}
                              tabIndex={0}
                              onClick={() => setPicked(val)}
                              onDoubleClick={() => {
                                stopAudio();
                                onConfirm(val);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setPicked(val);
                                }
                              }}
                            >
                              <button
                                type="button"
                                className={`sap-play-btn${isPlaying ? ' is-playing' : ''}`}
                                aria-label={isPlaying ? `暂停试听 ${item.name}` : `试听 ${item.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleAudition(item.id);
                                }}
                              >
                                {isPlaying ? (
                                  <Pause size={13} aria-hidden="true" />
                                ) : (
                                  <Play size={13} aria-hidden="true" />
                                )}
                              </button>
                              <div className="sap-audio-info">
                                <b title={item.name}>{item.name}</b>
                                <small>{subtitleParts.join(' · ') || '音频资产'}</small>
                              </div>
                              <span className={`sap-radio${isSelected ? ' is-on' : ''}`}>
                                {isSelected && <Check size={12} />}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
