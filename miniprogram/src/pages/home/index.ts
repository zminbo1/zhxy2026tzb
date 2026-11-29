/** 首页（FR-MP-201）：母品牌介绍、扫码查归属、输入编号、十村入口、最新确权成果、最近一期公示 */
import { TRACE_HOSTS } from '../../config/env';
import type { Cluster, Notice, PublicUnit, Work } from '../../shared/types';
import { go, mpConfig } from '../../utils/auth';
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
  latestElements: (Work & { thumb: string; unitText: string })[];
  latestNotice: { id: string; title: string; inPublicity: boolean } | null;
}

Page({
  data: { ...fontData(), home: null as (Home & { noticeDate: string }) | null, loading: true, netError: false, showInput: false, codeInput: '', inputError: '' },
  onLoad() {
    this.load();
  },
  onShow() {
    applyFont(this);
  },
  async onPullDownRefresh() {
    await this.load();
    wx.stopPullDownRefresh();
  },
  async load() {
    this.setData({ netError: false });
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
        units: units.items.filter((u) => u.type === 'village').map((u) => ({ ...u, color: u.themeColor || '#5B6B73' })),
        latestElements: works.items
          .filter((w) => w.status === 'active')
          .slice(0, 6)
          .map((w) => ({ ...w, thumb: publicThumb(w.previewFileId), unitText: w.units.map((u) => u.name).join('、') })),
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
  openAbout() {
    go('/pkg-public/about/index');
  },
  noop() {},
  onShareAppMessage() {
    const h = this.data.home;
    return { title: h ? `${h.brandName} · 联村品牌设计确权平台` : '联村品牌设计确权平台', path: '/pages/home/index' };
  },
});
