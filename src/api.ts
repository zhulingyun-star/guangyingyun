let csrf: { token: string; headerName: string } | null = null;
/** 并发写请求共享同一个取令牌 Promise，避免重复拉取/互相覆盖 */
let csrfPromise: Promise<{ token: string; headerName: string }> | null = null;

const HAS_CJK = /[\u4e00-\u9fa5]/;

/** 将任何技术异常或 HTTP 状态码转为清晰的中文说明 + 用户侧可执行解决方案 */
export function friendlyError(err: unknown, status?: number): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : err && typeof err === 'object' && 'message' in err
          ? String((err as { message?: unknown }).message ?? '')
          : '';
  const code = status ?? (err instanceof ApiError ? err.status : undefined);
  const text = raw.trim();

  // 如果后端已经返回了清晰的中文提示，直接补充可操作的引导（若尚未包含解决建议）
  if (text && HAS_CJK.test(text) && !/TypeError|ReferenceError|SyntaxError|Cannot read|undefined|null/i.test(text)) {
    if (code === 402 && !text.includes('积分账本')) {
      return `${text}。解决方案：请点击右上角头像进入「积分账本」补充积分额度后重试。`;
    }
    if (code === 401 && !text.includes('登录')) {
      return `${text}。解决方案：请重新登录账号后再继续操作。`;
    }
    if (code === 403 && !text.includes('管理员')) {
      return `${text}。解决方案：如需该操作权限，请联系管理员在「团队管理」中调整角色权限。`;
    }
    return text;
  }

  // 根据 HTTP 状态码给出中文原因与用户解决方案
  if (code === 400) return '提交的参数有误或不完整。解决方案：请检查必填项是否填写正确后重新提交。';
  if (code === 401) return '登录状态已失效。解决方案：请重新登录账号后再试。';
  if (code === 402) return '当前客户空间可用积分不足。解决方案：请点击右上角头像进入「积分账本」充值积分，或联系渠道管理员补充额度后重试。';
  if (code === 403) return '当前账号没有执行该操作的权限。解决方案：请切换有权限的账号，或联系管理员在「团队管理」中开通对应权限。';
  if (code === 404) return '请求的页面数据或服务接口未找到。解决方案：请点击页面刷新按钮重新同步数据；若商品或项目已被删除，请返回列表重新选择。';
  if (code === 409) return '数据版本已更新或存在引用冲突。解决方案：请刷新页面获取最新内容后再保存或删除。';
  if (code === 413) return '上传的文件体积超过限制。解决方案：请压缩图片或视频体积，或分批上传后重试。';
  if (code === 429) return '操作过于频繁，已触发安全限流。解决方案：请稍等 1 分钟后再重试。';
  if (code && code >= 500) return '服务处理暂时遇到波动。解决方案：请稍等几秒后重试，若涉及积分消耗系统会自动退回积分。';

  // 常见前端 / 网络英文异常兜底翻译
  if (/Failed to fetch|NetworkError|Load failed|ERR_NETWORK/i.test(text)) {
    return '网络连接中断或服务暂时不可达。解决方案：请检查当前网络后刷新页面重试。';
  }
  if (/AbortError|timeout|timed out/i.test(text)) {
    return '请求处理超时。解决方案：请稍等几秒后重新发起操作。';
  }
  if (/Cannot read properties|undefined|null|pathname|is not a function/i.test(text)) {
    return '页面返回的数据结构不完整，未能完成跳转或渲染。解决方案：请刷新当前页面重试；如反复出现，请重新选择商品或刷新客户空间。';
  }
  if (/Unexpected token|JSON/i.test(text)) {
    return '服务返回的数据格式异常。解决方案：请刷新页面后重试，如持续出现请稍后再试。';
  }
  return '操作未能完成，请刷新页面后重试；若问题持续，请检查必填信息或切换客户空间后再次尝试。';
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(friendlyError(message, status));
  }
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  // AI Studio 原型专用操作没有对应的 Spring API，避免向服务器发送无效请求。
  if (path.includes('/direct-studio/') || path.endsWith('/publish-asset')) {
    throw new ApiError(501, '此操作尚未接入，请在项目详情中操作。');
  }
  const method = options.method ?? 'GET';
  if (!['GET', 'HEAD'].includes(method) && !csrf) {
    csrfPromise ??= request<{ token: string; headerName: string }>('/auth/csrf').finally(() => {
      csrfPromise = null;
    });
    csrf = await csrfPromise;
  }
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData))
    headers.set('Content-Type', 'application/json');
  if (csrf && !['GET', 'HEAD'].includes(method)) headers.set(csrf.headerName, csrf.token);
  let res: Response;
  try {
    res = await fetch('/api' + path, { ...options, headers, credentials: 'same-origin' });
  } catch (err) {
    throw new ApiError(0, friendlyError(err));
  }
  if (!res.ok) {
    let message = '';
    try {
      const body = await res.json();
      message = body?.message ?? body?.error ?? '';
    } catch {
      /* preserve fallback */
    }
    if (res.status === 401) {
      csrf = null;
      window.dispatchEvent(new Event('unauthorized'));
    }
    if (res.status === 403) csrf = null;
    throw new ApiError(res.status, friendlyError(message, res.status));
  }
  if (res.status === 204) return undefined as T;
  try {
    return (await res.json()) as T;
  } catch (err) {
    throw new ApiError(res.status, friendlyError(err, res.status));
  }
}

export function resetCsrf() {
  csrf = null;
}
export const post = <T>(path: string, body: unknown) =>
  request<T>(path, {
    method: 'POST',
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
export const put = <T>(path: string, body: unknown) =>
  request<T>(path, {
    method: 'PUT',
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
export const fileUrl = (client: string, id: string) => `/api/clients/${client}/assets/${id}/file`;
export const jobUrl = (client: string, id: string, type = 'mp4', download = false) =>
  `/api/clients/${client}/jobs/${id}/file?type=${type}&download=${download}`;

/** DELETE（自动带 CSRF） */
export async function del<T>(path: string): Promise<T> {
  return request<T>(path, { method: 'DELETE' });
}
