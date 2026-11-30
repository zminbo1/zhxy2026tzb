/** 村级工作台 · 本村待办（FR-MP-401）：待初审数、草稿数、本季度集体分配、最近公示 */
import type { VillageSummary } from '../../shared/types';
import { go, hasRole, requireLogin, whenReady } from '../../utils/auth';
import { formatYuan } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';
import { get } from '../../utils/request';
import { preloadTemplates, requestSubscribe } from '../../utils/subscribe';

Page({
  data: { ...fontData(), s: null as VillageSummary | null, money: null as null | { collective: string; fund: string; net: string; inPublicity: boolean }, netError: false, forbidden: false },
  async onShow() {
    applyFont(this);
    await whenReady();
    if (!requireLogin()) return;
    if (!hasRole('village_admin')) return this.setData({ forbidden: true });
    preloadTemplates('village_reminder');
    this.load();
  },
  async onPullDownRefresh() {
    await this.load();
    wx.stopPullDownRefresh();
  },
  async load() {
    this.setData({ netError: false });
    try {
      const s = await get<VillageSummary>('/me/village/summary');
      const l = s.latestSettlement;
      this.setData({ s, money: l ? { collective: formatYuan(l.collectiveCents), fund: formatYuan(l.fundCents), net: formatYuan(l.netCents), inPublicity: l.status === 'issued' } : null });
      wx.setNavigationBarTitle({ title: `${this.data.s!.unitName} · 工作台` });
    } catch {
      this.setData({ netError: !this.data.s });
    }
  },
  open(e: WechatMiniprogram.TouchEvent) {
    go(e.currentTarget.dataset.url);
  },
  // P1：接收待审提醒
  subscribe() {
    requestSubscribe('village_reminder').then((r) => {
      if (Object.values(r).includes('accept')) wx.showToast({ title: '有新素材时会提醒你', icon: 'none' });
    });
  },
});
