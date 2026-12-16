import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { post, put, request } from '../../api';
import { useWorkspace } from '../../components/UI';
import { Btn, Dialog } from '../../gy/ui';
import './billing.css';

interface UsageRecord {
  id?: string;
  kind: string;
  label: string;
  points: number;
  status?: 'FROZEN' | 'COMMITTED' | 'REFUNDED';
  note?: string;
  by: string;
  at: string;
}

interface RechargeRecord {
  id: string;
  channelName: string;
  salesOwner: string;
  deltaPoints: number;
  note: string;
  by: string;
  at: string;
}

interface PricingItem {
  kind: string;
  label: string;
  points: number;
  mode: string;
}

interface Overview {
  settings: { freeConfirmLimit: number };
  balance?: { quota: number; used: number; frozen: number; available: number };
  pricing?: PricingItem[];
  totals: { totalCalls: number; totalPoints: number; refundedCount?: number; refundedPoints?: number };
  records: UsageRecord[];
  recharges?: RechargeRecord[];
  canManage?: boolean;
}

const KIND_LABEL: Record<string, string> = {
  ASSISTANT: '数据助手',
  KNOWLEDGE_QA: '知识问答',
  ANALYSIS: '商品识图',
  STORYBOARD: '视频拆镜',
  SCRIPT: '营销脚本',
  STORY: '短剧编导',
  VIDEO: '视频出片',
};

const STATUS_META: Record<string, { label: string; cls: string }> = {
  COMMITTED: { label: '已扣减', cls: 'is-done' },
  FROZEN: { label: '冻结中', cls: 'is-frozen' },
  REFUNDED: { label: '已退分', cls: 'is-refund' },
};

export default function Billing() {
  const { client, notify } = useWorkspace();
  const cache = useQueryClient();
  const overview = useQuery({
    queryKey: [client.id, 'billing'],
    queryFn: () => request<Overview>(`/clients/${client.id}/billing/overview`),
  });
  const [limit, setLimit] = useState<number | null>(null);
  const [tab, setTab] = useState<'usage' | 'recharges'>('usage');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMMITTED' | 'REFUNDED'>('ALL');
  const [rechargeOpen, setRechargeOpen] = useState(false);

  useEffect(() => {
    setLimit(null);
  }, [client.id]);

  useEffect(() => {
    if (limit == null && overview.data) setLimit(overview.data.settings.freeConfirmLimit);
  }, [overview.data, limit]);

  const saveLimit = async () => {
    if (limit == null) return;
    try {
      await put(`/clients/${client.id}/billing/settings`, { freeConfirmLimit: limit });
      await cache.invalidateQueries({ queryKey: [client.id, 'billing'] });
      notify('免确认积分阈值已保存');
    } catch (e) {
      notify((e as Error).message);
    }
  };

  const o = overview.data;
  const bal = o?.balance ?? {
    quota: 500,
    used: o?.totals.totalPoints ?? 0,
    frozen: 0,
    available: Math.max(0, 500 - (o?.totals.totalPoints ?? 0)),
  };
  const records = (o?.records ?? []).filter((r) => {
    const st = r.status ?? 'COMMITTED';
    if (statusFilter === 'ALL') return true;
    return st === statusFilter;
  });
  const recharges = o?.recharges ?? [];

  return (
    <div className="bl gy-new">
      <header className="bl-head">
        <div>
          <h1>积分账本</h1>
          <p>
            {client.name} · 全链路 AI 调用统一按 1 积分/次扣减，任务失败或取消自动退回
          </p>
        </div>
        {o?.canManage && (
          <div className="bl-range">
            <Btn variant="primary" onClick={() => setRechargeOpen(true)}>
              渠道充值 / 调额
            </Btn>
          </div>
        )}
      </header>

      <div className="bl-cards bl-cards-4">
        {[
          ['可用积分', String(bal.available), '分', 'is-accent'],
          ['空间总额度', String(bal.quota), '分', ''],
          ['累计消耗', String(o?.totals.totalPoints ?? 0), '分', ''],
          ['失败已退分', String(o?.totals.refundedPoints ?? 0), `分 · ${o?.totals.refundedCount ?? 0} 次`, ''],
        ].map(([k, v, u, cls]) => (
          <div key={k} className={`bl-card ${cls}`}>
            <span>{k}</span>
            <strong>
              {v}
              {u && <small>{u}</small>}
            </strong>
          </div>
        ))}
      </div>

      <section className="bl-confirm" aria-label="扣费规则与免确认阈值">
        <div>
          <h2>统一计费标准与出片确认</h2>
          <p>
            {(limit ?? 0) > 0
              ? `单次操作消耗不超过 ${limit} 积分自动执行，超出时弹窗确认；所有 AI 识图、问答、脚本、分镜与出片现阶段统一 1 积分/次`
              : '当前每次出片前均需确认；设置免确认阈值后，阈值内将自动执行'}
          </p>
          {o?.pricing && o.pricing.length > 0 && (
            <div className="bl-pricing-row">
              {o.pricing.map((p) => (
                <span key={p.kind} className="bl-price-tag">
                  {p.label} <b>{p.points} 分</b>
                </span>
              ))}
            </div>
          )}
        </div>
        <label htmlFor="bl-limit">
          免确认阈值
          <span>
            <input
              id="bl-limit"
              type="number"
              min={0}
              max={100000}
              step={1}
              value={limit ?? 0}
              onChange={(e) => setLimit(Math.max(0, Number(e.target.value) || 0))}
              onBlur={() => void saveLimit()}
            />
            积分
          </span>
        </label>
      </section>

      <section className="table-card" aria-label="积分流水">
        <div className="main-head bl-ledger-head">
          <div className="bl-seg" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'usage'}
              className={tab === 'usage' ? 'is-active' : ''}
              onClick={() => setTab('usage')}
            >
              调用与退分明细 ({o?.records.length ?? 0})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'recharges'}
              className={tab === 'recharges' ? 'is-active' : ''}
              onClick={() => setTab('recharges')}
            >
              渠道充值归属 ({recharges.length})
            </button>
          </div>
          {tab === 'usage' && (
            <div className="bl-seg is-sub">
              {([
                ['ALL', '全部'],
                ['COMMITTED', '已扣减'],
                ['REFUNDED', '已退分'],
              ] as const).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className={statusFilter === k ? 'is-active' : ''}
                  onClick={() => setStatusFilter(k)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {tab === 'usage' ? (
          <table className="bl-table">
            <thead>
              <tr>
                <th>类型</th>
                <th>操作说明</th>
                <th>状态</th>
                <th className="n">积分变动</th>
                <th>操作人</th>
                <th>时间</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r, i) => {
                const st = r.status ?? 'COMMITTED';
                const meta = STATUS_META[st] ?? STATUS_META.COMMITTED;
                return (
                  <tr key={r.id ?? i}>
                    <td>{KIND_LABEL[r.kind] ?? r.kind}</td>
                    <td>
                      <div>{r.label}</div>
                      {r.note && <div className="bl-subnote">{r.note}</div>}
                    </td>
                    <td>
                      <span className={`bl-status ${meta.cls}`}>{meta.label}</span>
                    </td>
                    <td className={`n ${st === 'REFUNDED' ? 'is-refund-num' : ''}`}>
                      {st === 'REFUNDED' ? `0（已退 ${r.points}）` : `-${r.points}`}
                    </td>
                    <td>{r.by}</td>
                    <td className="n">{String(r.at).slice(0, 16).replace('T', ' ')}</td>
                  </tr>
                );
              })}
              {o && !records.length && (
                <tr>
                  <td colSpan={6} className="k-none">
                    暂无符合条件的调用记录。
                  </td>
                </tr>
              )}
              {overview.isPending && (
                <tr>
                  <td colSpan={6} className="k-none">
                    正在加载…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="bl-table">
            <thead>
              <tr>
                <th>归属渠道</th>
                <th>归属销售</th>
                <th className="n">变动积分</th>
                <th>备注</th>
                <th>操作人</th>
                <th>时间</th>
              </tr>
            </thead>
            <tbody>
              {recharges.map((rc) => (
                <tr key={rc.id}>
                  <td>{rc.channelName}</td>
                  <td>{rc.salesOwner || '—'}</td>
                  <td className={`n ${rc.deltaPoints > 0 ? 'is-plus-num' : ''}`}>
                    {rc.deltaPoints > 0 ? `+${rc.deltaPoints}` : rc.deltaPoints}
                  </td>
                  <td>{rc.note || '—'}</td>
                  <td>{rc.by}</td>
                  <td className="n">{String(rc.at).slice(0, 16).replace('T', ' ')}</td>
                </tr>
              ))}
              {!recharges.length && (
                <tr>
                  <td colSpan={6} className="k-none">
                    暂无渠道充值记录。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </section>

      {rechargeOpen && (
        <RechargeDialog
          clientId={client.id}
          clientName={client.name}
          onClose={() => setRechargeOpen(false)}
          onDone={async () => {
            setRechargeOpen(false);
            await Promise.all([
              cache.invalidateQueries({ queryKey: [client.id, 'billing'] }),
              cache.invalidateQueries({ queryKey: ['team'] }),
            ]);
            notify('渠道积分额度已更新');
          }}
        />
      )}
    </div>
  );
}

function RechargeDialog({
  clientId,
  clientName,
  onClose,
  onDone,
}: {
  clientId: string;
  clientName: string;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [channelName, setChannelName] = useState('官方直客');
  const [salesOwner, setSalesOwner] = useState('');
  const [deltaPoints, setDeltaPoints] = useState(500);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async () => {
    if (!deltaPoints) return setErr('请输入非零积分数值');
    setBusy(true);
    setErr('');
    try {
      await post(`/clients/${clientId}/billing/recharge`, {
        deltaPoints,
        channelName: channelName.trim() || '官方直客',
        salesOwner: salesOwner.trim(),
        note: note.trim(),
      });
      await onDone();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={`渠道积分充值 · ${clientName}`}
      onClose={onClose}
      width={460}
      footer={
        <>
          <span style={{ flex: 1 }} />
          <Btn onClick={onClose}>取消</Btn>
          <Btn variant="primary" busy={busy} onClick={() => void submit()}>
            确认入账
          </Btn>
        </>
      }
    >
      <div className="bl-dialog-form">
        <label className="gy-field">
          <span>归属渠道</span>
          <input
            className="gy-input"
            maxLength={80}
            value={channelName}
            placeholder="例如：华东 DP 代理渠道 / 官方直客"
            onChange={(e) => setChannelName(e.target.value)}
          />
        </label>
        <label className="gy-field">
          <span>归属销售 / 渠道负责人</span>
          <input
            className="gy-input"
            maxLength={80}
            value={salesOwner}
            placeholder="例如：林晓"
            onChange={(e) => setSalesOwner(e.target.value)}
          />
        </label>
        <label className="gy-field">
          <span>充入积分（正数充值，负数核销）</span>
          <input
            className="gy-input"
            type="number"
            step={100}
            value={deltaPoints}
            onChange={(e) => setDeltaPoints(Math.trunc(Number(e.target.value) || 0))}
          />
        </label>
        <label className="gy-field">
          <span>备注说明</span>
          <input
            className="gy-input"
            maxLength={300}
            value={note}
            placeholder="例如：首月合作积分包 / 活动赠送"
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {err && <p className="gy-err">{err}</p>}
      </div>
    </Dialog>
  );
}
