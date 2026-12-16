import { FormEvent, useState } from 'react';
import { Lock, ShieldCheck, UserPlus, KeyRound, ArrowRight } from 'lucide-react';
import { workbenchApi, setAuthToken } from '../../api/workbenchClient';
import { UserProfile } from '../../types/workbench';

interface AuthGateModalProps {
  onSuccess: (user: UserProfile) => void;
  onSwitchToAudit?: () => void;
}

const DEMO_ACCOUNTS = [
  { label: '管理员 · 瑟提', role: 'ADMIN', phone: '13800138001' },
  { label: '客户负责人 · 林川', role: 'LEAD', phone: '13800138002' },
  { label: '编导制片 · 陈一诺', role: 'MAKER', phone: '13800138003' },
  { label: '千川投手 · 周凯', role: 'BUYER', phone: '13800138004' },
  { label: '品牌只读 · 复核', role: 'VIEWER', phone: '13800138005' },
];

export default function AuthGateModal({ onSuccess, onSwitchToAudit }: AuthGateModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [phone, setPhone] = useState('13800138001');
  const [password, setPassword] = useState('Demo@2026');
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('GY-DP-2026');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await workbenchApi.login(phone, password);
        setAuthToken(res.token);
        onSuccess(res.user);
      } else {
        const res = await workbenchApi.register({ name, phone, password, inviteCode });
        setAuthToken(res.token);
        onSuccess(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '认证失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (presetPhone: string) => {
    setPhone(presetPhone);
    setPassword('Demo@2026');
    setError(null);
    setLoading(true);
    try {
      const res = await workbenchApi.login(presetPhone, 'Demo@2026');
      setAuthToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen gy-aurora flex flex-col">
      <header className="h-14 px-6 flex items-center justify-between border-b border-black/[0.05] bg-white/60 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-[8px] bg-[#0F0F24] text-white flex items-center justify-center font-bold text-[12px]">
            光
          </div>
          <span className="text-[15px] font-bold tracking-tight text-[#0F0F24]">光影云</span>
          <span className="text-[12px] text-[#838591]">电商内容生产工作台</span>
        </div>
        {onSwitchToAudit && (
          <button
            type="button"
            onClick={onSwitchToAudit}
            className="text-[12px] font-medium text-[#525563] hover:text-[#0F0F24] px-3 py-1.5 rounded-lg border border-[#E4E6EC] bg-white/80 transition-colors cursor-pointer"
          >
            切回商业化审查看板
          </button>
        )}
      </header>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="gy-pop-in w-full max-w-[440px] bg-white rounded-[18px] border border-[#EBECEF] shadow-[0_12px_40px_rgba(15,15,36,0.06)] p-7 space-y-6">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <h1 className="text-[20px] font-semibold text-[#0F0F24] tracking-tight">
                {mode === 'login' ? '登录企业工作台' : '企业邀请码激活'}
              </h1>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#36B285]">
                <ShieldCheck className="w-3.5 h-3.5" />
                B2B 邀请制准入
              </span>
            </div>
            <p className="text-[13px] text-[#838591]">
              {mode === 'login'
                ? '多客户空间严格隔离，全链路按模型阶梯扣分或走自有 API。'
                : '输入团队管理员签发的企业邀请码即可加入指定客户空间。'}
            </p>
          </div>

          <div className="grid grid-cols-2 p-1 rounded-[10px] bg-[#F5F6F9] text-[13px] font-medium">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-1.5 rounded-[8px] transition-all cursor-pointer ${
                mode === 'login' ? 'bg-white text-[#0F0F24] shadow-xs' : 'text-[#6B6E7B] hover:text-[#0F0F24]'
              }`}
            >
              账号密码登录
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-1.5 rounded-[8px] transition-all cursor-pointer ${
                mode === 'register' ? 'bg-white text-[#0F0F24] shadow-xs' : 'text-[#6B6E7B] hover:text-[#0F0F24]'
              }`}
            >
              邀请码注册
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-[12px] font-medium text-[#525563] mb-1.5">企业邀请码</label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#9B9DA8] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      placeholder="例如 GY-DP-2026"
                      className="w-full pl-9 pr-3 py-2.5 text-[13px] border border-[#E2E4EB] rounded-[10px] focus:outline-none focus:border-[#0F0F24] font-mono uppercase"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#525563] mb-1.5">成员姓名</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="输入团队内展示姓名"
                    className="w-full px-3.5 py-2.5 text-[13px] border border-[#E2E4EB] rounded-[10px] focus:outline-none focus:border-[#0F0F24]"
                    required
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-[12px] font-medium text-[#525563] mb-1.5">手机号</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="11位企业绑定手机号"
                className="w-full px-3.5 py-2.5 text-[13px] border border-[#E2E4EB] rounded-[10px] focus:outline-none focus:border-[#0F0F24] font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#525563] mb-1.5">密码</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#9B9DA8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="至少 8 位密码"
                  className="w-full pl-9 pr-3 py-2.5 text-[13px] border border-[#E2E4EB] rounded-[10px] focus:outline-none focus:border-[#0F0F24]"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="text-[12px] text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-[10px] px-3.5 py-2.5">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-[10px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {mode === 'login' ? (
                <>
                  <span>进入光影云工作台</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>验证邀请码并开通账号</span>
                </>
              )}
            </button>
          </form>

          {mode === 'login' && (
            <div className="pt-4 border-t border-[#F0F1F5] space-y-2.5">
              <div className="text-[11px] font-medium text-[#838591]">
                快速切换 DP 团队角色体验权限隔离（默认密码 Demo@2026）
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.phone}
                    type="button"
                    disabled={loading}
                    onClick={() => quickLogin(acc.phone)}
                    className="text-left px-3 py-2 rounded-[9px] border border-[#EBECEF] hover:border-[#0F0F24]/30 hover:bg-[#F9FAFC] transition-colors cursor-pointer"
                  >
                    <div className="text-[12px] font-medium text-[#0F0F24]">{acc.label}</div>
                    <div className="text-[10px] font-mono text-[#838591] mt-0.5">{acc.role}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
