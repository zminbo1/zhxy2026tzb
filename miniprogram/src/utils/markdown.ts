/**
 * 网站的“关于、隐私政策、授权协议”是 Markdown。小程序里转成简单段落显示（标题加粗、列表加点）。
 */
export interface Para {
  text: string;
  kind: 'h' | 'p' | 'li';
}

export function markdownToParas(md: string): Para[] {
  const out: Para[] = [];
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^[-*_]{3,}$/.test(line)) continue;
    const clean = (s: string) =>
      s
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/(\*\*|__)(.*?)\1/g, '$2')
        .replace(/(\*|_)(.*?)\1/g, '$2')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/^>\s?/, '')
        .trim();
    let m: RegExpExecArray | null;
    if ((m = /^#{1,6}\s+(.*)$/.exec(line))) out.push({ kind: 'h', text: clean(m[1]) });
    else if ((m = /^(?:[-*+]|\d+[.、)])\s+(.*)$/.exec(line))) out.push({ kind: 'li', text: clean(m[1]) });
    else if (/^\|/.test(line)) {
      if (/^\|[\s:|-]+\|$/.test(line)) continue;
      out.push({ kind: 'p', text: clean(line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()).join('　')) });
    } else out.push({ kind: 'p', text: clean(line) });
  }
  return out;
}
