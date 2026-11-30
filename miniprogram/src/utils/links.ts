/**
 * 网站通知里的链接 → 小程序页面（消息列表点击、订阅消息跳转用；与后端 mpPathFromLink 一致）
 */
export function mpPathFromLink(link: string | null | undefined, type?: string): string {
  if (!link) return '/pages/me/index';
  let m: RegExpExecArray | null;
  if ((m = /^\/me\/materials\/([^/?#]+)/.exec(link))) return `/pkg-account/material/index?id=${m[1]}`;
  if (/^\/me\/earnings/.test(link)) return '/pkg-account/earnings/index';
  if (/^\/me\/messages/.test(link)) return '/pkg-account/messages/index';
  if ((m = /^\/trace\/([^/?#]+)/.exec(link))) return `/pages/trace/index?code=${m[1]}`;
  if ((m = /^\/console\/materials\/([^/?#]+)/.exec(link))) {
    return type === 'material.village_approved' ? `/pkg-town/review/index?id=${m[1]}` : `/pkg-village/review/index?id=${m[1]}`;
  }
  return '/pages/me/index';
}
