import { useRef, useState } from 'react';
import {
  BookOpen,
  Flame,
  Music,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  Volume2,
  Compass,
  Square,
} from 'lucide-react';
import { HotMusicItem, VideoMode, WorkbenchBootstrap } from '../../types/workbench';
import { workbenchApi } from '../../api/workbenchClient';

interface KnowledgeViewProps {
  data: WorkbenchBootstrap;
  onRefresh: () => Promise<void>;
  onApplyToCreate: (mode: VideoMode, brief: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

type KnowledgeTab = 'brand' | 'forbidden' | 'rules' | 'memes' | 'music';

export default function KnowledgeView({
  data,
  onRefresh,
  onApplyToCreate,
  onNotify,
}: KnowledgeViewProps) {
  const [tab, setTab] = useState<KnowledgeTab>('memes');
  const [newWord, setNewWord] = useState('');
  const [newReplacement, setNewReplacement] = useState('');
  const [newSeverity, setNewSeverity] = useState<'BLOCK' | 'WARN'>('BLOCK');

  const [memeTitle, setMemeTitle] = useState('');
  const [memeHook, setMemeHook] = useState('');
  const [playingMusicId, setPlayingMusicId] = useState<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const isViewer = data.user.role === 'VIEWER';

  const handleAddForbidden = async () => {
    if (!newWord.trim()) return;
    try {
      await workbenchApi.addForbiddenWord({
        clientId: data.activeClient.id,
        word: newWord.trim(),
        replacement: newReplacement.trim() || '合规卖点表达',
        severity: newSeverity,
        category: '广告法红线',
      });
      setNewWord('');
      setNewReplacement('');
      await onRefresh();
      onNotify('已添加违禁词红线，出片提交前将自动强制拦截');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '添加失败');
    }
  };

  const handleDeleteForbidden = async (id: string) => {
    try {
      await workbenchApi.deleteForbiddenWord(id);
      await onRefresh();
      onNotify('已移除该违禁词');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '删除失败');
    }
  };

  const handleAddMeme = async () => {
    if (!memeTitle.trim() || !memeHook.trim()) return;
    try {
      await workbenchApi.addHotMeme({
        title: memeTitle.trim(),
        category: '团队自建热梗',
        hookTemplate: memeHook.trim(),
        exampleLine: memeHook.trim(),
      });
      setMemeTitle('');
      setMemeHook('');
      await onRefresh();
      onNotify('已收录到全网热门梗库，四模式创作均可一键引用');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '添加热梗失败');
    }
  };

  const previewBeat = (music: HotMusicItem) => {
    if (playingMusicId === music.id) {
      setPlayingMusicId(null);
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = audioCtxRef.current ?? new AudioCtx();
      audioCtxRef.current = ctx;
      setPlayingMusicId(music.id);
      const step = 60 / music.bpm;
      music.previewFreqs.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + i * step;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + step * 0.85);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + step * 0.9);
      });
      window.setTimeout(() => {
        setPlayingMusicId((curr) => (curr === music.id ? null : curr));
      }, Math.round(step * music.previewFreqs.length * 1000) + 120);
    } catch {
      onNotify(`正在试听节奏参考：${music.title}（${music.bpm} BPM）`);
    }
  };

  const tabs: { id: KnowledgeTab; label: string; icon: typeof Flame; count: number }[] = [
    { id: 'memes', label: '全网热门梗库', icon: Flame, count: data.hotMemes.length },
    { id: 'music', label: '热门音乐 / BGM 库', icon: Music, count: data.hotMusic.length },
    { id: 'forbidden', label: '违禁词红线', icon: ShieldAlert, count: data.forbiddenWords.length },
    { id: 'rules', label: '平台流量规则', icon: Compass, count: data.platformRules.length },
    { id: 'brand', label: '品牌知识资产', icon: BookOpen, count: data.brandKnowledge.length },
  ];

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-7 space-y-6 gy-view-in">
      <div>
        <h1 className="text-[22px] font-bold text-[#0F0F24] tracking-tight">知识库 · 热点梗与流量规则中枢</h1>
        <p className="text-[13px] text-[#6B6E7B] mt-1">
          沉淀全网爆梗、卡点音乐、品牌卖点规范与广告法红线，自动注入全部四个视频创作模式与审片拦截。
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-black/[0.06] pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] text-[13px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F0F24] text-white'
                  : 'bg-white/80 text-[#4B4E5C] border border-black/[0.06] hover:bg-white hover:text-[#0F0F24]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
              <span className={`text-[11px] font-mono ${active ? 'text-white/75' : 'text-[#838591]'}`}>
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Hot Memes Tab */}
      {tab === 'memes' && (
        <div className="space-y-5">
          {!isViewer && (
            <div className="bg-white rounded-[14px] border border-black/[0.06] p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <label className="block text-[11.5px] font-medium text-[#6B6E7B] mb-1">新热梗标题</label>
                <input
                  type="text"
                  value={memeTitle}
                  onChange={(e) => setMemeTitle(e.target.value)}
                  placeholder="例如：「一秒消除班味」早八变装梗"
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                />
              </div>
              <div className="md:col-span-6">
                <label className="block text-[11.5px] font-medium text-[#6B6E7B] mb-1">前 3 秒钩子口播模板</label>
                <input
                  type="text"
                  value={memeHook}
                  onChange={(e) => setMemeHook(e.target.value)}
                  placeholder="输入大白话开场台词模板..."
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="button"
                  onClick={handleAddMeme}
                  className="w-full py-2 px-3 rounded-[10px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  收录热梗
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.hotMemes.map((meme) => (
              <div
                key={meme.id}
                className="gy-card-interactive bg-white rounded-[16px] border border-black/[0.06] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-[15px] font-semibold text-[#0F0F24]">{meme.title}</h3>
                    <span className="shrink-0 text-[12px] font-mono font-semibold text-[#D97706] bg-[#FFFBEB] border border-[#FDE68A] px-2 py-0.5 rounded-md">
                      热度 {meme.heatScore}
                    </span>
                  </div>
                  <div className="text-[13px] text-[#2A2D3A] bg-[#F8F9FB] rounded-[10px] p-3 border border-[#ECEEF4]">
                    <div className="text-[11px] font-medium text-[#838591] mb-1">前 3 秒钩子模板</div>
                    “{meme.hookTemplate}”
                  </div>
                  <div className="text-[12.5px] text-[#6B6E7B]">衔接示例：{meme.exampleLine}</div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#F2F3F7]">
                  <span className="text-[11.5px] text-[#838591]">
                    适用：{meme.applicableCategories.join(' / ')}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isViewer}
                      onClick={() => onApplyToCreate('simple', `套用热门梗「${meme.title}」：${meme.hookTemplate}`)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-[#0F0F24] text-white text-[12px] font-medium hover:bg-[#232346] disabled:opacity-40 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      套用拍简易片
                    </button>
                    <button
                      type="button"
                      disabled={isViewer}
                      onClick={() => onApplyToCreate('drama', `把热梗「${meme.title}」改写成红果短剧软广：${meme.hookTemplate}`)}
                      className="px-3 py-1.5 rounded-[8px] border border-[#E2E4EC] text-[#0F0F24] text-[12px] font-medium hover:bg-[#F6F7FA] disabled:opacity-40 cursor-pointer"
                    >
                      转红果短剧
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hot Music Tab */}
      {tab === 'music' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {data.hotMusic.map((music) => {
            const playing = playingMusicId === music.id;
            return (
              <div
                key={music.id}
                className="bg-white rounded-[16px] border border-black/[0.06] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[15px] font-semibold text-[#0F0F24]">{music.title}</h3>
                    <span className="text-[11.5px] font-mono font-semibold text-[#36B285] bg-[#EBF9F3] px-2 py-0.5 rounded">
                      {music.bpm} BPM
                    </span>
                  </div>
                  <div className="text-[12.5px] text-[#525563]">情绪氛围：{music.mood}</div>
                  <div className="text-[12px] text-[#6B6E7B] bg-[#F8F9FB] rounded-[10px] p-3 border border-[#ECEEF4]">
                    <div className="text-[11px] font-medium text-[#838591] mb-1">推荐剪辑卡点位</div>
                    {music.beatPoints}
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#F2F3F7]">
                  <span className="text-[11.5px] text-[#838591]">{music.sceneTag}</span>
                  <button
                    type="button"
                    onClick={() => previewBeat(music)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[12px] font-medium transition-colors cursor-pointer ${
                      playing
                        ? 'bg-[#36B285] text-white'
                        : 'bg-[#0F0F24] text-white hover:bg-[#232346]'
                    }`}
                  >
                    {playing ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5" />}
                    {playing ? '试听中' : '试听卡点节拍'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Forbidden Words Tab */}
      {tab === 'forbidden' && (
        <div className="space-y-4">
          {!isViewer && (
            <div className="bg-white rounded-[14px] border border-black/[0.06] p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-3">
                <label className="block text-[11.5px] font-medium text-[#6B6E7B] mb-1">违禁词 / 敏感词</label>
                <input
                  type="text"
                  value={newWord}
                  onChange={(e) => setNewWord(e.target.value)}
                  placeholder="如：国家级、根治"
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[11.5px] font-medium text-[#6B6E7B] mb-1">合规替换建议</label>
                <input
                  type="text"
                  value={newReplacement}
                  onChange={(e) => setNewReplacement(e.target.value)}
                  placeholder="如：品质口碑款"
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[11.5px] font-medium text-[#6B6E7B] mb-1">拦截级别</label>
                <select
                  value={newSeverity}
                  onChange={(e) => setNewSeverity(e.target.value as 'BLOCK' | 'WARN')}
                  className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px] bg-white"
                >
                  <option value="BLOCK">强拦截（出片前阻止扣费）</option>
                  <option value="WARN">提示优化</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <button
                  type="button"
                  onClick={handleAddForbidden}
                  className="w-full py-2 px-3 rounded-[10px] bg-[#0F0F24] text-white text-[13px] font-medium hover:bg-[#232346] cursor-pointer"
                >
                  添加红线
                </button>
              </div>
            </div>
          )}

          <div className="bg-white rounded-[16px] border border-black/[0.06] overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[12px] font-medium text-[#838591] bg-[#FAFBFD] border-b border-[#F1F2F6]">
                  <th className="py-3 px-5">违禁词</th>
                  <th className="py-3 px-4">策略级别</th>
                  <th className="py-3 px-4">合规替换表达</th>
                  <th className="py-3 px-4">归属分类</th>
                  <th className="py-3 px-5 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F8] text-[13px]">
                {data.forbiddenWords.map((fw) => (
                  <tr key={fw.id} className="hover:bg-[#FAFBFD]">
                    <td className="py-3 px-5 font-semibold text-[#0F0F24]">{fw.word}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[11.5px] font-medium px-2 py-0.5 rounded ${
                          fw.severity === 'BLOCK'
                            ? 'bg-[#FFF1F2] text-[#BE123C]'
                            : 'bg-[#FFFBEB] text-[#B45309]'
                        }`}
                      >
                        {fw.severity === 'BLOCK' ? '出片强拦截' : '风险提示'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[#36B285] font-medium">{fw.replacement}</td>
                    <td className="py-3 px-4 text-[#6B6E7B]">{fw.category}</td>
                    <td className="py-3 px-5 text-right">
                      {!isViewer && (
                        <button
                          type="button"
                          onClick={() => handleDeleteForbidden(fw.id)}
                          className="p-1.5 text-[#838591] hover:text-[#BE123C] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Platform Rules Tab */}
      {tab === 'rules' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.platformRules.map((rule) => (
            <div key={rule.id} className="bg-white rounded-[16px] border border-black/[0.06] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold text-[#36B285] bg-[#EBF9F3] px-2.5 py-0.5 rounded">
                  {rule.platform}
                </span>
              </div>
              <h3 className="text-[16px] font-semibold text-[#0F0F24]">{rule.title}</h3>
              <div className="space-y-2 text-[13px] text-[#4B4E5C]">
                <p><strong className="text-[#0F0F24]">前 3 秒钩子规范：</strong>{rule.hookSpec}</p>
                <p><strong className="text-[#0F0F24]">剪辑节奏要求：</strong>{rule.pacingSpec}</p>
                <p><strong className="text-[#0F0F24]">过审合规边界：</strong>{rule.complianceSpec}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Brand Knowledge Tab */}
      {tab === 'brand' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.brandKnowledge.map((item) => (
            <div key={item.id} className="bg-white rounded-[16px] border border-black/[0.06] p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-[#0F0F24]">{item.title}</h3>
                <span className="text-[11px] font-mono text-[#838591]">{item.updatedAt.slice(0, 10)}</span>
              </div>
              <p className="text-[13px] text-[#4B4E5C] leading-relaxed">{item.content}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
