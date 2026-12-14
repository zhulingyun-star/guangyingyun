import { useEffect, useState } from 'react';
import { friendlyError, post, put, request } from '../../api';
import { useWorkspace } from '../../components/UI';
import { Btn, Dialog, Field, Notice } from '../../gy/ui';

type ImportTab = 'feishu' | 'csv' | 'ai_parse';

interface FeishuConfig {
  appToken: string;
  tableId: string;
  autoSync: boolean;
  lastSyncAt: string | null;
  syncedCount: number;
  mapping: {
    nameCol: string;
    spuCol: string;
    skuCol: string;
    colorSizeCol: string;
    priceCol: string;
    pointsCol: string;
  };
}

interface ImportResp {
  ok: boolean;
  source: ImportTab;
  importedSpuCount: number;
  importedSkuCount: number;
  chargedPoints: number;
  items: { productName: string; spuCode: string; skuCount: number }[];
}

const SAMPLE_CSV = `Nike Dunk Low 复古板鞋,SPU-DK-01,黑白熊猫/42码,DD1391-100-42,799,649,鞋头透气孔+经典黑白撞色，百搭出街
Nike Pegasus 41 缓震跑鞋,SPU-PEG-41,冰川蓝/41码,FD2722-400-41,999,799,双气垫 ReactX 缓震，晨跑通勤久走不累`;

const SAMPLE_TEXT = `新款 Nike Tech Fleece 轻量卫衣外套，货号 FB7921，有浅灰 S/M/L 码和炭黑 M/L 码，日常价 899 元，双12 到手价 699 元。双面针织保暖不厚重，立体剪裁通勤运动都显精神，适合 22-35 岁都市上班族。`;

export default function ProductImportDialog({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: () => Promise<unknown>;
}) {
  const { client, notify } = useWorkspace();
  const [tab, setTab] = useState<ImportTab>('feishu');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState<ImportResp | null>(null);

  const [feishu, setFeishu] = useState<FeishuConfig>({
    appToken: '',
    tableId: '',
    autoSync: true,
    lastSyncAt: null,
    syncedCount: 0,
    mapping: {
      nameCol: '商品名称',
      spuCol: 'SPU款号',
      skuCol: 'SKU编码',
      colorSizeCol: '颜色尺码',
      priceCol: '大促到手价',
      pointsCol: '短视频核心卖点',
    },
  });
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [aiText, setAiText] = useState(SAMPLE_TEXT);

  useEffect(() => {
    void request<FeishuConfig>(`/clients/${client.id}/integrations/feishu`)
      .then((cfg) => setFeishu(cfg))
      .catch(() => undefined);
  }, [client.id]);

  const saveFeishu = async () => {
    setBusy(true);
    setErr('');
    try {
      const saved = await put<FeishuConfig>(`/clients/${client.id}/integrations/feishu`, feishu);
      setFeishu(saved);
      notify('飞书多维表格同步配置已保存');
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const runImport = async () => {
    setBusy(true);
    setErr('');
    setResult(null);
    try {
      let payload: Record<string, unknown> = { source: tab };
      if (tab === 'feishu') {
        if (!feishu.appToken.trim() || !feishu.tableId.trim()) {
          throw new Error('请先填写飞书多维表格的 App Token 与数据表 Table ID。');
        }
        await put(`/clients/${client.id}/integrations/feishu`, feishu);
        payload = { source: 'feishu', appToken: feishu.appToken, tableId: feishu.tableId };
      } else if (tab === 'csv') {
        const lines = csvText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (!lines.length) throw new Error('请粘贴或上传至少一行商品表格数据。');
        const rows = lines.map((line) => {
          const [productName, spuCode, spec, sku, price, promoPrice, sellingPoint] = line
            .split(/[,，\t]+/)
            .map((c) => c.trim());
          return { productName, spuCode, spec, sku, price, promoPrice, sellingPoint };
        });
        payload = { source: 'csv', rows };
      } else {
        if (aiText.trim().length < 6) {
          throw new Error('请粘贴商品标题、详情页卖点或尺码表文本，方便 AI 拆解 SPU 与 SKU。');
        }
        payload = { source: 'ai_parse', rawText: aiText.trim() };
      }

      const resp = await post<ImportResp>(`/clients/${client.id}/product-library/import`, payload);
      setResult(resp);
      await onImported();
      notify(`导入完成：新增 ${resp.importedSpuCount} 个 SPU、${resp.importedSkuCount} 条 SKU 规格`);
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="批量导入与飞书同步"
      width={680}
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            关闭
          </Btn>
          {tab === 'feishu' && (
            <Btn variant="secondary" disabled={busy} onClick={() => void saveFeishu()}>
              仅保存同步配置
            </Btn>
          )}
          <Btn variant="primary" busy={busy} onClick={() => void runImport()}>
            {tab === 'feishu'
              ? '保存并立即同步货品'
              : tab === 'csv'
                ? '解析表格并入库'
                : 'AI 拆解 SPU/SKU 并入库（1 积分）'}
          </Btn>
        </>
      }
    >
      <div className="gy-tabs" role="tablist" aria-label="商品导入方式" style={{ marginBottom: 14 }}>
        {(
          [
            ['feishu', '飞书多维表格同步'],
            ['csv', '表格批量导入 (CSV/TSV)'],
            ['ai_parse', 'AI 文本拆 SPU/SKU'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => {
              setTab(k);
              setErr('');
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {err && <Notice tone="error">{err}</Notice>}
      {result && (
        <Notice tone="success" title="导入成功">
          已入库 {result.importedSpuCount} 个 SPU、{result.importedSkuCount} 条 SKU 规格
          {result.chargedPoints > 0 ? `（扣除 ${result.chargedPoints} 积分）` : ''}：
          {result.items.map((x) => `${x.productName}（${x.skuCount} 规格）`).join('、')}
        </Notice>
      )}

      {tab === 'feishu' && (
        <div style={{ display: 'grid', gap: 12, marginTop: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="多维表格 App Token" required htmlFor="fs-app">
              <input
                id="fs-app"
                className="gy-input mono"
                value={feishu.appToken}
                placeholder="例：bascnNikeDemo2026"
                onChange={(e) => setFeishu({ ...feishu, appToken: e.target.value })}
              />
            </Field>
            <Field label="数据表 Table ID" required htmlFor="fs-tbl">
              <input
                id="fs-tbl"
                className="gy-input mono"
                value={feishu.tableId}
                placeholder="例：tblSkuMaster01"
                onChange={(e) => setFeishu({ ...feishu, tableId: e.target.value })}
              />
            </Field>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            <Field label="商品名称列" htmlFor="fs-m1">
              <input
                id="fs-m1"
                className="gy-input"
                value={feishu.mapping.nameCol}
                onChange={(e) =>
                  setFeishu({ ...feishu, mapping: { ...feishu.mapping, nameCol: e.target.value } })
                }
              />
            </Field>
            <Field label="SPU 款号列" htmlFor="fs-m2">
              <input
                id="fs-m2"
                className="gy-input"
                value={feishu.mapping.spuCol}
                onChange={(e) =>
                  setFeishu({ ...feishu, mapping: { ...feishu.mapping, spuCol: e.target.value } })
                }
              />
            </Field>
            <Field label="颜色/尺码列" htmlFor="fs-m3">
              <input
                id="fs-m3"
                className="gy-input"
                value={feishu.mapping.colorSizeCol}
                onChange={(e) =>
                  setFeishu({
                    ...feishu,
                    mapping: { ...feishu.mapping, colorSizeCol: e.target.value },
                  })
                }
              />
            </Field>
            <Field label="SKU 货号列" htmlFor="fs-m4">
              <input
                id="fs-m4"
                className="gy-input"
                value={feishu.mapping.skuCol}
                onChange={(e) =>
                  setFeishu({ ...feishu, mapping: { ...feishu.mapping, skuCol: e.target.value } })
                }
              />
            </Field>
            <Field label="大促到手价列" htmlFor="fs-m5">
              <input
                id="fs-m5"
                className="gy-input"
                value={feishu.mapping.priceCol}
                onChange={(e) =>
                  setFeishu({ ...feishu, mapping: { ...feishu.mapping, priceCol: e.target.value } })
                }
              />
            </Field>
            <Field label="短视频核心卖点列" htmlFor="fs-m6">
              <input
                id="fs-m6"
                className="gy-input"
                value={feishu.mapping.pointsCol}
                onChange={(e) =>
                  setFeishu({ ...feishu, mapping: { ...feishu.mapping, pointsCol: e.target.value } })
                }
              />
            </Field>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={feishu.autoSync}
              onChange={(e) => setFeishu({ ...feishu, autoSync: e.target.checked })}
            />
            <span>每日定时自动增量拉取新品与大促价格变动</span>
            {feishu.lastSyncAt && (
              <span className="gy-muted" style={{ marginLeft: 'auto' }}>
                上次同步：{feishu.lastSyncAt.replace('T', ' ').slice(0, 16)}（已同步 {feishu.syncedCount} 款）
              </span>
            )}
          </label>
        </div>
      )}

      {tab === 'csv' && (
        <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
          <span className="gy-fine">
            每行一条 SKU，列顺序：商品名称, SPU款号, 颜色/尺码, SKU编码, 日常价, 大促价, 短视频核心卖点（同款 SPU 自动聚合）
          </span>
          <textarea
            className="gy-textarea mono"
            rows={6}
            aria-label="表格商品数据"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <label className="gy-btn secondary xs" style={{ cursor: 'pointer' }}>
              选择本地 .csv / .txt 文件
              <input
                type="file"
                accept=".csv,.txt,.tsv"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  void f.text().then((txt) => setCsvText(txt));
                  e.target.value = '';
                }}
              />
            </label>
            <span className="gy-muted" style={{ fontSize: 12 }}>
              支持从淘宝千牛、抖音抖店或 Excel 直接复制粘贴
            </span>
          </div>
        </div>
      )}

      {tab === 'ai_parse' && (
        <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
          <span className="gy-fine">
            粘贴商品详情页文案、新品上新群消息或采购单，系统自动拆解 SPU 主档、配色尺码 SKU、大促价格与千川投放卖点（消耗 1 积分）。
          </span>
          <textarea
            className="gy-textarea"
            rows={6}
            aria-label="商品介绍文本"
            value={aiText}
            placeholder="例：粘贴详情页参数、配色尺码、到手价与卖点描述…"
            onChange={(e) => setAiText(e.target.value)}
          />
        </div>
      )}
    </Dialog>
  );
}
