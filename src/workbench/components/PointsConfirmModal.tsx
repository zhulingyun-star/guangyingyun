import { ShieldCheck, Sparkles, X, Coins, KeyRound } from 'lucide-react';
import { ClientWorkspace } from '../../types/workbench';

interface PointsConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  cost: number;
  client: ClientWorkspace;
  busy?: boolean;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function PointsConfirmModal({
  open,
  title,
  description,
  cost,
  client,
  busy,
  confirmLabel = '确认并开始执行',
  onConfirm,
  onCancel,
}: PointsConfirmModalProps) {
  if (!open) return null;

  const isByok = client.billingMode === 'BYOK_SOFTWARE';
  const insufficient = !isByok && client.pointsBalance < cost;
  const afterBalance = Math.max(0, client.pointsBalance - cost);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F0F24]/35 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gy-points-confirm-title"
    >
      <div className="gy-pop-in w-full max-w-[440px] bg-white rounded-[16px] border border-[#EBECEF] shadow-[0_20px_50px_rgba(15,15,36,0.16)] overflow-hidden">
        <div className="px-6 pt-5 pb-4 flex items-start justify-between gap-4 border-b border-[#F2F3F6]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-[#0F0F24] text-white flex items-center justify-center shrink-0">
              {isByok ? <KeyRound className="w-4 h-4" /> : <Coins className="w-4 h-4" />}
            </div>
            <div>
              <h3 id="gy-points-confirm-title" className="text-[15px] font-semibold text-[#0F0F24]">
                {title}
              </h3>
              <p className="text-[12px] text-[#838591] mt-0.5">客户空间：{client.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="关闭确认框"
            className="p-1.5 rounded-lg text-[#838591] hover:text-[#0F0F24] hover:bg-[#F5F6F9] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <p className="text-[13px] text-[#4B4E5C] leading-relaxed">{description}</p>

          <div className="rounded-[12px] bg-[#F8F9FB] border border-[#ECEEF2] p-4 space-y-2.5 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="text-[#6B6E7B]">计费通道</span>
              <span className="font-medium text-[#0F0F24]">
                {isByok ? '自有 API（软件年费版）' : '平台算力积分'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6B6E7B]">本次预计消耗</span>
              <span className="font-mono font-semibold text-[#0F0F24] tabular-nums">
                {isByok ? '0 积分（走自有密钥）' : `${cost} 积分`}
              </span>
            </div>
            {!isByok && (
              <div className="flex items-center justify-between pt-2 border-t border-[#E6E8EE]">
                <span className="text-[#6B6E7B]">执行后余额</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    insufficient ? 'text-[#E11D48]' : 'text-[#36B285]'
                  }`}
                >
                  {insufficient ? `余额不足（当前 ${client.pointsBalance} 积分）` : `${afterBalance} 积分`}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-start gap-2 text-[12px] text-[#6B6E7B]">
            <ShieldCheck className="w-4 h-4 text-[#36B285] shrink-0 mt-0.5" />
            <span>
              提交前已自动校验品牌广告法违禁词；若上游视频或模型通道执行异常，系统将自动全额退回本次积分。
            </span>
          </div>
        </div>

        <div className="px-6 py-4 bg-[#FAFAFC] border-t border-[#F0F1F5] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 text-[13px] font-medium text-[#525563] bg-white border border-[#E2E4EB] rounded-[10px] hover:bg-[#F5F6F9] transition-colors cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy || insufficient}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-white bg-[#0F0F24] rounded-[10px] hover:bg-[#232346] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {busy ? '提交中...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
