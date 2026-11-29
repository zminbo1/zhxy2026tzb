/** 公示栏（网站 FR-105）：只有汇总，不显示个人姓名和金额 */
import type { Notice } from '../../shared/types';
import { SETTLEMENT_STATUS } from '../../shared/labels';
import { go } from '../../utils/auth';
import { formatDate } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';
import { get } from '../../utils/request';

Page({
  data: { ...fontData(), items: [] as { id: string; title: string; statusText: string; inPublicity: boolean; dateText: string; endText: string }[], loading: false, netError: false, loaded: false },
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
    this.setData({ loading: true, netError: false });
    try {
      const r = await get<{ items: Notice[] }>('/public/notices');
      this.setData({
        items: r.items.map((n) => ({
          id: n.id,
          title: `${n.clusterName} ${n.period} 收益结算${n.version > 1 ? `（第 ${n.version} 版）` : ''}`,
          statusText: SETTLEMENT_STATUS[n.status] ?? n.status,
          inPublicity: n.status === 'issued',
          dateText: formatDate(n.issuedAt),
          endText: formatDate(n.publicityEndsAt),
        })),
        loaded: true,
      });
    } catch {
      this.setData({ netError: true });
    } finally {
      this.setData({ loading: false });
    }
  },
  open(e: WechatMiniprogram.TouchEvent) {
    go(`/pkg-public/notice/index?id=${e.currentTarget.dataset.id}`);
  },
});
