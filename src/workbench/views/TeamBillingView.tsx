import { useEffect, useState } from 'react';
import {
  Coins,
  Copy,
  KeyRound,
  Lock,
  Plus,
  Save,
  ShieldCheck,
  Users,
  CheckCircle2,
  ReceiptText,
} from 'lucide-react';
import { BillingMode, UserRole, WorkbenchBootstrap } from '../../types/workbench';
import { workbenchApi } from '../../api/workbenchClient';

interface TeamBillingViewProps {
  data: WorkbenchBootstrap;
  initialSubTab?: 'billing' | 'members';
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: '超级管理员',
  LEAD: '客户负责人',
  MAKER: '编导制片',
  BUYER: '千川投手',
  VIEWER: '品牌方只读',
};

export default function TeamBillingView({
  data,
  initialSubTab = 'billing',
  onRefresh,
  onNotify,
}: TeamBillingViewProps) {
  const [subTab, setSubTab] = useState<'billing' | 'members'>(initialSubTab);

  // Billing state strictly reset on activeClient.id change (fixes BUG-01)
  const [billingMode, setBillingMode] = useState<BillingMode>(data.activeClient.billingMode);
  const [freeConfirmLimit, setFreeConfirmLimit] = useState<number>(data.activeClient.freeConfirmLimit);
  const [monthlyBudget, setMonthlyBudget] = useState<number>(data.activeClient.monthlyBudgetPoints);
  const [byokProvider, setByokProvider] = useState(data.activeClient.byokConfig.provider);
  const [byokEndpoint, setByokEndpoint] = useState(data.activeClient.byokConfig.endpoint);
  const [byokModel, setByokModel] = useState(data.activeClient.byokConfig.modelName);
  const [byokApiKey, setByokApiKey] = useState('');
  const [savingBilling, setSavingBilling] = useState(false);

  // Admin topup
  const [topupAmount, setTopupAmount] = useState('1000');
  const [topupNote, setTopupNote] = useState('对公签约打款人工核销入账');
  const [topupBusy, setTopupBusy] = useState(false);

  // Invite creation
  const [inviteRole, setInviteRole] = useState<UserRole>('MAKER');
  const [inviteMaxUses, setInviteMaxUses] = useState('10');

  useEffect(() => {
    setBillingMode(data.activeClient.billingMode);
    setFreeConfirmLimit(data.activeClient.freeConfirmLimit);
    setMonthlyBudget(data.activeClient.monthlyBudgetPoints);
    setByokProvider(data.activeClient.byokConfig.provider);
    setByokEndpoint(data.activeClient.byokConfig.endpoint);
    setByokModel(data.activeClient.byokConfig.modelName);
    setByokApiKey('');
  }, [data.activeClient.id, data.activeClient.billingMode, data.activeClient.freeConfirmLimit, data.activeClient.monthlyBudgetPoints, data.activeClient.byokConfig.provider, data.activeClient.byokConfig.endpoint, data.activeClient.byokConfig.modelName]);

  const canManageBilling = data.user.role === 'ADMIN' || data.user.role === 'LEAD';

  const handleSaveBilling = async () => {
    setSavingBilling(true);
    try {
      await workbenchApi.saveBillingSettings({
        clientId: data.activeClient.id,
        billingMode,
        freeConfirmLimit,
        monthlyBudgetPoints: monthlyBudget,
        byokProvider,
        byokEndpoint,
        byokModelName: byokModel,
        byokApiKey: byokApiKey.trim() || undefined,
      });
      setByokApiKey('');
      await onRefresh();
      onNotify(`已保存「${data.activeClient.name}」的计费与算力通道配置`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSavingBilling(false);
    }
  };

  const handleTopup = async () => {
    setTopupBusy(true);
    try {
      const res = await workbenchApi.topupPoints({
        clientId: data.activeClient.id,
        amount: Number(topupAmount) || 0,
        note: topupNote,
      });
      await onRefresh();
      onNotify(`对公充值成功：+${res.entry.amount} 积分，当前余额 ${res.client.pointsBalance} 积分`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '充值失败');
    } finally {
      setTopupBusy(false);
    }
  };

  const handleCreateInvite = async () => {
    try {
      const res = await workbenchApi.createInvite({
        clientId: data.activeClient.id,
        role: inviteRole,
        maxUses: Number(inviteMaxUses) || 10,
      });
      await onRefresh();
      onNotify(`已签发企业邀请码：${res.invite.code}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '签发邀请码失败');
    }
  };

  const handleRoleChange = async (memberId: string, role: UserRole) => {
    try {
      await workbenchApi.updateMemberRole(memberId, role);
      await onRefresh();
      onNotify('成员角色权限已更新');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '变更角色失败');
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-7 space-y-6 gy-view-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold text-[#0F0F24] tracking-tight">团队管理 · 积分账本与算力双轨配置</h1>
          <p className="text-[13px] text-[#6B6E7B] mt-1">
            当前操作空间：<strong className="text-[#0F0F24]">{data.activeClient.name}</strong> · 所有配置按客户独立隔离，严格校验管理员与客户负责人权限。
          </p>
        </div>

        <div className="inline-flex p-1 rounded-[11px] bg-white border border-black/[0.06]">
          <button
            type="button"
            onClick={() => setSubTab('billing')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer ${
              subTab === 'billing' ? 'bg-[#0F0F24] text-white' : 'text-[#525563] hover:text-[#0F0F24]'
            }`}
          >
            <Coins className="w-4 h-4" />
            积分账本与算力通道
          </button>
          <button
            type="button"
            onClick={() => setSubTab('members')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer ${
              subTab === 'members' ? 'bg-[#0F0F24] text-white' : 'text-[#525563] hover:text-[#0F0F24]'
            }`}
          >
            <Users className="w-4 h-4" />
            成员权限与邀请码
          </button>
        </div>
      </div>

      {subTab === 'billing' && (
        <div className="space-y-6">
          {/* Top KPI Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-[16px] border border-black/[0.06] p-5">
              <div className="text-[12px] text-[#838591]">当前客户可用积分余额</div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[30px] font-bold font-mono tabular-nums text-[#0F0F24]">
                  {data.activeClient.pointsBalance.toLocaleString()}
                </span>
                <span className="text-[13px] text-[#838591]">积分</span>
              </div>
              <div className="mt-2 text-[12px] text-[#36B285]">
                月度预算：{data.activeClient.monthlyBudgetPoints.toLocaleString()} 积分
              </div>
            </div>

            <div className="bg-white rounded-[16px] border border-black/[0.06] p-5">
              <div className="text-[12px] text-[#838591]">当前商业计费轨道</div>
              <div className="mt-2 text-[20px] font-bold text-[#0F0F24]">
                {data.activeClient.billingMode === 'PLATFORM_POINTS'
                  ? '平台积分代采模式'
                  : '自有 API 软件版'}
              </div>
              <div className="mt-2 text-[12px] text-[#6B6E7B]">
                {data.activeClient.billingMode === 'PLATFORM_POINTS'
                  ? '按 AI 识图/编导/出片分档扣分，失败自动全额退分'
                  : `已绑定企业加密密钥 ${data.activeClient.byokConfig.keyMask || '未配置'}，不扣平台积分`}
              </div>
            </div>

            <div className="bg-white rounded-[16px] border border-black/[0.06] p-5">
              <div className="text-[12px] text-[#838591]">单次免确认额度阈值</div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[30px] font-bold font-mono tabular-nums text-[#0F0F24]">
                  {data.activeClient.freeConfirmLimit}
                </span>
                <span className="text-[13px] text-[#838591]">积分 / 次</span>
              </div>
              <div className="mt-2 text-[12px] text-[#6B6E7B]">
                超出该阈值的出片任务将弹出品牌确认框防止误消耗
              </div>
            </div>
          </div>

          {/* Billing Settings + Admin Topup */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white rounded-[16px] border border-black/[0.06] p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-[#0F0F24]">计费模式与企业自有算力（BYOK）</h2>
                {!canManageBilling && (
                  <span className="inline-flex items-center gap-1 text-[12px] text-[#BE123C] bg-[#FFF1F2] px-2.5 py-1 rounded-md">
                    <Lock className="w-3.5 h-3.5" />
                    仅管理员/负责人可修改（当前：{ROLE_LABELS[data.user.role]}）
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={!canManageBilling}
                  onClick={() => setBillingMode('PLATFORM_POINTS')}
                  className={`p-3.5 rounded-[12px] border text-left transition-all cursor-pointer disabled:opacity-60 ${
                    billingMode === 'PLATFORM_POINTS'
                      ? 'border-[#0F0F24] bg-[#FAFBFD]'
                      : 'border-[#E6E8EE] hover:border-[#0F0F24]/30'
                  }`}
                >
                  <div className="text-[13.5px] font-semibold text-[#0F0F24]">模式 A：平台积分代采</div>
                  <div className="text-[12px] text-[#6B6E7B] mt-1">
                    使用光影云聚合算力池，分档消耗积分，失败自动退回
                  </div>
                </button>
                <button
                  type="button"
                  disabled={!canManageBilling}
                  onClick={() => setBillingMode('BYOK_SOFTWARE')}
                  className={`p-3.5 rounded-[12px] border text-left transition-all cursor-pointer disabled:opacity-60 ${
                    billingMode === 'BYOK_SOFTWARE'
                      ? 'border-[#0F0F24] bg-[#FAFBFD]'
                      : 'border-[#E6E8EE] hover:border-[#0F0F24]/30'
                  }`}
                >
                  <div className="text-[13.5px] font-semibold text-[#0F0F24]">模式 B：自有 API 软件版</div>
                  <div className="text-[12px] text-[#6B6E7B] mt-1">
                    接入客户自有视频与文本供应商密钥，仅收软件年费，0 积分消耗
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium text-[#525563] mb-1">
                    免弹窗确认阈值（积分）
                  </label>
                  <input
                    type="number"
                    disabled={!canManageBilling}
                    value={freeConfirmLimit}
                    onChange={(e) => setFreeConfirmLimit(Number(e.target.value))}
                    className="w-full px-3 py-2 text-[13px] font-mono border border-[#E2E4EC] rounded-[10px] disabled:bg-[#F6F7FA]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#525563] mb-1">
                    月度预算预警上限（积分）
                  </label>
                  <input
                    type="number"
                    disabled={!canManageBilling}
                    value={monthlyBudget}
                    onChange={(e) => setMonthlyBudget(Number(e.target.value))}
                    className="w-full px-3 py-2 text-[13px] font-mono border border-[#E2E4EC] rounded-[10px] disabled:bg-[#F6F7FA]"
                  />
                </div>
              </div>

              {/* BYOK Enterprise Vendor Form */}
              <div className="rounded-[12px] bg-[#F8F9FB] border border-[#ECEEF4] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0F0F24]">
                    <KeyRound className="w-4 h-4 text-[#525563]" />
                    企业自有视频算力通道配置（服务端加密落盘）
                  </div>
                  {data.activeClient.byokConfig.configured && (
                    <span className="inline-flex items-center gap-1 text-[11.5px] font-mono text-[#228561]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      已绑定 {data.activeClient.byokConfig.keyMask}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11.5px] text-[#6B6E7B] mb-1">算力供应商</label>
                    <select
                      disabled={!canManageBilling}
                      value={byokProvider}
                      onChange={(e) => setByokProvider(e.target.value as typeof byokProvider)}
                      className="w-full px-3 py-2 text-[12.5px] border border-[#E2E4EC] rounded-[9px] bg-white disabled:bg-[#F3F4F8]"
                    >
                      <option value="SEEDANCE_VOLC">火山方舟 · Seedance 1.5 Pro</option>
                      <option value="SILICONFLOW">硅基流动 · 多模型网关</option>
                      <option value="CUSTOM_OPENAI_COMPAT">企业自建兼容推理网关</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11.5px] text-[#6B6E7B] mb-1">模型标识</label>
                    <input
                      type="text"
                      disabled={!canManageBilling}
                      value={byokModel}
                      onChange={(e) => setByokModel(e.target.value)}
                      className="w-full px-3 py-2 text-[12.5px] font-mono border border-[#E2E4EC] rounded-[9px] bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11.5px] text-[#6B6E7B] mb-1">Endpoint 地址</label>
                    <input
                      type="url"
                      disabled={!canManageBilling}
                      value={byokEndpoint}
                      onChange={(e) => setByokEndpoint(e.target.value)}
                      className="w-full px-3 py-2 text-[12.5px] font-mono border border-[#E2E4EC] rounded-[9px] bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11.5px] text-[#6B6E7B] mb-1">
                      更新企业供应商密钥（留空则保持原加密密钥不变，前端永不回显明文）
                    </label>
                    <input
                      type="password"
                      disabled={!canManageBilling}
                      value={byokApiKey}
                      onChange={(e) => setByokApiKey(e.target.value)}
                      placeholder="输入新密钥后点击下方保存生效"
                      className="w-full px-3 py-2 text-[12.5px] font-mono border border-[#E2E4EC] rounded-[9px] bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!canManageBilling || savingBilling}
                  onClick={handleSaveBilling}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[13px] font-medium disabled:opacity-45 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {savingBilling ? '保存中...' : '保存计费与通道配置'}
                </button>
              </div>
            </div>

            {/* Right: Pricing Table + Offline Top-Up */}
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-white rounded-[16px] border border-black/[0.06] p-5 space-y-3.5">
                <h3 className="text-[15px] font-semibold text-[#0F0F24]">对公签约积分人工入账</h3>
                <div className="grid grid-cols-3 gap-2">
                  {[1000, 5000, 10000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={!canManageBilling}
                      onClick={() => setTopupAmount(String(preset))}
                      className={`py-1.5 rounded-[8px] border text-[12.5px] font-mono cursor-pointer disabled:opacity-50 ${
                        topupAmount === String(preset)
                          ? 'border-[#0F0F24] bg-[#0F0F24] text-white'
                          : 'border-[#E2E4EC] text-[#3F4250]'
                      }`}
                    >
                      +{preset.toLocaleString()}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    disabled={!canManageBilling}
                    value={topupAmount}
                    onChange={(e) => setTopupAmount(e.target.value)}
                    placeholder="充值积分"
                    className="px-3 py-2 text-[13px] font-mono border border-[#E2E4EC] rounded-[9px]"
                  />
                  <input
                    type="text"
                    disabled={!canManageBilling}
                    value={topupNote}
                    onChange={(e) => setTopupNote(e.target.value)}
                    placeholder="入账备注"
                    className="px-3 py-2 text-[12.5px] border border-[#E2E4EC] rounded-[9px]"
                  />
                </div>
                <button
                  type="button"
                  disabled={!canManageBilling || topupBusy}
                  onClick={handleTopup}
                  className="w-full py-2 rounded-[10px] bg-[#36B285] hover:bg-[#2B9971] text-white text-[13px] font-medium disabled:opacity-45 cursor-pointer"
                >
                  {topupBusy ? '入账中...' : '确认对公入账并写入流水'}
                </button>
              </div>

              {/* Price Tiers */}
              <div className="bg-white rounded-[16px] border border-black/[0.06] p-5 space-y-3">
                <h3 className="text-[14.5px] font-semibold text-[#0F0F24]">全链路模型积分价目表</h3>
                <div className="divide-y divide-[#F3F4F8] text-[12.5px] max-h-[260px] overflow-y-auto">
                  {data.pricing.map((p) => (
                    <div key={p.key} className="py-2 flex items-center justify-between gap-2">
                      <span className="text-[#4B4E5C]">{p.label}</span>
                      <span className="font-mono font-semibold text-[#0F0F24] shrink-0">
                        {p.cost} 积分
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Ledger Table */}
          <div className="bg-white rounded-[16px] border border-black/[0.06] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F1F2F6] flex items-center gap-2">
              <ReceiptText className="w-4 h-4 text-[#525563]" />
              <h3 className="text-[15px] font-semibold text-[#0F0F24]">积分与算力流水明细（含扣费与失败退分）</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="text-[12px] font-medium text-[#838591] bg-[#FAFBFD] border-b border-[#F1F2F6]">
                    <th className="py-2.5 px-5">时间</th>
                    <th className="py-2.5 px-4">操作人</th>
                    <th className="py-2.5 px-4">业务动作</th>
                    <th className="py-2.5 px-4">明细说明</th>
                    <th className="py-2.5 px-4 text-right">积分变动</th>
                    <th className="py-2.5 px-5 text-right">操作后余额</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F8] text-[12.5px]">
                  {data.ledger.map((item) => (
                    <tr key={item.id} className="hover:bg-[#FAFBFD]">
                      <td className="py-3 px-5 font-mono text-[#838591] whitespace-nowrap">
                        {item.createdAt.replace('T', ' ').slice(0, 16)}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#0F0F24]">{item.userName}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded mr-2 ${
                            item.type === 'REFUND' || item.type === 'TOPUP'
                              ? 'bg-[#EBF9F3] text-[#228561]'
                              : item.type === 'BYOK_CALL'
                                ? 'bg-[#EEF2FF] text-[#4338CA]'
                                : 'bg-[#F4F5F8] text-[#3F4250]'
                          }`}
                        >
                          {item.type === 'DEDUCT'
                            ? '扣费'
                            : item.type === 'REFUND'
                              ? '失败退回'
                              : item.type === 'TOPUP'
                                ? '充值'
                                : '自有API'}
                        </span>
                        <span className="text-[#2A2D3A]">{item.actionLabel}</span>
                      </td>
                      <td className="py-3 px-4 text-[#6B6E7B] max-w-[280px] truncate">{item.note}</td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-semibold tabular-nums ${
                          item.amount > 0
                            ? 'text-[#228561]'
                            : item.amount < 0
                              ? 'text-[#0F0F24]'
                              : 'text-[#6B6E7B]'
                        }`}
                      >
                        {item.amount > 0 ? `+${item.amount}` : item.amount}
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-[#525563] tabular-nums">
                        {item.balanceAfter.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'members' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Members Table */}
          <div className="lg:col-span-7 bg-white rounded-[16px] border border-black/[0.06] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F1F2F6] flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[#0F0F24]">团队成员与 5 级角色权限</h3>
              <span className="text-[12px] text-[#838591]">共 {data.members.length} 人</span>
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[12px] font-medium text-[#838591] bg-[#FAFBFD] border-b border-[#F1F2F6]">
                  <th className="py-2.5 px-5">成员</th>
                  <th className="py-2.5 px-4">手机号</th>
                  <th className="py-2.5 px-4">角色权限</th>
                  <th className="py-2.5 px-5 text-right">可访问客户</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F8] text-[13px]">
                {data.members.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FAFBFD]">
                    <td className="py-3 px-5 font-medium text-[#0F0F24]">{m.name}</td>
                    <td className="py-3 px-4 font-mono text-[#6B6E7B]">{m.phone}</td>
                    <td className="py-3 px-4">
                      {data.user.role === 'ADMIN' ? (
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.id, e.target.value as UserRole)}
                          className="px-2.5 py-1 text-[12px] border border-[#E2E4EC] rounded-[8px] bg-white"
                        >
                          {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]} ({r})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[12px] px-2 py-0.5 rounded bg-[#F4F5F8] text-[#3F4250]">
                          {ROLE_LABELS[m.role]}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right text-[12px] text-[#6B6E7B]">
                      {m.role === 'ADMIN' ? '全部客户空间' : `${m.clientIds.length} 个客户`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Invite Codes */}
          <div className="lg:col-span-5 bg-white rounded-[16px] border border-black/[0.06] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#36B285]" />
              <h3 className="text-[15px] font-semibold text-[#0F0F24]">B2B 企业邀请码签发</h3>
            </div>
            <p className="text-[12.5px] text-[#6B6E7B]">
              公网已关闭开放注册，新成员必须凭团队管理员签发的有效邀请码激活进入对应客户空间。
            </p>
            {canManageBilling ? (
              <div className="flex items-center gap-2">
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as UserRole)}
                  className="flex-1 px-3 py-2 text-[12.5px] border border-[#E2E4EC] rounded-[9px] bg-white"
                >
                  <option value="MAKER">编导制片 (MAKER)</option>
                  <option value="BUYER">千川投手 (BUYER)</option>
                  <option value="LEAD">客户负责人 (LEAD)</option>
                  <option value="VIEWER">品牌只读 (VIEWER)</option>
                </select>
                <input
                  type="number"
                  value={inviteMaxUses}
                  onChange={(e) => setInviteMaxUses(e.target.value)}
                  className="w-20 px-2.5 py-2 text-[12.5px] font-mono border border-[#E2E4EC] rounded-[9px]"
                  title="最大使用次数"
                />
                <button
                  type="button"
                  onClick={handleCreateInvite}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-[9px] bg-[#0F0F24] text-white text-[12.5px] font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  生成
                </button>
              </div>
            ) : (
              <div className="text-[12px] text-[#838591] bg-[#F8F9FB] rounded-[10px] p-3">
                当前角色无权查看或签发企业邀请码，请联系管理员操作。
              </div>
            )}

            <div className="space-y-2 pt-1">
              {data.invites.map((inv) => (
                <div
                  key={inv.code}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-[10px] bg-[#F8F9FB] border border-[#ECEEF4]"
                >
                  <div>
                    <div className="font-mono text-[13px] font-semibold text-[#0F0F24]">{inv.code}</div>
                    <div className="text-[11.5px] text-[#838591]">
                      {ROLE_LABELS[inv.role]} · 已用 {inv.usedCount}/{inv.maxUses}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(inv.code);
                      onNotify(`已复制邀请码 ${inv.code}`);
                    }}
                    className="p-1.5 text-[#6B6E7B] hover:text-[#0F0F24] cursor-pointer"
                    title="复制邀请码"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
