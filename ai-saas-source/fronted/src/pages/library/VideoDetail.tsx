import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import { friendlyError, jobUrl, post, put, request } from '../../api';
import { useWorkspace } from '../../components/UI';
import { Btn, Card, Dialog, Field, Notice, PageHead } from '../../gy/ui';
import { useListBack } from '../../gy/listNavigation';
import { formatRR, MODE_LABEL, shortTime, type Verdict } from '../projects/data';
import { PRICE_NO, RELAY, Review } from '../projects/StepOutput';
import {
  hookLabel,
  personaLabel,
  reviewState,
  sceneLabel,
  videoName,
  type VideoDetail as Detail,
} from './data';
import PerfPanel from './PerfPanel';
import { CampaignBlock, NamingRow } from './CampaignBlock';
import { CopyName } from './parts';

/** 回到项目的出片步；框架模式带上方向，让对应的那条出片线显示出来 */
export function projectLink(
  v: Pick<Detail, 'projectFlow' | 'projectPath' | 'direction' | 'mode'>,
  extra = '',
) {
  if (!v.projectFlow) return v.projectPath;
  const dir = v.mode === 'FRAMEWORK' && v.direction ? `&dir=${v.direction.id}` : '';
  // 短剧是 5 步条（商品→设定→剧本→分镜→出片），出片在第 5 步；其余模式出片在第 4 步
  const outputStep = v.mode === 'STORY' ? 5 : 4;
  return `${v.projectPath}?step=${outputStep}${dir}${extra}`;
}

/** 成片详情：视频、审片（和项目详情同一份）、投放数据、接力、来源、出片词 */
export default function VideoDetail() {
  const { id = '' } = useParams();
  const { client, notify } = useWorkspace();
  const navigate = useNavigate();
  const goBack = useListBack('/library');
  const cache = useQueryClient();
  const key = [client.id, 'video', id];
  const q = useQuery({
    queryKey: key,
    queryFn: () => request<Detail>(`/clients/${client.id}/video-library/${id}`),
  });
  const [busy, setBusy] = useState(false);
  const [publishBusy, setPublishBusy] = useState(false);
  const [err, setErr] = useState('');
  // A-3 局部镜头重生成弹窗状态
  const [regenOpen, setRegenOpen] = useState(false);
  const [regenKeys, setRegenKeys] = useState<string[]>([]);
  const [regenAsk, setRegenAsk] = useState('');
  const [lockConsistency, setLockConsistency] = useState(true);
  const [regenBusy, setRegenBusy] = useState(false);
  const [regenErr, setRegenErr] = useState('');

  // A-6 客户成片反馈收集状态
  const fbQuery = useQuery({
    queryKey: [client.id, 'video-feedback', id],
    queryFn: () =>
      request<{
        items: {
          id: string;
          status: 'USABLE' | 'NEEDS_EDIT' | 'REJECTED';
          satisfiedTags: string[];
          issueTags: string[];
          note: string;
          reviewer: string;
          createdAt: string;
        }[];
      }>(`/clients/${client.id}/jobs/${id}/feedback`),
  });
  const [fbStatus, setFbStatus] = useState<'USABLE' | 'NEEDS_EDIT' | 'REJECTED'>('USABLE');
  const [fbGood, setFbGood] = useState<string[]>(['前3秒钩子吸睛']);
  const [fbIssues, setFbIssues] = useState<string[]>([]);
  const [fbNote, setFbNote] = useState('');
  const [fbBusy, setFbBusy] = useState(false);

  const apply = (next: Detail) => {
    cache.setQueryData(key, next);
    void cache.invalidateQueries({ queryKey: [client.id, 'video-library'] });
  };
  const back = (
    <button type="button" className="gy-backlink" onClick={goBack}>
      <ChevronLeft size={14} aria-hidden="true" />
      返回资产库
    </button>
  );
  if (q.isPending)
    return (
      <div className="gy-page gy-new">
        {back}
        <span className="gy-muted">正在加载成片…</span>
      </div>
    );
  const v = q.data;
  if (!v)
    return (
      <div className="gy-page gy-new">
        {back}
        <Notice tone="error" title="成片加载失败">
          {(q.error as Error | null)?.message ?? '它可能已经不在了。'}
        </Notice>
      </div>
    );
  const [state, tone] = reviewState(v);
  const verdict = (patch: Partial<Verdict>) => {
    setBusy(true);
    setErr('');
    const cur = v.verdict;
    put(`/clients/${client.id}/jobs/${v.id}/verdict`, {
      rating: 'rating' in patch ? patch.rating : (cur?.rating ?? null),
      reason: 'reason' in patch ? patch.reason : (cur?.reason ?? ''),
      use: 'use' in patch ? patch.use : (cur?.use ?? null),
      revision: cur?.revision ?? 0,
    })
      .then(async () => {
        await q.refetch();
        void cache.invalidateQueries({ queryKey: [client.id, 'video-library'] });
        void cache.invalidateQueries({ queryKey: [client.id, 'project-flow'] });
      })
      .catch(async (e: Error) => {
        setErr(e.message);
        await q.refetch();
      })
      .finally(() => setBusy(false));
  };
  const copy = (text: string, done: string) =>
    void navigator.clipboard
      ?.writeText(text)
      .then(() => notify(done))
      .catch(() => notify('浏览器不让复制，可以手动选中复制'));
  const relayOff = !v.projectFlow
    ? '这个项目在旧的制作页里，不能从这里接力'
    : !v.hasOutput
      ? '这一版还没出好'
      : '';

  const submitRegen = async () => {
    if (!regenKeys.length) {
      setRegenErr('请至少勾选一个需要局部重生成的镜头或片段。');
      return;
    }
    if (!regenAsk.trim()) {
      setRegenErr('请用大白话填写修改要求，例如「第2镜商品特写拉近、保留原模特衣服和光影」。');
      return;
    }
    setRegenBusy(true);
    setRegenErr('');
    try {
      const r = await post<{ ok: boolean; newJobId: string; versionNo: number }>(
        `/clients/${client.id}/jobs/${v.id}/regenerate-shots`,
        {
          shotKeys: regenKeys,
          instruction: regenAsk.trim(),
          lockConsistency,
        },
      );
      void cache.invalidateQueries({ queryKey: [client.id, 'video-library'] });
      void cache.invalidateQueries({ queryKey: [client.id, 'project-flow'] });
      setRegenOpen(false);
      notify(`局部镜头已重新生成（第 ${r.versionNo} 版，扣 1 积分），已自动锁定其余画面与音轨一致`);
      navigate(`/library/${r.newJobId}`);
    } catch (e) {
      setRegenErr(friendlyError(e));
    } finally {
      setRegenBusy(false);
    }
  };

  const submitFeedback = async () => {
    setFbBusy(true);
    setErr('');
    try {
      await post(`/clients/${client.id}/jobs/${v.id}/feedback`, {
        status: fbStatus,
        satisfiedTags: fbGood,
        issueTags: fbIssues,
        note: fbNote.trim(),
      });
      setFbNote('');
      await fbQuery.refetch();
      notify('成片反馈已记录并关联到当前项目与版本');
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setFbBusy(false);
    }
  };

  const togglePublish = async () => {
    setPublishBusy(true);
    setErr('');
    const next = !v.publishedToAssetLib;
    try {
      await post(`/clients/${client.id}/jobs/${v.id}/publish-asset`, { published: next });
      await q.refetch();
      void cache.invalidateQueries({ queryKey: [client.id, 'video-library'] });
      void cache.invalidateQueries({ queryKey: [client.id, 'campaigns'] });
      void cache.invalidateQueries({ queryKey: [client.id, 'campaign-detail'] });
      void cache.invalidateQueries({ queryKey: [client.id, 'sub-teams'] });
      notify(next ? '已一键归入公共资产库，全品牌成员均可查看与复用' : '已从公共资产库移出，恢复为仅活动项目内沉淀');
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setPublishBusy(false);
    }
  };

  return (
    <div className="gy-page gy-new">
      {back}
      <PageHead
        title={videoName(v)}
        description={`${v.product?.name ?? '商品不在了'} · ${shortTime(v.createdAt)} 生成 · ${MODE_LABEL[v.mode] ?? '其他'}${v.campaignName ? ` · 活动「${v.campaignName}」` : ''}`}
      >
        {v.campaignId && (
          <Btn variant="ghost" onClick={() => navigate(`/campaigns/${v.campaignId}`)}>
            所属活动
          </Btn>
        )}
        <Btn onClick={() => navigate(projectLink(v))}>回到任务</Btn>
        {v.hasOutput && (
          <>
            <Btn
              variant="secondary"
              busy={publishBusy}
              onClick={() => void togglePublish()}
            >
              {v.publishedToAssetLib ? '移出公共资产库' : '一键归入公共资产库'}
            </Btn>
            <Btn
              variant="secondary"
              onClick={() => {
                setRegenErr('');
                setRegenKeys(v.segments[0] ? [v.segments[0].key] : []);
                setRegenOpen(true);
              }}
            >
              局部镜头重生成
            </Btn>
            <a className="gy-btn secondary" href={jobUrl(client.id, v.id, 'srt', true)}>
              下载字幕
            </a>
            <a className="gy-btn primary" href={jobUrl(client.id, v.id, 'mp4', true)}>
              下载视频
            </a>
          </>
        )}
      </PageHead>
      {err && <Notice tone="error">{err}</Notice>}
      <div className="gy-vdet">
        <Card className="gy-vplayer">
          {v.hasOutput ? (
            <video
              src={jobUrl(client.id, v.id)}
              controls
              playsInline
              preload="metadata"
              aria-label={`成片：${videoName(v)}`}
              className={v.ratio === '16:9' ? 'land' : ''}
            />
          ) : (
            <div className="gy-vgen off">
              <b>{state}</b>
              <small>{v.message}</small>
            </div>
          )}
          <dl className="gy-kv">
            <dt>时长</dt>
            <dd>
              {v.duration} 秒 · {formatRR(v)}
            </dd>
            <dt>审片</dt>
            <dd>
              <span
                className={`gy-pill ${tone === 'ok' ? 'ok' : tone === 'wait' ? 'warn' : 'idle'}`}
              >
                {state}
              </span>
              {v.verdict?.rating === 'BAD' && v.verdict.reason ? ` 差在：${v.verdict.reason}` : ''}
            </dd>
            <dt>视频编号</dt>
            <dd>{v.code}</dd>
            <dt>命名</dt>
            <dd>
              <NamingRow v={v} apply={apply} />
            </dd>
          </dl>
        </Card>
        <div className="gy-vcol">
          {v.hasOutput && (
            <Card className="gy-pjs">
              <h3>
                审片<small>和项目里这一版的审片是同一份</small>
              </h3>
              <Review v={v} busy={busy} onSave={verdict} />
            </Card>
          )}
          <Card className="gy-pjs">
            <h3>
              客户成片反馈<small>自动关联项目「{v.projectName}」· 第 {v.no} 版</small>
            </h3>
            <div style={{ display: 'grid', gap: 10 }}>
              <div className="gy-row" role="group" aria-label="成片可用结论">
                {(
                  [
                    ['USABLE', '可直接投放'],
                    ['NEEDS_EDIT', '局部需修改'],
                    ['REJECTED', '暂不采用'],
                  ] as const
                ).map(([code, label]) => (
                  <Btn
                    key={code}
                    size="xs"
                    variant={fbStatus === code ? 'primary' : 'secondary'}
                    onClick={() => setFbStatus(code)}
                  >
                    {label}
                  </Btn>
                ))}
              </div>
              <div>
                <small className="gy-muted" style={{ display: 'block', marginBottom: 6 }}>
                  满意亮点（可多选）
                </small>
                <div className="gy-row" style={{ flexWrap: 'wrap' }}>
                  {['前3秒钩子吸睛', '商品外观还原准', '节奏流畅', '口播自然'].map((t) => {
                    const on = fbGood.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        className="gy-chip"
                        aria-pressed={on}
                        onClick={() =>
                          setFbGood((cur) => (on ? cur.filter((x) => x !== t) : [...cur, t]))
                        }
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <small className="gy-muted" style={{ display: 'block', marginBottom: 6 }}>
                  待改进项（可多选）
                </small>
                <div className="gy-row" style={{ flexWrap: 'wrap' }}>
                  {['局部画面瑕疵', '商品细节偏差', '台词需调整', '尾帧收尾太快'].map((t) => {
                    const on = fbIssues.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        className="gy-chip"
                        aria-pressed={on}
                        onClick={() =>
                          setFbIssues((cur) => (on ? cur.filter((x) => x !== t) : [...cur, t]))
                        }
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="gy-row">
                <input
                  className="gy-input"
                  value={fbNote}
                  placeholder="补充具体建议（如第 2 镜鞋面反光略强、字幕字号再大一点）"
                  onChange={(e) => setFbNote(e.target.value)}
                />
                <Btn size="xs" variant="primary" busy={fbBusy} onClick={() => void submitFeedback()}>
                  提交反馈
                </Btn>
              </div>
              {(fbQuery.data?.items ?? []).length > 0 && (
                <div style={{ display: 'grid', gap: 6, marginTop: 4, borderTop: '1px solid rgba(15,23,42,0.08)', paddingTop: 10 }}>
                  {(fbQuery.data?.items ?? []).map((item) => (
                    <div key={item.id} style={{ fontSize: 12, color: '#334155', display: 'grid', gap: 2 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span className={`gy-pill ${item.status === 'USABLE' ? 'ok' : 'warn'}`}>
                          {item.status === 'USABLE' ? '可直接投放' : item.status === 'NEEDS_EDIT' ? '局部需修改' : '暂不采用'}
                        </span>
                        <b>{item.reviewer}</b>
                        <span className="gy-muted">{shortTime(item.createdAt)}</span>
                      </div>
                      {item.satisfiedTags.length > 0 && (
                        <span className="gy-muted">满意：{item.satisfiedTags.join('、')}</span>
                      )}
                      {item.issueTags.length > 0 && (
                        <span className="gy-muted">待改：{item.issueTags.join('、')}</span>
                      )}
                      {item.note && <span>备注：{item.note}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
          <CampaignBlock jobId={v.id} />
          <PerfPanel v={v} apply={apply} reload={q.refetch} />
          <Card className="gy-pjs">
            <h3>基于这条再做一条</h3>
            <div className="gy-rlgrid">
              {RELAY.map(([k, t]) => {
                const off = relayOff || (k === 'price' && !v.hasPrice ? PRICE_NO : '');
                return (
                  <button
                    key={k}
                    type="button"
                    className="gy-rlbtn"
                    disabled={!!off}
                    title={off || undefined}
                    onClick={() => navigate(projectLink(v, `&relay=${k}&from=${v.id}`))}
                  >
                    <b>{t}</b>
                    <small>
                      {off && k === 'price' && !relayOff ? '要先在商品库补真实价格' : RELAY_TIP[k]}
                    </small>
                  </button>
                );
              })}
            </div>
            {relayOff ? (
              <span className="gy-fine">{relayOff}。</span>
            ) : (
              !v.hasPrice && <span className="gy-fine">「换价格说法」先灰着：{PRICE_NO}。</span>
            )}
          </Card>
          <Card className="gy-pjs">
            <h3>来源</h3>
            <dl className="gy-kv">
              <dt>商品</dt>
              <dd>
                {v.product ? (
                  <Link to={`/products/${v.product.anchorId}`}>{v.product.name}</Link>
                ) : (
                  '商品不在了'
                )}
              </dd>
              <dt>所属活动</dt>
              <dd>
                {v.campaignId && v.campaignName ? (
                  <Link to={`/campaigns/${v.campaignId}`}>{v.campaignName}</Link>
                ) : (
                  '未归属活动项目'
                )}
              </dd>
              <dt>所属分团队</dt>
              <dd>{v.subTeamName || '品牌共享'}</dd>
              <dt>公共资产库</dt>
              <dd>
                <span className={`gy-pill ${v.publishedToAssetLib ? 'ok' : 'idle'}`}>
                  {v.publishedToAssetLib ? '已归入公共资产库' : '仅活动项目内沉淀'}
                </span>
              </dd>
              <dt>创作任务</dt>
              <dd>
                <Link to={projectLink(v)}>{v.projectName}</Link>
              </dd>
              <dt>创作方式</dt>
              <dd>{MODE_LABEL[v.mode] ?? '其他'}</dd>
              {v.direction && (
                <>
                  <dt>方向</dt>
                  <dd>
                    {v.direction.letter ? `方向 ${v.direction.letter} · ` : ''}
                    {v.direction.title || '没起名的方向'}
                  </dd>
                </>
              )}
              {v.reference && (
                <>
                  <dt>参考视频</dt>
                  <dd>
                    <Link to={`/references/${v.reference.assetId}`}>{v.reference.name}</Link>
                  </dd>
                </>
              )}
              <dt>版本</dt>
              <dd>
                第 {v.no} 版{v.jobNo !== v.no ? `（项目里第 ${v.jobNo} 次出片）` : ''}
              </dd>
              <dt>开头类型</dt>
              <dd>{hookLabel(v)}</dd>
              <dt>人群</dt>
              <dd>{personaLabel(v)}</dd>
              <dt>场景</dt>
              <dd>{sceneLabel(v)}</dd>
              <dt>这一版改了什么</dt>
              <dd>{v.note || '—'}</dd>
              <dt>标准命名</dt>
              <dd>
                {v.standardName ? (
                  <code className="gy-stdname">{v.standardName}</code>
                ) : (
                  <span className="gy-unnamed">未规范化</span>
                )}{' '}
                <CopyName name={v.standardName} />
                <small className="gy-fine" style={{ display: 'block' }}>
                  上传千川时用它命名，导入数据时自动匹配。
                </small>
              </dd>
              <dt>投放用名</dt>
              <dd>
                <code className="gy-adnm">{v.adName}</code>{' '}
                <Btn size="xs" variant="ghost" onClick={() => copy(v.adName, '投放用名已复制')}>
                  复制
                </Btn>
                <small className="gy-fine" style={{ display: 'block' }}>
                  旧的命名方式，导入时也认。
                </small>
              </dd>
            </dl>
          </Card>
          <Card className="gy-pjs">
            <h3>
              出片词<small>{v.segments.length} 段 · 出这一版时用的</small>
              <Btn
                size="xs"
                variant="ghost"
                onClick={() => copy(v.segments.map((x) => x.text).join('\n\n'), '出片词已复制')}
              >
                复制出片词
              </Btn>
            </h3>
            <div className="gy-ocprm">
              {v.segments.map((x) => (
                <div className="gy-pseg" key={x.key}>
                  <span className="pst">{x.title}</span>
                  <span>{x.text}</span>
                </div>
              ))}
              {!v.segments.length && <span className="gy-muted">这一版没有记下出片词</span>}
            </div>
            {v.carriedReasons.length > 0 && (
              <span className="gy-fine">带上了之前“差”的原因：{v.carriedReasons.join('；')}</span>
            )}
          </Card>
        </div>
      </div>
      {regenOpen && (
        <Dialog
          title={`局部镜头重生成 · 第 ${v.no} 版`}
          width={620}
          onClose={() => setRegenOpen(false)}
          footer={
            <>
              <Btn variant="ghost" onClick={() => setRegenOpen(false)}>
                取消
              </Btn>
              <Btn variant="primary" busy={regenBusy} onClick={() => void submitRegen()}>
                局部重生成新版本（1 积分）
              </Btn>
            </>
          }
        >
          {regenErr && <Notice tone="error">{regenErr}</Notice>}
          <p className="gy-muted" style={{ marginBottom: 10 }}>
            仅勾选存在瑕疵的分镜或时间段，其余完好镜头原样保留，无需整条重做。
          </p>
          <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
            {v.segments.map((seg) => {
              const checked = regenKeys.includes(seg.key);
              return (
                <label
                  key={seg.key}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 10,
                    border: checked ? '1px solid #0f172a' : '1px solid rgba(15,23,42,0.12)',
                    background: checked ? 'rgba(15,23,42,0.04)' : 'transparent',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setRegenKeys((cur) =>
                        e.target.checked ? [...cur, seg.key] : cur.filter((k) => k !== seg.key),
                      )
                    }
                  />
                  <div style={{ fontSize: 13 }}>
                    <b>{seg.title}</b>
                    <div className="gy-muted" style={{ fontSize: 12, marginTop: 2 }}>
                      {seg.text}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
          <Field label="局部修改要求（用大白话描述想改什么）" required htmlFor="regen-ask">
            <textarea
              id="regen-ask"
              className="gy-textarea"
              rows={3}
              value={regenAsk}
              placeholder="例：把选中镜头的鞋面材质拍更清晰，手部动作放慢，不要改变背景光线和人物穿搭"
              onChange={(e) => setRegenAsk(e.target.value)}
            />
          </Field>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={lockConsistency}
              onChange={(e) => setLockConsistency(e.target.checked)}
            />
            <span>严格锁定前后镜头的人物长相、商品外观、场景光色与原音轨一致性</span>
          </label>
        </Dialog>
      )}
    </div>
  );
}
const RELAY_TIP: Record<string, string> = {
  hook: '前 3 秒换一种开头',
  scene: '换个拍摄地方',
  persona: '换给另一群人看',
  price: '换一种讲价格的方式',
};
