import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  Link2,
  Loader2,
  Package,
  Plus,
  Search,
  Sparkles,
  Upload,
  CheckCircle2,
  Clapperboard,
  Film,
  MessageSquare,
} from 'lucide-react';
import { VideoMode, WorkbenchBootstrap } from '../../types/workbench';
import { workbenchApi } from '../../api/workbenchClient';

interface ProductsViewProps {
  data: WorkbenchBootstrap;
  onRefresh: () => Promise<void>;
  onCreateWithSku: (mode: VideoMode, skuId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

const SAMPLE_FEISHU_ROWS = `商品标题,品牌,品类,规格色号,尺码,售价,库存,核心卖点
Nike Dunk Low 熊猫复古低帮板鞋,Nike,潮流板鞋,经典黑白,38,799,320,低帮显脚踝瘦，四季卫裤百搭
Nike Dunk Low 熊猫复古低帮板鞋,Nike,潮流板鞋,复古灰白,42,799,240,头层皮革耐折防滑，情侣出街主推款`;

export default function ProductsView({
  data,
  onRefresh,
  onCreateWithSku,
  onNotify,
}: ProductsViewProps) {
  const [search, setSearch] = useState('');
  const [expandedSpuIds, setExpandedSpuIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    data.spus.forEach((s) => {
      init[s.id] = true;
    });
    return init;
  });

  // Import panel states
  const [importModal, setImportModal] = useState<'none' | 'feishu' | 'csv' | 'manual'>('none');
  const [feishuUrl, setFeishuUrl] = useState(
    data.feishuConfig.tableUrl || 'https://guangyingyun.feishu.cn/base/bascnNikeSku2026?table=tblSpuMain',
  );
  const [appToken, setAppToken] = useState(data.feishuConfig.appToken || 'bascnNikeSku2026');
  const [tableId, setTableId] = useState(data.feishuConfig.tableId || 'tblSpuMain');
  const [autoSync, setAutoSync] = useState(data.feishuConfig.autoSync);
  const [rawPaste, setRawPaste] = useState(SAMPLE_FEISHU_ROWS);
  const [busy, setBusy] = useState(false);

  // Manual form
  const [manualTitle, setManualTitle] = useState('');
  const [manualBrand, setManualBrand] = useState(data.activeClient.name.split(' ')[0] || 'Nike');
  const [manualCategory, setManualCategory] = useState('服饰鞋履');
  const [manualSkuName, setManualSkuName] = useState('');
  const [manualColor, setManualColor] = useState('经典主推色');
  const [manualSize, setManualSize] = useState('M / 38');
  const [manualPrice, setManualPrice] = useState('599');
  const [manualSelling, setManualSelling] = useState('');

  const isViewer = data.user.role === 'VIEWER';

  const filteredSpus = data.spus.filter((spu) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      spu.title.toLowerCase().includes(q) ||
      spu.spuCode.toLowerCase().includes(q) ||
      spu.skus.some(
        (sku) => sku.name.toLowerCase().includes(q) || sku.skuCode.toLowerCase().includes(q),
      )
    );
  });

  const totalSkus = data.spus.reduce((acc, s) => acc + s.skus.length, 0);

  const handleSaveFeishuAndSync = async () => {
    setBusy(true);
    try {
      await workbenchApi.saveFeishuConfig({
        clientId: data.activeClient.id,
        tableUrl: feishuUrl,
        appToken,
        tableId,
        autoSync,
      });
      const res = await workbenchApi.aiImportProducts({
        clientId: data.activeClient.id,
        rawText: rawPaste,
        source: 'FEISHU',
      });
      await onRefresh();
      setExpandedSpuIds((prev) => ({ ...prev, [res.spu.id]: true }));
      setImportModal('none');
      onNotify(
        `飞书多维表格同步并 AI 拆解成功：新增 ${res.spu.skus.length} 个 SKU（消耗 ${res.pointsCharged} 积分）`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '飞书同步失败');
    } finally {
      setBusy(false);
    }
  };

  const handleCsvAiImport = async () => {
    setBusy(true);
    try {
      const res = await workbenchApi.aiImportProducts({
        clientId: data.activeClient.id,
        rawText: rawPaste,
        source: 'CSV',
      });
      await onRefresh();
      setExpandedSpuIds((prev) => ({ ...prev, [res.spu.id]: true }));
      setImportModal('none');
      onNotify(`表格 AI 聚合入库成功：新增 SPU 与 ${res.spu.skus.length} 个 SKU（消耗 ${res.pointsCharged} 积分）`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI 拆解失败');
    } finally {
      setBusy(false);
    }
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setRawPaste(reader.result);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleManualSave = async () => {
    setBusy(true);
    try {
      const res = await workbenchApi.createManualProduct({
        clientId: data.activeClient.id,
        title: manualTitle,
        brand: manualBrand,
        category: manualCategory,
        skuName: manualSkuName,
        color: manualColor,
        size: manualSize,
        price: Number(manualPrice) || 399,
        stock: 200,
        sellingPoint: manualSelling,
      });
      await onRefresh();
      setExpandedSpuIds((prev) => ({ ...prev, [res.spu.id]: true }));
      setImportModal('none');
      setManualTitle('');
      setManualSkuName('');
      setManualSelling('');
      onNotify('已手动建档 SPU 与 SKU，可直接用于四模式生视频');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '新建商品失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-7 space-y-6 gy-view-in">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold text-[#0F0F24] tracking-tight">商品库 · SPU / SKU 聚合中心</h1>
          <p className="text-[13px] text-[#6B6E7B] mt-1">
            支持飞书多维表格同步、表格批量导入与 AI 卖点拆解；入库后在简易、专业、复刻、短剧四模式中直接点选即可拍片。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isViewer}
            onClick={() => setImportModal('feishu')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white border border-[#E2E4EC] hover:border-[#0F0F24]/30 text-[13px] font-medium text-[#0F0F24] disabled:opacity-45 cursor-pointer transition-colors"
          >
            <Link2 className="w-4 h-4 text-[#36B285]" />
            飞书多维表格同步
          </button>
          <button
            type="button"
            disabled={isViewer}
            onClick={() => setImportModal('csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white border border-[#E2E4EC] hover:border-[#0F0F24]/30 text-[13px] font-medium text-[#0F0F24] disabled:opacity-45 cursor-pointer transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#525563]" />
            表格 / CSV AI 拆解
          </button>
          <button
            type="button"
            disabled={isViewer}
            onClick={() => setImportModal('manual')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#0F0F24] hover:bg-[#232346] text-[13px] font-medium text-white disabled:opacity-45 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            手工录入商品
          </button>
        </div>
      </div>

      {/* Summary Strip + Search */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white/90 rounded-[14px] border border-black/[0.06] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-6 text-[13px]">
          <div>
            <span className="text-[#838591]">已聚合 SPU</span>
            <span className="ml-2 font-mono font-bold text-[#0F0F24] tabular-nums">{data.spus.length}</span>
          </div>
          <div className="h-4 w-px bg-[#E7E8EE]" />
          <div>
            <span className="text-[#838591]">可投放 SKU</span>
            <span className="ml-2 font-mono font-bold text-[#0F0F24] tabular-nums">{totalSkus}</span>
          </div>
          <div className="h-4 w-px bg-[#E7E8EE]" />
          <div className="flex items-center gap-1.5 text-[#36B285]">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="text-[12.5px] font-medium">
              飞书同步源：{data.feishuConfig.appToken || '未绑定'}
            </span>
          </div>
        </div>

        <div className="relative w-full sm:w-[280px]">
          <Search className="w-4 h-4 text-[#9B9DA8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索 SPU / SKU 编码或名称"
            className="w-full pl-9 pr-3 py-1.5 text-[13px] bg-[#F8F9FB] border border-[#E5E7EE] rounded-[10px] focus:outline-none focus:border-[#0F0F24]/30"
          />
        </div>
      </div>

      {/* SPU -> Nested SKU List */}
      <div className="space-y-4">
        {filteredSpus.map((spu) => {
          const expanded = Boolean(expandedSpuIds[spu.id]);
          return (
            <div
              key={spu.id}
              className="bg-white rounded-[16px] border border-black/[0.06] shadow-[0_2px_12px_rgba(15,15,36,0.03)] overflow-hidden"
            >
              {/* SPU Row Header */}
              <div
                onClick={() =>
                  setExpandedSpuIds((prev) => ({ ...prev, [spu.id]: !prev[spu.id] }))
                }
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#FAFBFD] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <button type="button" className="text-[#838591] hover:text-[#0F0F24] cursor-pointer">
                    {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  <img
                    src={spu.coverUrl}
                    alt={spu.title}
                    className="w-12 h-12 rounded-[10px] object-cover border border-black/[0.06] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-semibold text-[#0F0F24] truncate">
                        {spu.title}
                      </span>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#F3F4F8] text-[#525563]">
                        {spu.spuCode}
                      </span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#EBF9F3] text-[#228561]">
                        {spu.source === 'FEISHU' ? '飞书多维表格' : spu.source === 'CSV' ? '表格 AI 拆解' : '手工录入'}
                      </span>
                    </div>
                    <div className="text-[12px] text-[#6B6E7B] mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span>类目：{spu.category}</span>
                      <span>价格带：{spu.priceRange}</span>
                      <span>人群：{spu.targetAudience}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[12px] font-medium text-[#525563] bg-[#F6F7FA] px-2.5 py-1 rounded-[8px]">
                    含 {spu.skus.length} 个 SKU
                  </span>
                </div>
              </div>

              {/* SPU Core Selling Points + Nested SKU Table */}
              {expanded && (
                <div className="border-t border-[#F1F2F6]">
                  <div className="px-5 py-2.5 bg-[#FAFBFD] flex flex-wrap items-center gap-2 text-[12px] text-[#4B4E5C] border-b border-[#F1F2F6]">
                    <span className="font-medium text-[#0F0F24]">SPU 聚合卖点：</span>
                    {spu.coreSellingPoints.map((pt, i) => (
                      <span key={i} className="px-2 py-0.5 rounded bg-white border border-[#E7E8EE]">
                        {pt}
                      </span>
                    ))}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="text-[11.5px] font-medium text-[#838591] border-b border-[#F1F2F6]">
                          <th className="py-2.5 pl-14 pr-4">SKU 规格 / 编码</th>
                          <th className="py-2.5 px-4">色号 / 尺码</th>
                          <th className="py-2.5 px-4">售价 / 库存</th>
                          <th className="py-2.5 px-4">投放核心卖点</th>
                          <th className="py-2.5 px-5 text-right">一键进入生视频</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F4F5F8] text-[13px]">
                        {spu.skus.map((sku) => (
                          <tr key={sku.id} className="hover:bg-[#FAFBFD] transition-colors">
                            <td className="py-3 pl-14 pr-4">
                              <div className="font-medium text-[#0F0F24]">{sku.name}</div>
                              <div className="text-[11px] font-mono text-[#838591]">{sku.skuCode}</div>
                            </td>
                            <td className="py-3 px-4 text-[#4B4E5C]">
                              {sku.color} · {sku.size}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums">
                              <span className="font-semibold text-[#0F0F24]">¥{sku.price}</span>
                              <span className="text-[11.5px] text-[#838591] ml-2">存 {sku.stock}</span>
                            </td>
                            <td className="py-3 px-4 text-[12.5px] text-[#4B4E5C] max-w-[300px]">
                              {sku.sellingPoint}
                            </td>
                            <td className="py-3 px-5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isViewer}
                                  onClick={() => onCreateWithSku('simple', sku.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-[#0F0F24] hover:bg-[#232346] text-white text-[12px] font-medium disabled:opacity-40 cursor-pointer"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  简易
                                </button>
                                <button
                                  type="button"
                                  disabled={isViewer}
                                  onClick={() => onCreateWithSku('pro', sku.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-white border border-[#E2E4EC] hover:border-[#0F0F24]/30 text-[#0F0F24] text-[12px] font-medium disabled:opacity-40 cursor-pointer"
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  专业
                                </button>
                                <button
                                  type="button"
                                  disabled={isViewer}
                                  onClick={() => onCreateWithSku('remake', sku.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-white border border-[#E2E4EC] hover:border-[#0F0F24]/30 text-[#0F0F24] text-[12px] font-medium disabled:opacity-40 cursor-pointer"
                                >
                                  <Film className="w-3 h-3" />
                                  复刻
                                </button>
                                <button
                                  type="button"
                                  disabled={isViewer}
                                  onClick={() => onCreateWithSku('drama', sku.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-white border border-[#E2E4EC] hover:border-[#0F0F24]/30 text-[#0F0F24] text-[12px] font-medium disabled:opacity-40 cursor-pointer"
                                >
                                  <Clapperboard className="w-3 h-3" />
                                  短剧
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {filteredSpus.length === 0 && (
          <div className="bg-white rounded-[16px] border border-black/[0.06] py-14 text-center space-y-2">
            <Package className="w-8 h-8 text-[#B4B6C2] mx-auto" />
            <div className="text-[14px] font-medium text-[#0F0F24]">暂无匹配商品</div>
            <p className="text-[12.5px] text-[#838591]">可通过上方飞书多维表格或 CSV 一键导入货盘</p>
          </div>
        )}
      </div>

      {/* Feishu / CSV / Manual Modal */}
      {importModal !== 'none' && (
        <div className="fixed inset-0 z-50 bg-[#0F0F24]/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="gy-pop-in w-full max-w-[580px] bg-white rounded-[16px] border border-[#E6E8EE] shadow-[0_20px_50px_rgba(15,15,36,0.16)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#F1F2F6] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#0F0F24]">
                {importModal === 'feishu' && '飞书多维表格同步与 AI 拆解（消耗 2 积分）'}
                {importModal === 'csv' && '表格 / CSV 上传与 AI 自动聚合 SPU/SKU（消耗 2 积分）'}
                {importModal === 'manual' && '手工建档 SPU / SKU'}
              </h3>
              <button
                type="button"
                onClick={() => setImportModal('none')}
                className="text-[13px] text-[#838591] hover:text-[#0F0F24] cursor-pointer"
              >
                关闭
              </button>
            </div>

            <div className="p-6 space-y-4">
              {importModal === 'feishu' && (
                <>
                  <div>
                    <label className="block text-[12px] font-medium text-[#525563] mb-1">
                      飞书多维表格链接（仅放行 *.feishu.cn / *.larksuite.com）
                    </label>
                    <input
                      type="url"
                      value={feishuUrl}
                      onChange={(e) => setFeishuUrl(e.target.value)}
                      className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px] font-mono focus:outline-none focus:border-[#0F0F24]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[12px] font-medium text-[#525563] mb-1">App Token</label>
                      <input
                        type="text"
                        value={appToken}
                        onChange={(e) => setAppToken(e.target.value)}
                        className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px] font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] font-medium text-[#525563] mb-1">Table ID</label>
                      <input
                        type="text"
                        value={tableId}
                        onChange={(e) => setTableId(e.target.value)}
                        className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px] font-mono"
                      />
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-[13px] text-[#3F4250] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSync}
                      onChange={(e) => setAutoSync(e.target.checked)}
                      className="rounded"
                    />
                    <span>开启每小时增量同步飞书新增 SKU 行</span>
                  </label>
                  <div>
                    <label className="block text-[12px] font-medium text-[#525563] mb-1">
                      本次待拉取拆解的飞书货盘行（可直接编辑测试 AI 聚合）
                    </label>
                    <textarea
                      rows={4}
                      value={rawPaste}
                      onChange={(e) => setRawPaste(e.target.value)}
                      className="w-full px-3 py-2 text-[12px] font-mono border border-[#E2E4EC] rounded-[10px] focus:outline-none focus:border-[#0F0F24]"
                    />
                  </div>
                </>
              )}

              {importModal === 'csv' && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] text-[#525563]">上传 CSV 文件或直接从 Excel / 飞书复制粘贴</span>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E2E4EC] text-[12px] font-medium text-[#0F0F24] hover:bg-[#F6F7FA] cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      选择 CSV 文件
                      <input type="file" accept=".csv,.txt" onChange={handleCsvFile} className="hidden" />
                    </label>
                  </div>
                  <textarea
                    rows={6}
                    value={rawPaste}
                    onChange={(e) => setRawPaste(e.target.value)}
                    placeholder="粘贴包含商品名称、规格、价格、卖点的表格行..."
                    className="w-full px-3.5 py-2.5 text-[12px] font-mono border border-[#E2E4EC] rounded-[10px] focus:outline-none focus:border-[#0F0F24]"
                  />
                </>
              )}

              {importModal === 'manual' && (
                <div className="grid grid-cols-2 gap-3.5">
                  <div className="col-span-2">
                    <label className="block text-[12px] font-medium text-[#525563] mb-1">SPU 商品名称</label>
                    <input
                      type="text"
                      value={manualTitle}
                      onChange={(e) => setManualTitle(e.target.value)}
                      placeholder="例如：Nike 冬季防风羽绒服"
                      className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#525563] mb-1">品牌</label>
                    <input
                      type="text"
                      value={manualBrand}
                      onChange={(e) => setManualBrand(e.target.value)}
                      className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#525563] mb-1">类目</label>
                    <input
                      type="text"
                      value={manualCategory}
                      onChange={(e) => setManualCategory(e.target.value)}
                      className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#525563] mb-1">主推 SKU 名称</label>
                    <input
                      type="text"
                      value={manualSkuName}
                      onChange={(e) => setManualSkuName(e.target.value)}
                      placeholder="例如：曜石黑 M码"
                      className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#525563] mb-1">售价（元）</label>
                    <input
                      type="number"
                      value={manualPrice}
                      onChange={(e) => setManualPrice(e.target.value)}
                      className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#525563] mb-1">色号</label>
                    <input
                      type="text"
                      value={manualColor}
                      onChange={(e) => setManualColor(e.target.value)}
                      className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#525563] mb-1">尺码</label>
                    <input
                      type="text"
                      value={manualSize}
                      onChange={(e) => setManualSize(e.target.value)}
                      className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[12px] font-medium text-[#525563] mb-1">千川投放卖点</label>
                    <input
                      type="text"
                      value={manualSelling}
                      onChange={(e) => setManualSelling(e.target.value)}
                      placeholder="用大白话写清最打动用户的卖点"
                      className="w-full px-3 py-2 text-[13px] border border-[#E2E4EC] rounded-[10px]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-[#FAFAFC] border-t border-[#F1F2F6] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setImportModal('none')}
                className="px-4 py-2 text-[13px] text-[#525563] bg-white border border-[#E2E4EC] rounded-[10px] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={
                  importModal === 'feishu'
                    ? handleSaveFeishuAndSync
                    : importModal === 'csv'
                      ? handleCsvAiImport
                      : handleManualSave
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-white bg-[#0F0F24] hover:bg-[#232346] rounded-[10px] disabled:opacity-50 cursor-pointer"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {importModal === 'manual' ? '保存到商品库' : '确认导入并 AI 拆解（2 积分）'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
