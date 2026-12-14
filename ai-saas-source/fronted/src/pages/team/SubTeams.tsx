import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { del, friendlyError, post, put } from '../../api';
import { useWorkspace } from '../../components/UI';
import { I } from '../../dz/Icon';
import GySelect from '../../gy/Select';
import { Btn, Dialog, Field, Notice } from '../../gy/ui';
import {
  useRefreshSubTeams,
  useSubTeams,
  type SubTeamDetail,
} from '../projects/campaignData';
import '../projects/campaigns.css';
import { roleOf, useTeam, type Member } from './data';

/**
 * 团队管理 · 分团队与资产权限：
 * 1) 同一品牌空间下划分多个分团队（如男鞋大促组、服饰内容组、短剧投放组），支持管理员「新建团队」、编辑成员与负责人、删除空分团队；
 * 2) 分团队视频生成资产默认隔离，管理员可在互见权限矩阵中勾选任意两组分团队互相可见，所有规则由服务端强校验。
 */
export default function SubTeams() {
  const { client, notify } = useWorkspace();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const subQ = useSubTeams();
  const teamQ = useTeam();
  const refresh = useRefreshSubTeams();

  const payload = subQ.data;
  const subTeams = payload?.subTeams ?? [];
  const canManage = !!payload?.canManage;
  const allMembers = useMemo(
    () => (teamQ.data?.members ?? []).filter((m) => m.status !== 'DISABLED'),
    [teamQ.data?.members],
  );
  // 当前品牌空间可分配的成员（包含全部管理员及已分配到当前品牌空间的成员）
  const clientMembers = useMemo(
    () =>
      allMembers.filter(
        (m) => m.allClients || m.clients.some((c) => c.id === client.id),
      ),
    [allMembers, client.id],
  );

  // 支持从侧边栏或成员页带 ?new=1 直接拉起「新建团队」弹窗
  const [editorMode, setEditorMode] = useState<'create' | SubTeamDetail | null>(null);
  const [deleting, setDeleting] = useState<SubTeamDetail | null>(null);
  const [visBusyKey, setVisBusyKey] = useState('');
  const [visErr, setVisErr] = useState('');

  useEffect(() => {
    if (params.get('new') === '1' && canManage) {
      setEditorMode('create');
      const next = new URLSearchParams(params);
      next.delete('new');
      setParams(next, { replace: true });
    }
  }, [params, canManage, setParams]);

  // 将 visibilityPairs 转为无序查表，便于 O(1) 渲染矩阵
  const pairSet = useMemo(() => {
    const s = new Set<string>();
    for (const [a, b] of payload?.visibilityPairs ?? []) {
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      s.add(k);
    }
    return s;
  }, [payload?.visibilityPairs]);

  const isPairVisible = (a: string, b: string) => {
    const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    return pairSet.has(k);
  };

  const toggleVisibility = async (teamA: SubTeamDetail, teamB: SubTeamDetail) => {
    if (!canManage) return;
    const key = teamA.id < teamB.id ? `${teamA.id}|${teamB.id}` : `${teamB.id}|${teamA.id}`;
    const nextVisible = !pairSet.has(key);
    setVisBusyKey(key);
    setVisErr('');
    try {
      await put(`/clients/${client.id}/sub-teams/visibility`, {
        teamAId: teamA.id,
        teamBId: teamB.id,
        visible: nextVisible,
      });
      await refresh();
      notify(
        nextVisible
          ? `已开启「${teamA.name}」与「${teamB.name}」视频资产互相可见`
          : `已恢复「${teamA.name}」与「${teamB.name}」视频资产默认隔离`,
      );
    } catch (e) {
      setVisErr(friendlyError(e));
    } finally {
      setVisBusyKey('');
    }
  };

  const totalCampaigns = subTeams.reduce((s, t) => s + t.campaignCount, 0);
  const totalVideos = subTeams.reduce((s, t) => s + t.videoCount, 0);
  const activePairs = useMemo(() => {
    const byId = new Map(subTeams.map((t) => [t.id, t.name]));
    return (payload?.visibilityPairs ?? [])
      .map(([a, b]) => [byId.get(a) ?? a, byId.get(b) ?? b] as const);
  }, [payload?.visibilityPairs, subTeams]);

  return (
    <>
      <div className="page-head">
        <div className="page-title">
          <h1>分团队与资产权限</h1>
          {payload && (
            <span className="cnt num" aria-hidden="true">
              {subTeams.length}
            </span>
          )}
        </div>
        <div className="tm-actions">
          <button type="button" className="btn-outline" onClick={() => navigate('/')}>
            <span>查看活动项目</span>
          </button>
          {canManage && (
            <button
              type="button"
              className="btn-dark"
              onClick={() => setEditorMode('create')}
            >
              <I n="plus" size="sm" />
              <span>新建团队</span>
            </button>
          )}
        </div>
      </div>

      {subQ.error ? (
        <p className="tm-note is-bad" role="alert">
          分团队数据加载失败：{friendlyError(subQ.error)}
        </p>
      ) : !payload ? (
        <p className="tm-note">正在读取「{client.name}」下的分团队与互见配置…</p>
      ) : (
        <>
          <div className="cmp-banner" style={{ marginBottom: 16 }}>
            <span>
              当前品牌空间：<b>{client.name}</b> · 同一品牌下可划分多个业务分团队（如男鞋大促组、短剧投放组），
              各分团队生成的视频资产默认隔离，仅在归入「公共资产库」或由管理员开启互见后跨组可见。
            </span>
            {!canManage && (
              <span style={{ color: '#64748b', fontSize: 12 }}>
                当前为只读视图，新建分团队或调整互见权限需联系品牌管理员
              </span>
            )}
          </div>

          <section className="cmp-kpi-strip" style={{ marginBottom: 18 }}>
            <div className="cmp-kpi-box">
              <span>分团队数量</span>
              <b>{subTeams.length}</b>
              <small>{client.name} 品牌空间</small>
            </div>
            <div className="cmp-kpi-box">
              <span>关联活动项目</span>
              <b>{totalCampaigns}</b>
              <small>按分团队归属管理</small>
            </div>
            <div className="cmp-kpi-box">
              <span>分团队沉淀成片</span>
              <b>{totalVideos}</b>
              <small>含私有与已归公共库成片</small>
            </div>
            <div className="cmp-kpi-box">
              <span>已开启互见关系</span>
              <b>{activePairs.length}</b>
              <small>{activePairs.length ? '组双向可见' : '当前全部分团队默认隔离'}</small>
            </div>
          </section>

          {subTeams.length === 0 ? (
            <div className="st-vis-card" style={{ marginTop: 0, alignItems: 'flex-start' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 16 }}>还没有划分分团队</h2>
                <p style={{ margin: '6px 0 0', fontSize: 13, color: '#64748b' }}>
                  在「{client.name}」品牌空间下新建分团队后，可将不同营销活动（如双十二男鞋大促、秋冬羽绒服上新）分配给对应小组，并精准控制各组视频生成资产的可见范围。
                </p>
              </div>
              {canManage && (
                <button
                  type="button"
                  className="btn-dark"
                  onClick={() => setEditorMode('create')}
                >
                  <I n="plus" size="sm" />
                  <span>新建第一个分团队</span>
                </button>
              )}
            </div>
          ) : (
            <section className="st-grid" aria-label="分团队列表">
              {subTeams.map((t) => {
                const isMine = payload.mySubTeamIds.includes(t.id);
                const sharedNames = t.sharedWithTeamIds
                  .map((id) => subTeams.find((x) => x.id === id)?.name)
                  .filter(Boolean);
                return (
                  <article key={t.id} className="st-card">
                    <div className="st-card-head">
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <h3>{t.name}</h3>
                          {isMine && <span className="cmp-side-tag">我在本组</span>}
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                          负责人：{t.leadName ?? '未指定'} · 成员 {t.members.length} 人
                        </div>
                      </div>
                      {canManage && (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="cmp-link-btn"
                            onClick={() => setEditorMode(t)}
                          >
                            编辑
                          </button>
                          <button
                            type="button"
                            className="cmp-link-btn"
                            style={{ color: '#b91c1c' }}
                            onClick={() => setDeleting(t)}
                          >
                            删除
                          </button>
                        </div>
                      )}
                    </div>

                    <p className="st-card-desc">
                      {t.description || '负责该业务线下的营销活动策划、多模式视频创作与成片沉淀。'}
                    </p>

                    <div className="st-card-metrics">
                      <div>
                        <span>活动项目</span>
                        <b>{t.campaignCount}</b>
                      </div>
                      <div>
                        <span>沉淀成片</span>
                        <b>{t.videoCount}</b>
                      </div>
                      <div>
                        <span>已归公共库</span>
                        <b>{t.publishedCount}</b>
                      </div>
                    </div>

                    <div className="st-members-row">
                      {t.members.length ? (
                        t.members.map((m) => (
                          <span key={m.username} className="st-member-chip">
                            <span>{m.displayName}</span>
                            <small style={{ color: '#64748b' }}>{m.roleLabel}</small>
                          </span>
                        ))
                      ) : (
                        <span style={{ color: '#94a3b8' }}>暂未分配成员</span>
                      )}
                    </div>

                    <div
                      style={{
                        marginTop: 'auto',
                        paddingTop: 10,
                        borderTop: '1px solid rgba(15, 23, 42, 0.07)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: 12,
                        color: '#475569',
                      }}
                    >
                      <span>
                        {sharedNames.length > 0
                          ? `已与「${sharedNames.join('、')}」互见视频资产`
                          : '视频资产默认仅本组可见'}
                      </span>
                      <button
                        type="button"
                        className="cmp-link-btn"
                        onClick={() => navigate(`/?team=${encodeURIComponent(t.id)}`)}
                      >
                        看本组活动
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          )}

          <section className="st-vis-card" aria-label="分团队视频资产互见权限矩阵">
            <div className="st-vis-head">
              <div>
                <h2>分团队视频资产互见权限矩阵</h2>
                <p>
                  默认分团队间隔离，成员仅可见本团队活动与生成的视频资产（以及全品牌共享的公共资产库）；
                  勾选下方任意两组分团队即可双向开放对方活动与视频成片的只读查看权限。
                </p>
              </div>
              <span style={{ fontSize: 12, color: '#64748b' }}>
                {canManage ? '点击单元格立即生效（双向同步）' : '仅管理员可调整'}
              </span>
            </div>

            {visErr && (
              <div className="gy-new">
                <Notice tone="error">{visErr}</Notice>
              </div>
            )}

            {subTeams.length < 2 ? (
              <div className="st-summary-box">
                <span>
                  当前品牌空间下仅有 {subTeams.length} 个分团队。至少创建 2 个分团队后，即可在此配置团队间的视频资产互见权限。
                </span>
              </div>
            ) : (
              <>
                <div className="st-matrix-wrap">
                  <table className="st-matrix">
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'left' }}>分团队 \ 互见对象</th>
                        {subTeams.map((col) => (
                          <th key={col.id}>{col.name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {subTeams.map((row) => (
                        <tr key={row.id}>
                          <td className="st-row-head">{row.name}</td>
                          {subTeams.map((col) => {
                            if (row.id === col.id) {
                              return (
                                <td key={col.id}>
                                  <span className="st-matrix-self">本团队默认可见</span>
                                </td>
                              );
                            }
                            const on = isPairVisible(row.id, col.id);
                            const pairKey = row.id < col.id ? `${row.id}|${col.id}` : `${col.id}|${row.id}`;
                            const busy = visBusyKey === pairKey;
                            return (
                              <td key={col.id}>
                                <button
                                  type="button"
                                  className={`st-toggle-btn${on ? ' is-on' : ''}`}
                                  aria-pressed={on}
                                  disabled={!canManage || busy}
                                  title={
                                    canManage
                                      ? on
                                        ? `点击恢复「${row.name}」与「${col.name}」默认隔离`
                                        : `点击开启「${row.name}」与「${col.name}」互相可见视频资产`
                                      : '只有品牌管理员可以调整互见权限'
                                  }
                                  onClick={() => void toggleVisibility(row, col)}
                                >
                                  {busy ? '保存中…' : on ? '已互见' : '默认隔离'}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="st-summary-box" role="status">
                  <b style={{ fontSize: 13, color: '#0f172a' }}>当前生效规则摘要</b>
                  {activePairs.length === 0 ? (
                    <span>
                      当前「{client.name}」下所有分团队保持<b>默认隔离</b>状态：各组只能查看本组活动项目和生成的视频资产，以及已「一键归入公共资产库」的成片。
                    </span>
                  ) : (
                    activePairs.map(([a, b]) => (
                      <span key={`${a}-${b}`}>
                        • <b>{a}</b> ↔ <b>{b}</b>：双方成员可互相查看对方活动项目及生成的视频成片（跨团队为只读查看，不可编辑或改归公共库）。
                      </span>
                    ))
                  )}
                </div>
              </>
            )}
          </section>
        </>
      )}

      {editorMode && (
        <SubTeamEditorDialog
          clientId={client.id}
          clientName={client.name}
          editing={editorMode === 'create' ? null : editorMode}
          members={clientMembers.length ? clientMembers : allMembers}
          onClose={() => setEditorMode(null)}
          onSaved={async (msg) => {
            await refresh();
            notify(msg);
            setEditorMode(null);
          }}
        />
      )}

      {deleting && (
        <DeleteSubTeamDialog
          clientId={client.id}
          team={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={async (msg) => {
            await refresh();
            notify(msg);
            setDeleting(null);
          }}
        />
      )}
    </>
  );
}

function SubTeamEditorDialog({
  clientId,
  clientName,
  editing,
  members,
  onClose,
  onSaved,
}: {
  clientId: string;
  clientName: string;
  editing: SubTeamDetail | null;
  members: Member[];
  onClose: () => void;
  onSaved: (msg: string) => Promise<void>;
}) {
  const [name, setName] = useState(editing?.name ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [leadUsername, setLeadUsername] = useState(editing?.leadUsername ?? '');
  const [picked, setPicked] = useState<string[]>(editing?.memberUsernames ?? []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const toggleMember = (u: string) => {
    setPicked((cur) => (cur.includes(u) ? cur.filter((x) => x !== u) : [...cur, u]));
  };

  const onLeadChange = (nextLead: string) => {
    setLeadUsername(nextLead);
    if (nextLead && !picked.includes(nextLead)) {
      setPicked((cur) => [...cur, nextLead]);
    }
  };

  const submit = async () => {
    const clean = name.trim();
    if (!clean) {
      setErr('请填写团队名称，例如「男鞋大促组」或「短剧投放组」。');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const body = {
        name: clean,
        description: description.trim(),
        leadUsername: leadUsername || null,
        memberUsernames: picked,
      };
      if (editing) {
        await put(`/clients/${clientId}/sub-teams/${editing.id}`, body);
        await onSaved(`已更新分团队「${clean}」的成员与设置`);
      } else {
        await post(`/clients/${clientId}/sub-teams`, body);
        await onSaved(`已新建分团队「${clean}」（默认与其他分团队资产隔离）`);
      }
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gy-new">
      <Dialog
        title={editing ? `编辑分团队 · ${editing.name}` : `新建分团队（${clientName}）`}
        width={560}
        onClose={onClose}
        footer={
          <>
            <Btn variant="ghost" onClick={onClose}>
              取消
            </Btn>
            <Btn variant="primary" busy={busy} onClick={() => void submit()}>
              {editing ? '保存修改' : '确认新建团队'}
            </Btn>
          </>
        }
      >
        {err && <Notice tone="error">{err}</Notice>}
        <div style={{ display: 'grid', gap: 12 }}>
          <Field label="团队名称" required htmlFor="st-name">
            <input
              id="st-name"
              className="gy-input"
              maxLength={60}
              value={name}
              placeholder="例如：男鞋大促组、短剧投放组、女装直播素材组"
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="团队职责说明" htmlFor="st-desc">
            <textarea
              id="st-desc"
              className="gy-textarea"
              rows={2}
              maxLength={300}
              value={description}
              placeholder="简要说明该分团队负责的品类、活动或视频产出方向"
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <Field label="团队负责人" htmlFor="st-lead">
            <GySelect
              id="st-lead"
              value={leadUsername}
              onChange={(e) => onLeadChange(e.target.value)}
            >
              <option value="">暂不指定负责人</option>
              {members.map((m) => (
                <option key={m.username} value={m.username}>
                  {m.displayName}（{roleOf(m.role).label}）
                </option>
              ))}
            </GySelect>
          </Field>
          <div>
            <span className="gy-label" style={{ display: 'block', marginBottom: 6 }}>
              分团队成员（已选 {picked.length} 人）
            </span>
            <div className="cmp-pick-list" style={{ maxHeight: 220 }}>
              {members.map((m) => {
                const checked = picked.includes(m.username);
                const isLead = leadUsername === m.username;
                return (
                  <label
                    key={m.username}
                    className={`cmp-pick-row${checked ? ' is-on' : ''}`}
                    style={{ justifyContent: 'space-between' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isLead}
                        onChange={() => toggleMember(m.username)}
                      />
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                          {m.displayName}
                          {isLead && (
                            <span style={{ fontSize: 11, color: '#0f766e', marginLeft: 6 }}>
                              负责人
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>
                          {m.username} · {roleOf(m.role).label}
                        </div>
                      </div>
                    </div>
                  </label>
                );
              })}
              {!members.length && (
                <span className="gy-muted">当前没有可分配的在用成员，请先在「成员与权限」中新增成员。</span>
              )}
            </div>
          </div>
          {!editing && (
            <small className="gy-muted">
              新建的分团队默认与其他分团队隔离；如需让多个分团队互相查看彼此生成的视频资产，可在创建后于下方的「互见权限矩阵」中勾选开启。
            </small>
          )}
        </div>
      </Dialog>
    </div>
  );
}

function DeleteSubTeamDialog({
  clientId,
  team,
  onClose,
  onDeleted,
}: {
  clientId: string;
  team: SubTeamDetail;
  onClose: () => void;
  onDeleted: (msg: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const remove = async () => {
    setBusy(true);
    setErr('');
    try {
      await del(`/clients/${clientId}/sub-teams/${team.id}`);
      await onDeleted(`已删除分团队「${team.name}」`);
    } catch (e) {
      setErr(friendlyError(e));
      setBusy(false);
    }
  };

  return (
    <div className="gy-new">
      <Dialog
        title={`删除分团队「${team.name}」`}
        onClose={onClose}
        footer={
          <>
            <Btn variant="ghost" onClick={onClose}>
              取消
            </Btn>
            <Btn variant="primary" danger busy={busy} onClick={() => void remove()}>
              确认删除
            </Btn>
          </>
        }
      >
        {err && <Notice tone="error">{err}</Notice>}
        <p style={{ margin: 0, lineHeight: 1.6 }}>
          {team.campaignCount > 0
            ? `该分团队名下仍有 ${team.campaignCount} 个活动项目。为保护资产归属，需先将这些活动项目改派到其他分团队后才可删除。`
            : `删除后将同步移除「${team.name}」的成员分组与互见权限配置，成员账号及品牌空间权限不受影响。`}
        </p>
      </Dialog>
    </div>
  );
}
