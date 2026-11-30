/** 首页（FR-MP-201）：母品牌介绍、扫码查归属、输入编号、十村入口、最新确权成果、最近一期公示 */
import { TRACE_HOSTS } from '../../config/env';
import type { Cluster, Notice, PublicUnit, Story, VillageSummary, Work } from '../../shared/types';
import { currentUser, go, hasRole, isLoggedIn, mpConfig, requireLogin, whenReady } from '../../utils/auth';
import { chainOf, splitOf } from '../../utils/story';
import { publicThumb } from '../../utils/urls';
import { formatDate } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';
import { get } from '../../utils/request';
import { TEXT } from '../../utils/texts';
import { normalizeCode, parseScanResult } from '../../utils/trace';

interface Home {
  brandName: string;
  brandIntro: string;
  clusterName: string;
  units: (PublicUnit & { color: string })[];
  latestElements: (Work & { thumb: string; unitText: string; color: string })[];
  latestNotice: { id: string; title: string; inPublicity: boolean } | null;
}

Page({
  data: {
    ...fontData(),
    home: null as (Home & { noticeDate: string }) | null,
    loading: true,
    netError: false,
    showInput: false,
    codeInput: '',
    inputError: '',
    /** 代表作品（默认 BD-005）：扫码页之外，首页也能一眼看到“从哪来、钱去哪” */
    featured: null as null | { code: string; title: string; unitText: string; signature: string; mascot: string; thumb: string; collective: string; contributor: string; isDemo: boolean; app: string },
    /** 按角色出现的待办 */
    task: null as null | { title: string; count: number; sub: string; url: string },
    loggedIn: false,
  },
  onLoad() {
    this.load();
  },
  onShow() {
    applyFont(this);
    // 不阻塞首屏：静默登录完成后再补上按角色出现的待办卡
    whenReady().then(() => this.loadTask());
  },
  /** 村级人员一进来就看到待审数；其他登录用户看到“查进度” */
  async loadTask() {
    const me = currentUser();
    this.setData({ loggedIn: isLoggedIn() });
    if (!me) return this.setData({ task: null });
    if (hasRole('village_admin')) {
      try {
        const s = await get<VillageSummary>('/me/village/summary');
        this.setData({ task: { title: `${s.unitName} 待初审`, count: s.reviewableByMe, sub: s.reviewableByMe ? '点这里逐条审核，可听录音、看照片' : '暂时没有要审的素材', url: '/pkg-village/reviews/index' } });
      } catch {
        /* 网络不好时不显示待办卡 */
      }
    } else if (hasRole('town_reviewer')) {
      this.setData({ task: { title: '镇级终审', count: -1, sub: '在手机上终审素材；确认绑定请用电脑', url: '/pkg-town/reviews/index' } });
    } else {
      this.setData({ task: null });
    }
  },
  async loadFeatured() {
    try {
      const st = await get<Story>('/public/showcase');
      const t = st.trace;
      const sp = splitOf(st);
      const chain = chainOf(st);
      this.setData({
        featured: {
          code: t.code,
          title: t.title,
          unitText: t.units.map((u) => u.name).join('、'),
          signature: [...new Set(t.sources.map((x) => x.attribution))].join('、'),
          thumb: publicThumb(t.previews[0]),
          mascot: /笋/.test(t.title) ? '/assets/case/shoot.png' : /米/.test(t.title) ? '/assets/case/rice.png' : '',
          collective: sp ? sp.collective : '',
          contributor: sp ? sp.contributor : '',
          isDemo: !!sp?.isDemo,
          app: chain[3]?.main ?? '',
        },
      });
    } catch {
      /* 没有代表作品时不显示 */
    }
  },
  async onPullDownRefresh() {
    await this.load();
    wx.stopPullDownRefresh();
  },
  async load() {
    this.setData({ netError: false });
    this.loadFeatured();
    try {
      const cfg = await mpConfig();
      const cluster = await get<Cluster>(`/public/clusters/${cfg.defaultCluster}`);
      const [units, works, notices] = await Promise.all([
        get<{ items: PublicUnit[] }>(`/public/units?clusterId=${cluster.id}`),
        get<{ items: Work[] }>('/public/works'),
        get<{ items: Notice[] }>('/public/notices'),
      ]);
      const n = notices.items[0];
      const home: Home = {
        brandName: cluster.motherBrandName || cluster.name,
        brandIntro: cluster.intro,
        clusterName: cluster.name,
        units: units.items.filter((u) => u.type === 'village').map((u) => ({ ...u, color: u.themeColor || '#5F5B52' })),
        latestElements: works.items
          .filter((w) => w.status === 'active')
          .slice(0, 6)
          .map((w) => ({ ...w, thumb: publicThumb(w.previewFileId), unitText: w.units.map((u) => u.name).join('、'), color: units.items.find((u) => u.slug === w.units[0]?.slug)?.themeColor || '#1F5B43' })),
        latestNotice: n ? { id: n.id, title: `${n.clusterName} ${n.period} 收益结算公示`, inPublicity: n.status === 'issued' } : null,
      };
      this.setData({ home: { ...home, noticeDate: n ? formatDate(n.issuedAt) : '' }, loading: false });
    } catch {
      this.setData({ netError: !this.data.home, loading: false });
    }
  },
  scan() {
    wx.scanCode({
      onlyFromCamera: false,
      scanType: ['qrCode', 'wxCode', 'barCode'],
      success: (res) => {
        const t = parseScanResult(res as { result?: string; path?: string }, TRACE_HOSTS);
        if (t.type === 'trace') go(`/pages/trace/index?code=${t.code}`);
        else if (t.type === 'unit') go(`/pkg-public/unit/index?slug=${t.slug}`);
        else if (t.type === 'page') go(t.url);
        else wx.showModal({ title: '提示', content: TEXT.notTraceCode, showCancel: false, confirmText: '知道了' });
      },
    });
  },
  openInput() {
    this.setData({ showInput: true, inputError: '' });
  },
  closeInput() {
    this.setData({ showInput: false });
  },
  onCode(e: WechatMiniprogram.Input) {
    this.setData({ codeInput: e.detail.value, inputError: '' });
  },
  query() {
    const raw = this.data.codeInput.trim();
    const code = normalizeCode(/^\d+$/.test(raw) ? `BD-${raw.padStart(3, '0')}` : raw);
    if (!code) return this.setData({ inputError: '编号格式是 BD- 加数字，例如 BD-005' });
    this.setData({ showInput: false, codeInput: '' });
    go(`/pages/trace/index?code=${code}`);
  },
  openUnit(e: WechatMiniprogram.TouchEvent) {
    go(`/pkg-public/unit/index?slug=${e.currentTarget.dataset.slug}`);
  },
  openTrace(e: WechatMiniprogram.TouchEvent) {
    go(`/pages/trace/index?code=${e.currentTarget.dataset.code}`);
  },
  openWorks() {
    go('/pkg-public/works/index');
  },
  openNotices() {
    go('/pkg-public/notices/index');
  },
  openNotice() {
    const n = this.data.home?.latestNotice;
    if (n) go(`/pkg-public/notice/index?id=${n.id}`);
  },
  openFeatured() {
    const f = this.data.featured;
    if (f) go(`/pages/trace/index?code=${f.code}`);
  },
  openTask() {
    const t = this.data.task;
    if (t) go(t.url);
  },
  contribute() {
    if (requireLogin('/pkg-contribute/form/index')) go('/pkg-contribute/form/index');
  },
  progress() {
    if (requireLogin('/pkg-account/materials/index', { needProfile: false })) go('/pkg-account/materials/index');
  },
  openAbout() {
    go('/pkg-public/about/index');
  },
  noop() {},
  onShareAppMessage() {
    const h = this.data.home;
    return { title: h ? `${h.brandName} · 联村品牌设计确权平台` : '联村品牌设计确权平台', path: '/pages/home/index' };
  },
});
