import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link2, Music2, Sparkles } from 'lucide-react';
import { friendlyError, post } from '../../api';
import { useWorkspace } from '../../components/UI';
import { Btn, Dialog, Field, Notice } from '../../gy/ui';
import GySelect from '../../gy/Select';
import type { Asset } from '../../types';

export function isBgmAsset(a: Asset): boolean {
  if (a.kind !== 'VOICE') return false;
  if (a.metadata?.subKind === 'BGM') return true;
  return (a.tags || '')
    .split(/[,，]/)
    .some((t) => t.trim().toUpperCase() === 'BGM');
}

const MOODS = ['快节奏爆量', '高级质感', '日常种草', '剧情反转', '轻快卡点'] as const;
const BPMS = [92, 108, 118, 124, 132] as const;

const DOUYIN_QUICK_SAMPLES = [
  {
    label: '千川爆量卡点热歌',
    raw: '复制打开抖音，看看【千川爆量卡点电音 · 128BPM】的配乐 https://v.douyin.com/iHotBeat99/',
    mood: '快节奏爆量',
    bpm: 124,
  },
  {
    label: '服饰走秀轻奢节拍',
    raw: '8.45 复制打开抖音，查看收藏配乐【轻奢极简秀场节奏】 https://v.douyin.com/iRunway88/',
    mood: '高级质感',
    bpm: 108,
  },
  {
    label: '早八生活感轻快 BGM',
    raw: '复制打开抖音，收藏音乐【早八通勤氛围轻电子】 https://v.douyin.com/iMorning66/',
    mood: '日常种草',
    bpm: 118,
  },
] as const;

function parseDouyinShareText(raw: string): { url: string; title: string } {
  const text = raw.trim();
  const urlMatch = text.match(/https?:\/\/[^\s，。！？]+/i);
  const url = urlMatch ? urlMatch[0] : '';

  const bracketMatch =
    text.match(/[【「《]([^】」》]{2,48})[】」》]/) ||
    text.match(/#([^\s#]{2,36})/);
  if (bracketMatch?.[1]) {
    return { url, title: bracketMatch[1].trim() };
  }

  const stripped = text
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/复制打开抖音|打开抖音|看看|查看收藏配乐|收藏音乐|的作品|的配乐/g, '')
    .replace(/[\d.]+/g, ' ')
    .replace(/[，。！？：:,!?\s]+/g, ' ')
    .trim();
  if (stripped.length >= 2) {
    return { url, title: stripped.slice(0, 38) };
  }
  if (url) {
    const slug = url.split('/').filter(Boolean).pop()?.slice(0, 14) || '热歌';
    return { url, title: `抖音收藏 BGM · ${slug}` };
  }
  return { url: '', title: '' };
}

export default function DouyinBgmImportModal({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported?: (asset: Asset) => void;
}) {
  const { client, notify } = useWorkspace();
  const cache = useQueryClient();
  const [rawText, setRawText] = useState('');
  const [name, setName] = useState('');
  const [mood, setMood] = useState<string>(MOODS[0]);
  const [bpm, setBpm] = useState<number>(124);
  const [parsedUrl, setParsedUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const handleRawChange = (val: string) => {
    setRawText(val);
    setErr('');
    const parsed = parseDouyinShareText(val);
    setParsedUrl(parsed.url);
    if (parsed.title) setName(parsed.title);
  };

  const applySample = (sample: (typeof DOUYIN_QUICK_SAMPLES)[number]) => {
    handleRawChange(sample.raw);
    setMood(sample.mood);
    setBpm(sample.bpm);
  };

  const handleSubmit = async () => {
    const finalName = name.trim();
    if (!finalName && !rawText.trim()) {
      setErr('请粘贴抖音收藏分享链接 / 口令，或输入 BGM 曲名。');
      return;
    }
    const resolvedName = finalName || parseDouyinShareText(rawText).title || '抖音收藏 BGM';
    setSaving(true);
    setErr('');
    try {
      const created = await post<Asset>(`/clients/${client.id}/assets`, {
        kind: 'VOICE',
        name: resolvedName,
        tags: `BGM,抖音收藏,${mood}`,
        metadata: {
          subKind: 'BGM',
          source: 'douyin-fav',
          douyinUrl: parsedUrl || rawText.trim().slice(0, 200),
          mood,
          bpm,
          durationSec: 30,
        },
      });
      await Promise.all([
        cache.invalidateQueries({ queryKey: [client.id, 'assets'] }),
        cache.invalidateQueries({ queryKey: [client.id, 'assets-raw'] }),
      ]);
      notify(`已将「${created.name}」导入品牌 BGM 库`);
      onImported?.(created);
      onClose();
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      title="从抖音收藏导入 BGM"
      width={520}
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            取消
          </Btn>
          <Btn variant="primary" busy={saving} onClick={() => void handleSubmit()}>
            解析并入库 BGM
          </Btn>
        </>
      }
    >
      {err && <Notice tone="error">{err}</Notice>}
      <div style={{ display: 'grid', gap: 12, marginTop: 6 }}>
        <Field label="抖音收藏链接 / 分享口令" required htmlFor="dy-bgm-raw">
          <textarea
            id="dy-bgm-raw"
            className="gy-textarea"
            rows={3}
            value={rawText}
            placeholder="例：复制打开抖音，看看【千川爆量卡点电音】的配乐 https://v.douyin.com/xxxxx/"
            onChange={(e) => handleRawChange(e.target.value)}
          />
          <small style={{ fontSize: 12, color: 'rgba(15, 15, 36, 0.5)' }}>
            在抖音收藏夹点击音乐「分享 → 复制链接」，直接粘贴到这里自动提取
          </small>
        </Field>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, color: 'rgba(15, 15, 36, 0.5)' }}>快捷示例：</span>
          {DOUYIN_QUICK_SAMPLES.map((s) => (
            <button
              key={s.label}
              type="button"
              className="ss-mini-btn"
              onClick={() => applySample(s)}
            >
              <Sparkles size={11} aria-hidden="true" />
              <span>{s.label}</span>
            </button>
          ))}
        </div>

        <Field label="入库曲名（可微调）" required htmlFor="dy-bgm-name">
          <input
            id="dy-bgm-name"
            className="gy-input"
            value={name}
            placeholder="自动识别或手动命名，例：千川爆量卡点鼓点"
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: 10 }}>
          <Field label="适配风格与氛围" htmlFor="dy-bgm-mood">
            <GySelect
              id="dy-bgm-mood"
              className="gy-input"
              value={mood}
              onChange={(e) => setMood(e.target.value)}
            >
              {MOODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </GySelect>
          </Field>

          <Field label="节奏 BPM" htmlFor="dy-bgm-bpm">
            <GySelect
              id="dy-bgm-bpm"
              className="gy-input"
              value={String(bpm)}
              onChange={(e) => setBpm(Number(e.target.value))}
            >
              {BPMS.map((b) => (
                <option key={b} value={b}>
                  {b} BPM
                </option>
              ))}
            </GySelect>
          </Field>
        </div>

        {parsedUrl && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '7px 10px',
              borderRadius: 8,
              background: 'rgba(54, 178, 133, 0.08)',
              border: '1px solid rgba(54, 178, 133, 0.22)',
              fontSize: 12,
              color: '#0f172a',
            }}
          >
            <Link2 size={13} aria-hidden="true" />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              已识别抖音来源：{parsedUrl}
            </span>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            color: 'rgba(15, 15, 36, 0.56)',
          }}
        >
          <Music2 size={13} aria-hidden="true" />
          <span>入库后将永久沉淀至「资产库 · BGM 库」，全团队在所有创作模式均可直接选用。</span>
        </div>
      </div>
    </Dialog>
  );
}
