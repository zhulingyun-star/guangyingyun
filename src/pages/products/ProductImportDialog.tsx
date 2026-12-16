import { useState } from 'react';
import Papa from 'papaparse';
import { friendlyError, post } from '../../api';
import { useWorkspace } from '../../components/UI';
import { Btn, Dialog } from '../../gy/ui';

interface ImportResp {
  importedSpuCount: number;
  importedSkuCount: number;
}

function parseRows(input: string) {
  const {data, errors} = Papa.parse<string[]>(input, {
    delimitersToGuess: [',', '\t', '，'],
    skipEmptyLines: 'greedy',
    transform: value => value.trim(),
  });
  if (errors.length) throw new Error('无法读取表格，请检查分隔符与引号。');
  if (data[0]?.[0] === '商品名称' && data[0][1]?.toUpperCase().includes('SPU')) data.shift();
  if (!data.length || data.length > 300) throw new Error('每次请导入 1 至 300 行。');
  return data.map(([productName, spuCode, spec, sku, price, promoPrice, sellingPoint, ...extra], i) => {
    if (!productName || !spuCode || !sku || extra.length)
      throw new Error(`第 ${i+1} 条商品缺少名称、SPU、SKU 或超过七列。含逗号的内容请用双引号包围。`);
    return {productName, spuCode, spec, sku, price, promoPrice, sellingPoint};
  });
}

export default function ProductImportDialog({onClose, onImported}: {
  onClose: () => void;
  onImported: () => Promise<unknown>;
}) {
  const {client, notify} = useWorkspace();
  const [csvText, setCsvText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function runImport() {
    setBusy(true);
    setErr('');
    try {
      const rows = parseRows(csvText);
      const result = await post<ImportResp>(`/clients/${client.id}/product-library/import`, {source:'csv', rows});
      notify(`已导入 ${result.importedSpuCount} 个 SPU、${result.importedSkuCount} 条 SKU。`);
      onClose();
      await onImported().catch(() => notify('商品已保存，请刷新商品库。'));
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="批量导入商品" width={680} onClose={onClose} footer={<>
      <Btn variant="ghost" onClick={onClose}>关闭</Btn>
      <Btn variant="primary" busy={busy} disabled={!csvText.trim()} onClick={runImport}>导入商品</Btn>
    </>}>
      <div style={{display:'grid', gap:12}}>
        <p>从 Excel 或飞书复制表格，或选择 CSV、TSV 文件。请按以下顺序排列七列，空列保留分隔符。</p>
        <span className="gy-fine">商品名称、SPU 款号、规格、SKU 编码、日常价、大促价、卖点</span>
        <textarea className="gy-textarea mono" rows={7} aria-label="表格商品数据" value={csvText}
          placeholder="运动鞋,SH01,白色42码,SH01-W42,399,299,透气网面"
          onChange={e => setCsvText(e.target.value)} />
        <input type="file" accept=".csv,.txt,.tsv" onChange={async e => {
          const f = e.target.files?.[0];
          if (f) setCsvText(await f.text());
        }} />
        <small>同一 SPU 自动合并，最多 50 个规格和 3 条不同卖点。重复款号会取消整批导入。商品图需另行补充。</small>
        {err && <p role="alert">{err}</p>}
      </div>
    </Dialog>
  );
}
