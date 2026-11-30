/**
 * 溯源页（FR-MP-202 / 203 / 206）—— 放在主包，扫码直达要快。
 * 入口参数按 q（扫普通链接二维码）→ scene（小程序码）→ code（内部跳转、分享）的顺序解析。
 * 首屏先出编号、名称、所属村落；图片懒加载。
 */
import type { Story, Trace } from '../../shared/types';
import { chainOf, splitOf, ruleText, type ChainStep, type SplitView } from '../../utils/story';
import { AUTH_METHODS, ELEMENT_KINDS, LICENSE_LEVELS, MATERIAL_TYPES } from '../../shared/labels';
import { publicThumb } from '../../utils/urls';
import { go } from '../../utils/auth';
import { formatDate } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';
import { get, isApiError } from '../../utils/request';
import { normalizeCode, parseTraceQuery } from '../../utils/trace';

Page({
  data: {
    ...fontData(),
    code: '',
    r: null as null | (Trace & {
      dateText: string;
      disabledText: string;
      unitText: string;
      signature: string;
      kindText: string;
      authText: string;
      thumb: string;
      preview: string;
      sourceView: { title: string; meta: string; attribution: string }[];
    }),
    state: 'loading' as 'loading' | 'ok' | 'notfound' | 'neterror',
    input: '',
    inputError: '',
    showImage: false,
    chain: [] as ChainStep[],
    split: null as SplitView | null,
    rule: '',
    sel: 'contributor',
    f: null as null | SplitView['formulas'][string],
    mascot: '',
  },
  onLoad(query: Record<string, string | undefined>) {
    const { code } = parseTraceQuery(query);
    if (!code) {
      this.setData({ state: 'notfound' });
      return;
    }
    this.setData({ code });
    this.load(code);
  },
  onShow() {
    applyFont(this);
  },
  async load(code: string) {
    this.setData({ state: 'loading', code });
    try {
      const r = await get<Trace>(`/public/trace/${encodeURIComponent(code)}`);
      // 署名：来源素材按网站署名规则（BR-102）生成的文字，去重后连起来
      const signature = [...new Set(r.sources.map((s) => s.attribution))].join('、') || r.units.map((u) => u.name).join('、');
      this.setData({
        r: {
          ...r,
          dateText: formatDate(r.confirmedAt),
          disabledText: formatDate(r.disabledAt),
          unitText: r.units.map((u) => (r.units.length > 1 ? `${u.name}（${(u.sharePercent / 100).toFixed(0)}%）` : u.name)).join('、'),
          signature,
          kindText: ELEMENT_KINDS[r.kind] ?? r.kind,
          authText: r.authMethod ? AUTH_METHODS[r.authMethod] ?? r.authMethod : '',
          thumb: publicThumb(r.previews[0]),
          preview: publicThumb(r.previews[0], 'preview'),
          sourceView: r.sources.map((s) => ({ title: s.title, meta: `${MATERIAL_TYPES[s.type] ?? s.type} · ${s.unitName} · ${LICENSE_LEVELS[s.licenseLevel] ?? s.licenseLevel}`, attribution: s.attribution })),
        },
        state: 'ok',
      });
      wx.setNavigationBarTitle({ title: r.code });
      // 文字先出，图片稍后再加载
      setTimeout(() => this.setData({ showImage: true }), 50);
      this.setData({ mascot: !r.previews.length && /笋/.test(r.title) ? '/assets/case/shoot.png' : !r.previews.length && /米/.test(r.title) ? '/assets/case/rice.png' : '' });
      this.loadStory(r.code);
    } catch (e) {
      this.setData({ state: isApiError(e) && e.status === 404 ? 'notfound' : 'neterror' });
    }
  },
  /** 来龙去脉与收益分配：首屏之后再取，失败不影响溯源信息 */
  async loadStory(code: string) {
    try {
      const st = await get<Story>(`/public/story/${encodeURIComponent(code)}`);
      const split = splitOf(st);
      this.setData({ chain: chainOf(st), split, rule: ruleText(st), f: split ? split.formulas[this.data.sel] : null });
    } catch {
      /* 网络不好时只显示基本溯源信息 */
    }
  },
  pick(e: WechatMiniprogram.TouchEvent) {
    const key = e.currentTarget.dataset.key as string;
    const sp = this.data.split;
    if (sp?.formulas[key]) this.setData({ sel: key, f: sp.formulas[key] });
  },
  toMoney() {
    wx.pageScrollTo({ selector: '#money', duration: 300 });
  },
  retry() {
    if (this.data.code) this.load(this.data.code);
  },
  onInput(e: WechatMiniprogram.Input) {
    this.setData({ input: e.detail.value, inputError: '' });
  },
  search() {
    const raw = this.data.input.trim();
    const code = normalizeCode(/^\d+$/.test(raw) ? `BD-${raw.padStart(3, '0')}` : raw);
    if (!code) return this.setData({ inputError: '编号格式是 BD- 加数字，例如 BD-005' });
    this.setData({ r: null, showImage: false });
    this.load(code);
  },
  preview() {
    const r = this.data.r;
    if (r?.preview) wx.previewImage({ urls: [r.preview], current: r.preview });
  },
  copyLink() {
    const r = this.data.r;
    if (!r?.externalUrl) return;
    wx.setClipboardData({ data: r.externalUrl, success: () => wx.showModal({ title: '链接已复制', content: '请粘贴到手机浏览器中打开。', showCancel: false }) });
  },
  openUnit() {
    const u = this.data.r?.units[0];
    if (u) go(`/pkg-public/unit/index?slug=${u.slug}`);
  },
  goHome() {
    go('/pages/home/index');
  },
  onShareAppMessage() {
    const r = this.data.r;
    if (!r) return { title: '联村品牌溯源查询', path: '/pages/trace/index' };
    return { title: `${r.title}｜来自${r.units.map((u) => u.name).join('、')}`, path: `/pages/trace/index?code=${r.code}`, imageUrl: r.thumb || undefined };
  },
  // P1：分享到朋友圈
  onShareTimeline() {
    const r = this.data.r;
    return r ? { title: `${r.title}｜来自${r.units.map((u) => u.name).join('、')}`, query: `code=${r.code}`, imageUrl: r.thumb || undefined } : { title: '联村品牌溯源查询' };
  },
});
