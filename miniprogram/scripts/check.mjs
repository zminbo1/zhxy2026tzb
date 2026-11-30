// 小程序静态检查（在没有微信开发者工具的环境里尽量提前发现问题）
// - 每个页面 / 组件的 .ts .wxml .wxss .json 齐全，json 合法，组件声明 component: true
// - usingComponents 引用的组件存在；WXML 标签配对；WXML 里绑定的事件函数在 .ts 中有定义
// - 代码里写到的页面路径都已在 app.json 注册
// - 分包页面只引用主包的公共代码（utils / components / shared / config），不跨分包引用
// - 主包、每个分包 ≤ 2 MB（NFR-MP-04）；tabBar 图标 ≤ 40 KB
// - 代码里不含 AppSecret、密钥（NFR-MP-11）
// - 每个页面最外层有 <page-meta root-font-size>（大字模式）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mp = path.join(root, 'src');
const errors = [];
const warns = [];
const err = (m) => errors.push(m);

const readJson = (p) => {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    err(`JSON 无效：${path.relative(root, p)}：${e.message}`);
    return {};
  }
};

const app = readJson(path.join(mp, 'app.json'));
const subRoots = (app.subPackages ?? []).map((s) => s.root);
const pages = [...app.pages];
for (const s of app.subPackages ?? []) for (const p of s.pages) pages.push(`${s.root}/${p}`);
const pageSet = new Set(pages);

// ---------- WXML 检查
const VOID_OK = new Set(['input', 'image', 'icon', 'progress', 'switch', 'slider', 'radio', 'checkbox', 'textarea', 'video', 'audio', 'page-meta', 'privacy-popup', 'net-error', 'status-tag', 'import', 'include', 'wxs', 'audio-item', 'upload-grid', 'option-cards', 'step-header', 'material-review']);
function checkWxml(file) {
  const src = fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const stack = [];
  const re = /<\/?([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>/g;
  let m;
  while ((m = re.exec(src))) {
    const [full, tag, , selfClose] = m;
    const line = src.slice(0, m.index).split('\n').length;
    if (full.startsWith('</')) {
      const top = stack.pop();
      if (!top || top.tag !== tag) err(`${path.relative(root, file)}:${line} 标签不配对：</${tag}>，期望 </${top?.tag ?? '（无）'}>`);
    } else if (!selfClose) {
      stack.push({ tag, line });
    }
  }
  for (const s of stack) if (!VOID_OK.has(s.tag)) err(`${path.relative(root, file)}:${s.line} <${s.tag}> 没有闭合`);
  // 属性引号配对
  const quotes = (src.match(/"/g) || []).length;
  if (quotes % 2) err(`${path.relative(root, file)} 双引号数量为奇数，可能有属性没闭合`);
  // {{ }} 配对
  if ((src.match(/\{\{/g) || []).length !== (src.match(/\}\}/g) || []).length) err(`${path.relative(root, file)} {{ 与 }} 数量不一致`);
  // WXML 数据绑定里不能调用函数（如 indexOf、toFixed）
  const callRe = /\{\{[^}]*?[A-Za-z_$][\w$]*\s*\([^}]*\}\}/g;
  let cm;
  while ((cm = callRe.exec(src))) err(`${path.relative(root, file)}:${src.slice(0, cm.index).split('\n').length} WXML 表达式里不能调用函数：${cm[0].slice(0, 60)}`);
  const handlers = new Set();
  const hre = /\s(?:bind|catch|capture-bind|capture-catch|mut-bind)(?::)?([a-z]+)="([^"{}]+)"/g;
  while ((m = hre.exec(src))) handlers.add(m[2]);
  return { src, handlers };
}

function methodDefined(ts, name) {
  const re = new RegExp(`(^|[\\s,{])(async\\s+)?${name}\\s*(\\(|:\\s*(async\\s*)?(function|\\())`, 'm');
  return re.test(ts);
}

function checkUnit(base, kind) {
  const rel = path.relative(mp, base);
  for (const ext of ['.ts', '.wxml', '.wxss', '.json']) {
    if (!fs.existsSync(base + ext)) err(`${kind} ${rel} 缺少 ${ext}`);
  }
  if (!fs.existsSync(base + '.json')) return;
  const json = readJson(base + '.json');
  if (kind === '组件' && json.component !== true) err(`组件 ${rel} 的 json 缺少 "component": true`);
  const comps = { ...(app.usingComponents ?? {}), ...(json.usingComponents ?? {}) };
  for (const [name, p] of Object.entries(json.usingComponents ?? {})) {
    const target = p.startsWith('/') ? path.join(mp, p) : path.resolve(path.dirname(base), p);
    if (!fs.existsSync(target + '.json')) err(`${rel} 引用的组件 ${name} → ${p} 不存在`);
    else checkedComponents.add(target);
  }
  if (!fs.existsSync(base + '.wxml') || !fs.existsSync(base + '.ts')) return;
  const { src, handlers } = checkWxml(base + '.wxml');
  const ts = fs.readFileSync(base + '.ts', 'utf8');
  for (const h of handlers) if (!methodDefined(ts, h)) err(`${rel}.wxml 绑定了 ${h}，但 ${rel}.ts 里没有这个函数`);
  // 用到的自定义组件必须已声明
  const tagRe = /<([a-z]+-[a-z-]+)[\s>/]/g;
  let m;
  while ((m = tagRe.exec(src))) {
    const tag = m[1];
    if (['page-meta', 'scroll-view', 'swiper-item', 'movable-view', 'movable-area', 'cover-view', 'cover-image', 'rich-text', 'web-view', 'open-data', 'page-container', 'root-portal', 'grid-view', 'list-view', 'sticky-header', 'sticky-section'].includes(tag)) continue;
    if (!comps[tag]) err(`${rel}.wxml 用了 <${tag}>，但没有在 usingComponents 中声明`);
  }
  if (kind === '页面' && !/^\s*<page-meta root-font-size="\{\{rootFontSize\}\}">/.test(src)) err(`页面 ${rel}.wxml 第一行应为 <page-meta root-font-size="{{rootFontSize}}">（大字模式）`);
  if (kind === '页面' && !/applyFont\(this\)/.test(ts)) err(`页面 ${rel}.ts 的 onShow 里应调用 applyFont(this)（大字模式）`);
}

const checkedComponents = new Set();
for (const p of pages) checkUnit(path.join(mp, p), '页面');
for (const [name, p] of Object.entries(app.usingComponents ?? {})) {
  if (!fs.existsSync(path.join(mp, p) + '.json')) err(`app.json 全局组件 ${name} → ${p} 不存在`);
  else checkedComponents.add(path.join(mp, p));
}
const compDir = path.join(mp, 'components');
for (const d of fs.readdirSync(compDir)) checkUnit(path.join(compDir, d, 'index'), '组件');

// ---------- tabBar
for (const t of app.tabBar?.list ?? []) {
  if (!pageSet.has(t.pagePath)) err(`tabBar 页面未注册：${t.pagePath}`);
  if (!app.pages.includes(t.pagePath)) err(`tabBar 页面必须在主包：${t.pagePath}`);
  for (const k of ['iconPath', 'selectedIconPath']) {
    const f = path.join(mp, t[k]);
    if (!fs.existsSync(f)) err(`tabBar 图标不存在：${t[k]}`);
    else if (fs.statSync(f).size > 40 * 1024) err(`tabBar 图标超过 40 KB：${t[k]}`);
  }
}
if (!app.pages.includes('pages/trace/index')) err('溯源页必须在主包（扫码直达要快）');

// ---------- 遍历源码
function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const files = walk(mp);

for (const f of files) {
  const rel = path.relative(mp, f);
  if (!/\.(ts|wxml|json)$/.test(f)) continue;
  const src = fs.readFileSync(f, 'utf8');
  // 页面路径都已注册
  const pathRe = /\/?((?:pages|pkg-[a-z]+)\/[a-z-]+\/index)\b/g;
  let m;
  while ((m = pathRe.exec(src))) {
    if (rel === 'app.json') continue;
    if (!pageSet.has(m[1])) err(`${rel} 引用了未注册的页面 ${m[1]}`);
  }
  // 密钥
  if (/AppSecret\s*[:=]|WX_SECRET|secretKey|SECRET_KEY/i.test(src) && !rel.endsWith('.md')) err(`${rel} 疑似包含密钥字段`);
  if (/\b[0-9a-f]{32}\b/.test(src)) err(`${rel} 含 32 位十六进制串，疑似 AppSecret`);
  // 跨分包引用
  if (f.endsWith('.ts')) {
    const own = subRoots.find((r) => rel.startsWith(r + path.sep));
    const impRe = /from\s+'([^']+)'/g;
    while ((m = impRe.exec(src))) {
      if (!m[1].startsWith('.')) {
        if (!m[1].startsWith('/')) err(`${rel} 引用了 npm 包 ${m[1]}（本项目未构建 npm）`);
        continue;
      }
      const target = path.relative(mp, path.resolve(path.dirname(f), m[1]));
      if (target.startsWith('..')) err(`${rel} 引用了 miniprogram 目录以外的文件 ${m[1]}`);
      const tRoot = subRoots.find((r) => target.startsWith(r + path.sep));
      if (tRoot && tRoot !== own) err(`${rel} 跨分包引用了 ${m[1]}`);
      const exists = ['.ts', '/index.ts', ''].some((ext) => fs.existsSync(path.resolve(path.dirname(f), m[1]) + ext));
      if (!exists) err(`${rel} 引用的文件不存在：${m[1]}`);
    }
  }
}

// ---------- 包大小（源码近似编译后大小；TS 编译后略小）
const sizes = { 主包: 0 };
for (const r of subRoots) sizes[r] = 0;
for (const f of files) {
  if (f.endsWith('.md')) continue;
  const rel = path.relative(mp, f);
  const r = subRoots.find((x) => rel.startsWith(x + path.sep));
  sizes[r ?? '主包'] += fs.statSync(f).size;
}
for (const [k, v] of Object.entries(sizes)) {
  if (v > 2 * 1024 * 1024) err(`${k} 超过 2 MB：${(v / 1024).toFixed(1)} KB`);
}

// ---------- 与网站的枚举一致（详细比对见 tests/labels.test.ts）
if (!fs.existsSync(path.join(root, '../src/lib/labels.ts'))) warns.push('找不到网站 src/lib/labels.ts，跳过枚举比对');

// ---------- 输出
console.log('包大小（源码）：');
for (const [k, v] of Object.entries(sizes)) console.log(`  ${k.padEnd(16)} ${(v / 1024).toFixed(1)} KB`);
console.log(`页面 ${pages.length} 个，组件 ${checkedComponents.size} 个`);
for (const w of warns) console.log('⚠', w);
if (errors.length) {
  console.error(`\n✗ 发现 ${errors.length} 个问题：`);
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}
console.log('✓ 静态检查通过');
