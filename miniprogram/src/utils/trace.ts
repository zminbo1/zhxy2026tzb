/**
 * 溯源编号解析（FR-MP-202、FR-MP-204）—— 纯函数，便于单元测试。
 */

export const TRACE_CODE_RE = /^BD-\d{3,}$/;

function safeDecode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** 统一转大写并校验格式；不合法返回 null */
export function normalizeCode(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const code = safeDecode(String(raw)).trim().toUpperCase();
  return TRACE_CODE_RE.test(code) ? code : null;
}

/** 从网址中取 /trace/{code} */
export function codeFromUrl(url: string): string | null {
  const m = /\/trace\/([^/?#]+)/i.exec(url);
  return m ? normalizeCode(m[1]) : null;
}

export interface TraceQuery {
  q?: string;
  scene?: string;
  code?: string;
  [k: string]: string | undefined;
}

/**
 * 溯源页 onLoad 取编号顺序：
 * 1. q（扫普通链接二维码）：decode 后得到原始网址，取 /trace/{code}
 * 2. scene（小程序码）：decode 后得到编号
 * 3. code（小程序内跳转或分享卡片）
 * 返回 { code, raw }：code 为空表示不合法，raw 为用于提示的原始输入
 */
export function parseTraceQuery(query: TraceQuery): { code: string | null; raw: string } {
  if (query.q) {
    const url = safeDecode(query.q);
    return { code: codeFromUrl(url), raw: url };
  }
  if (query.scene) {
    const scene = safeDecode(query.scene);
    return { code: normalizeCode(scene), raw: scene };
  }
  if (query.code) return { code: normalizeCode(query.code), raw: query.code };
  return { code: null, raw: '' };
}

export type ScanTarget = { type: 'trace'; code: string } | { type: 'unit'; slug: string } | { type: 'page'; url: string } | { type: 'invalid' };

/**
 * 小程序内扫码结果（FR-MP-204）：
 * - 本平台溯源网址 → 溯源页
 * - 本小程序的小程序码（带 path）→ 按其路径和参数跳转
 * - 其他 → “这不是本平台的溯源码”
 */
export function parseScanResult(res: { result?: string; path?: string; scanType?: string }, hosts: string[]): ScanTarget {
  if (res.path) {
    const path = res.path.startsWith('/') ? res.path : `/${res.path}`;
    const [p, qs = ''] = path.split('?');
    const params: Record<string, string> = {};
    qs.split('&').filter(Boolean).forEach((kv) => {
      const [k, v = ''] = kv.split('=');
      params[k] = v;
    });
    if (p === '/pages/trace/index') {
      const { code } = parseTraceQuery(params);
      return code ? { type: 'trace', code } : { type: 'invalid' };
    }
    if (p === '/pkg-public/unit/index') {
      const scene = params.scene ? safeDecode(params.scene) : '';
      const slug = params.slug || (scene.startsWith('u:') ? scene.slice(2) : '');
      return slug ? { type: 'unit', slug } : { type: 'invalid' };
    }
    return /^\/(pages|pkg-[a-z]+)\//.test(p) ? { type: 'page', url: path } : { type: 'invalid' };
  }
  const text = (res.result ?? '').trim();
  const m = /^https?:\/\/([^/]+)(\/[^?#]*)?/i.exec(text);
  if (!m) return { type: 'invalid' };
  const host = m[1].toLowerCase();
  if (!hosts.map((h) => h.toLowerCase()).includes(host)) return { type: 'invalid' };
  const code = codeFromUrl(text);
  if (code) return { type: 'trace', code };
  const unit = /\/units\/([a-z0-9-]+)/i.exec(m[2] ?? '');
  if (unit) return { type: 'unit', slug: unit[1].toLowerCase() };
  return { type: 'invalid' };
}

/** 村落页入口：slug 参数，或小程序码 scene = u:{slug}，或扫码 q = https://{域名}/units/{slug} */
export function parseUnitQuery(query: Record<string, string | undefined>): string | null {
  if (query.slug) return query.slug;
  if (query.scene) {
    const s = safeDecode(query.scene);
    if (s.startsWith('u:')) return s.slice(2);
  }
  if (query.q) {
    const m = /\/units\/([a-z0-9-]+)/i.exec(safeDecode(query.q));
    if (m) return m[1].toLowerCase();
  }
  return null;
}
