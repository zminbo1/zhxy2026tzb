/** 待终审列表（P1，FR-MP-701）：后端按镇级审核员的片区范围返回 */
import type { Material, Paged } from '../../shared/types';
import { currentUser, go, hasRole, requireLogin } from '../../utils/auth';
import { applyFont, fontData } from '../../utils/page';
import { get, isApiError } from '../../utils/request';
import { toReviewItem, type ReviewItem } from '../../utils/review';

Page({
  data: { ...fontData(), items: [] as ReviewItem[], loading: false, netError: false, forbidden: false, total: 0, loaded: false },
  onShow() {
    applyFont(this);
    if (!requireLogin()) return;
    this.load();
  },
  async onPullDownRefresh() {
    await this.load();
    wx.stopPullDownRefresh();
  },
  async load() {
    if (!hasRole('town_reviewer')) return this.setData({ forbidden: true });
    this.setData({ loading: true, netError: false });
    try {
      const r = await get<Paged<Material>>('/materials?status=village_approved&pageSize=100');
      const items = r.items
        .slice()
        .sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''))
        .map((m) => toReviewItem(m, currentUser()?.id ?? ''));
      this.setData({ items, total: r.total, loaded: true });
    } catch (e) {
      if (isApiError(e) && e.status === 403) this.setData({ forbidden: true });
      else this.setData({ netError: true });
    } finally {
      this.setData({ loading: false });
    }
  },
  open(e: WechatMiniprogram.TouchEvent) {
    go(`/pkg-town/review/index?id=${e.currentTarget.dataset.id}`);
  },
});
