import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { createWorkbenchRouter } from './server/workbenchApi';
import { createLiveApiRouter } from './server/liveApiAdapter';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const REPO_ROOT = path.resolve(__dirname, 'ai-saas-source');
const REAL_REPO_ROOT = fs.existsSync(REPO_ROOT) ? fs.realpathSync(REPO_ROOT) : REPO_ROOT;
const MAX_FILE_BYTES = 512 * 1024;

const IGNORED_NAMES = new Set(['.git', '.sync-meta.json', 'node_modules', 'target', 'dist', '.DS_Store']);
const BINARY_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.zip', '.jar',
  '.mp4', '.webm', '.mov', '.mp3', '.wav', '.woff', '.woff2', '.ttf', '.eot',
]);

interface TreeNode {
  name: string;
  path: string;
  type: 'dir' | 'file';
  size?: number;
  children?: TreeNode[];
}

function detectLanguage(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const base = path.basename(filePath).toLowerCase();
  if (base.includes('dockerfile')) return 'dockerfile';
  if (base === 'nginx.conf') return 'nginx';
  switch (ext) {
    case '.java': return 'java';
    case '.ts':
    case '.tsx': return 'typescript';
    case '.js':
    case '.cjs':
    case '.mjs': return 'javascript';
    case '.sql': return 'sql';
    case '.yml':
    case '.yaml': return 'yaml';
    case '.json': return 'json';
    case '.xml': return 'xml';
    case '.css': return 'css';
    case '.html': return 'html';
    case '.md': return 'markdown';
    case '.sh': return 'bash';
    default: return 'text';
  }
}

function buildTree(dir: string, relBase = ''): TreeNode[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const dirs: TreeNode[] = [];
  const files: TreeNode[] = [];

  for (const entry of entries) {
    if (IGNORED_NAMES.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      const children = buildTree(fullPath, relPath);
      dirs.push({ name: entry.name, path: relPath, type: 'dir', children });
    } else if (entry.isFile()) {
      const stat = fs.statSync(fullPath);
      files.push({ name: entry.name, path: relPath, type: 'file', size: stat.size });
    }
  }

  dirs.sort((a, b) => a.name.localeCompare(b.name));
  files.sort((a, b) => a.name.localeCompare(b.name));
  return [...dirs, ...files];
}

function computeStats(rootDir: string) {
  let totalFiles = 0;
  let totalLines = 0;
  let backendJavaFiles = 0;
  let backendJavaLines = 0;
  let backendTestFiles = 0;
  let migrationFiles = 0;
  let frontendSrcFiles = 0;
  let frontendSrcLines = 0;
  let frontendTestFiles = 0;

  function walk(current: string) {
    if (!fs.existsSync(current)) return;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (IGNORED_NAMES.has(entry.name)) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      totalFiles += 1;
      const ext = path.extname(entry.name).toLowerCase();
      if (BINARY_EXTS.has(ext)) continue;
      const rel = path.relative(rootDir, full).replace(/\\/g, '/');
      let lines = 0;
      try {
        const content = fs.readFileSync(full, 'utf8');
        lines = content.length === 0 ? 0 : content.split('\n').length;
      } catch {
        continue;
      }
      totalLines += lines;
      if (rel.startsWith('backend/src/main/java/') && ext === '.java') {
        backendJavaFiles += 1;
        backendJavaLines += lines;
      } else if (rel.startsWith('backend/src/test/java/') && ext === '.java') {
        backendTestFiles += 1;
      } else if (rel.startsWith('backend/src/main/resources/db/migration/') && ext === '.sql') {
        migrationFiles += 1;
      } else if (rel.startsWith('fronted/src/') && ['.ts', '.tsx', '.css'].includes(ext)) {
        frontendSrcFiles += 1;
        frontendSrcLines += lines;
      } else if (rel.startsWith('fronted/tests/') && ext === '.ts') {
        frontendTestFiles += 1;
      }
    }
  }

  walk(rootDir);
  return {
    totalFiles,
    totalLines,
    backendJavaFiles,
    backendJavaLines,
    backendTestFiles,
    migrationFiles,
    frontendSrcFiles,
    frontendSrcLines,
    frontendTestFiles,
  };
}

function resolveSafeRepoFile(rawPath: string): { ok: true; fullPath: string; relPath: string } | { ok: false; status: number; error: string } {
  const cleaned = rawPath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!cleaned || cleaned.includes('\0')) {
    return { ok: false, status: 400, error: '无效的文件路径' };
  }
  const resolved = path.resolve(REPO_ROOT, cleaned);
  if (!resolved.startsWith(REPO_ROOT + path.sep)) {
    return { ok: false, status: 403, error: '访问路径超出本地仓库边界' };
  }
  if (!fs.existsSync(resolved)) {
    return { ok: false, status: 404, error: '本地同步目录中未找到该文件' };
  }
  const realResolved = fs.realpathSync(resolved);
  if (!realResolved.startsWith(REAL_REPO_ROOT + path.sep)) {
    return { ok: false, status: 403, error: '不允许跨目录符号链接访问' };
  }
  const stat = fs.statSync(realResolved);
  if (!stat.isFile()) {
    return { ok: false, status: 400, error: '目标路径不是文件' };
  }
  if (stat.size > MAX_FILE_BYTES) {
    return { ok: false, status: 413, error: '文件体积超过 512KB，请在编辑器中直接查看' };
  }
  const ext = path.extname(realResolved).toLowerCase();
  if (BINARY_EXTS.has(ext)) {
    return { ok: false, status: 415, error: '二进制资源文件不支持文本预览' };
  }
  const relPath = path.relative(REAL_REPO_ROOT, realResolved).replace(/\\/g, '/');
  return { ok: true, fullPath: realResolved, relPath };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  app.use('/api/workbench', createWorkbenchRouter());

  const cachedStats = computeStats(REPO_ROOT);

  app.get('/api/repo/meta', (_req, res) => {
    let syncMeta = {
      commit: 'dc7f57f90926ab1488efcdc0011ad8c1123ac581',
      shortSha: 'dc7f57f',
      date: '2026-12-13T09:06:00Z',
      subject: '专业模式接上后端：首页和左栏的「专业」改为新建框架模式项目',
    };
    const metaFile = path.join(REPO_ROOT, '.sync-meta.json');
    if (fs.existsSync(metaFile)) {
      try {
        syncMeta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
      } catch {
        // fall back to default syncMeta
      }
    }
    res.json({
      repoUrl: 'https://github.com/zhulingyun-star/AI-saas',
      localDir: 'ai-saas-source',
      excludedLegacy: ['xinliu/', 'production-workbench/', '电商生产台.html', 'shangzhen-studio.html', 'shangzhen-*.png'],
      ...syncMeta,
      stats: cachedStats,
    });
  });

  app.get('/api/repo/tree', (_req, res) => {
    const tree = buildTree(REPO_ROOT);
    res.json({ root: 'ai-saas-source', tree });
  });

  app.get('/api/repo/file', (req, res) => {
    const rawPath = typeof req.query.path === 'string' ? req.query.path : '';
    const check = resolveSafeRepoFile(rawPath);
    if (!check.ok) {
      res.status(check.status).json({ error: check.error });
      return;
    }
    try {
      const content = fs.readFileSync(check.fullPath, 'utf8');
      const lineCount = content.length === 0 ? 0 : content.split('\n').length;
      res.json({
        path: check.relPath,
        language: detectLanguage(check.relPath),
        lineCount,
        content,
      });
    } catch {
      res.status(500).json({ error: '读取本地源码失败' });
    }
  });

  app.use('/api', createLiveApiRouter());

  const livePublicDir = path.resolve(__dirname, 'ai-saas-source/fronted/public');
  if (fs.existsSync(livePublicDir)) {
    app.use(express.static(livePublicDir));
  }

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Guangyingyun live app running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
