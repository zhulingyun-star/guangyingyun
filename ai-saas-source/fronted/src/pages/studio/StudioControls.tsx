import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Cpu } from 'lucide-react';

export type VideoFamily = 'seedance-2.5' | 'happy-wan';

export interface VideoModelOption {
  id: VideoFamily;
  name: string;
  maxSec: number;
  summary: string;
  detail: string;
}

export const VIDEO_MODELS: VideoModelOption[] = [
  {
    id: 'seedance-2.5',
    name: 'Seedance 2.5',
    maxSec: 30,
    summary: '≤30s · 极速高转化',
    detail: '画面响应快、动作自然，适合 3–30s 爆量带货与高频测品',
  },
  {
    id: 'happy-wan',
    name: 'Happy Wan',
    maxSec: 45,
    summary: '≤45s · 长剧情稳态',
    detail: '长时长一致性更稳，支持 45s 深度讲解、复刻改编与反转短剧',
  },
];

/**
 * 精致自定义模型下拉菜单（单行收口，避免占高度的大卡片按钮堆叠）
 */
export function ModelDropdown({
  value,
  onChange,
}: {
  value: VideoFamily;
  onChange: (next: VideoFamily) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const current = VIDEO_MODELS.find((m) => m.id === value) ?? VIDEO_MODELS[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={`ds-model-dd${open ? ' is-open' : ''}`} ref={wrapRef}>
      <button
        type="button"
        className="ds-model-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Cpu size={14} aria-hidden="true" className="ds-model-ico" />
        <span className="ds-model-val">
          <b>{current.name}</b>
          <small>{current.summary}</small>
        </span>
        <ChevronDown size={14} aria-hidden="true" className="ds-model-caret" />
      </button>

      {open && (
        <div className="ds-model-pop" role="listbox" aria-label="选择出片视频模型">
          {VIDEO_MODELS.map((m) => {
            const active = m.id === value;
            return (
              <button
                key={m.id}
                type="button"
                role="option"
                aria-selected={active}
                className={`ds-model-opt${active ? ' is-active' : ''}`}
                onClick={() => {
                  onChange(m.id);
                  setOpen(false);
                }}
              >
                <div className="ds-model-opt-top">
                  <b>{m.name}</b>
                  <span className="num">{m.summary}</span>
                  {active && <Check size={14} aria-hidden="true" />}
                </div>
                <small>{m.detail}</small>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const SLIDER_MIN = 3;
const SLIDER_MAX = 45;
const TICKS = [3, 10, 15, 20, 30, 45];

export function estimateShotsFor(duration: number): number {
  if (duration <= 5) return 1;
  if (duration <= 9) return 2;
  if (duration <= 15) return 3;
  if (duration <= 25) return 4;
  if (duration <= 35) return 5;
  return 6;
}

/**
 * 拖拉式时长刻度滑块（磁吸常用档位 + 模型上限视觉锁止区）
 */
export function DurationSlider({
  value,
  maxAllowed,
  onChange,
  onSwitchToLongModel,
}: {
  value: number;
  maxAllowed: number;
  onChange: (sec: number) => void;
  onSwitchToLongModel?: () => void;
}) {
  const clamped = Math.min(value, maxAllowed);
  const pct = ((clamped - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100;
  const capPct = ((maxAllowed - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100;
  const shots = estimateShotsFor(clamped);

  const handleRange = (raw: number) => {
    const next = Math.min(maxAllowed, Math.max(SLIDER_MIN, Math.round(raw)));
    onChange(next);
  };

  return (
    <div className="ds-slider-wrap">
      <div className="ds-slider-head">
        <span className="ds-slider-readout num">
          <b>{clamped}s</b>
          <small>约 {shots} 镜节奏</small>
        </span>
        {maxAllowed < SLIDER_MAX && (
          <span className="ds-slider-cap-note">
            当前上限 {maxAllowed}s
            {onSwitchToLongModel && (
              <>
                {' · '}
                <button type="button" className="ds-link-inline" onClick={onSwitchToLongModel}>
                  切 Happy Wan 解锁 45s
                </button>
              </>
            )}
          </span>
        )}
      </div>

      <div className="ds-slider-track-box">
        <div className="ds-slider-rail" aria-hidden="true">
          <div className="ds-slider-fill" style={{ width: `${pct}%` }} />
          {maxAllowed < SLIDER_MAX && (
            <div
              className="ds-slider-locked"
              style={{ left: `${capPct}%`, width: `${100 - capPct}%` }}
            />
          )}
        </div>
        <input
          type="range"
          className="ds-slider-input"
          aria-label="拖动选择视频时长（秒）"
          min={SLIDER_MIN}
          max={SLIDER_MAX}
          step={1}
          value={clamped}
          onChange={(e) => handleRange(Number(e.target.value))}
        />
      </div>

      <div className="ds-slider-ticks" aria-label="快捷时长刻度">
        {TICKS.map((t) => {
          const locked = t > maxAllowed;
          const active = clamped === t;
          const left = ((t - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100;
          return (
            <button
              key={t}
              type="button"
              className={`ds-tick${active ? ' is-active' : ''}${locked ? ' is-locked' : ''}`}
              style={{ left: `${left}%` }}
              title={locked ? `需切换至 Happy Wan 模型解锁 ${t}s` : `快速设为 ${t} 秒`}
              onClick={() => {
                if (locked && onSwitchToLongModel) {
                  onSwitchToLongModel();
                  onChange(t);
                } else {
                  handleRange(t);
                }
              }}
            >
              {t}s
            </button>
          );
        })}
      </div>
    </div>
  );
}
