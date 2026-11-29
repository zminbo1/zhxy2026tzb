/** 待初审列表（FR-MP-402）：本村、按提交时间先后排序 */
import type { Material, Paged } from '../../shared/types';
import { adminUnitId, currentUser, go, requireLogin } from '../../utils/auth';
import { toReviewItem, type ReviewItem } from '../../utils/review';
import { applyFont, fontData } from '../../utils/page';
import { get, isApiError } from '../../utils/request';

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
    const unitId = adminUnitId();
    if (!unitId) return this.setData({ forbidden: true });
    this.setData({ loading: true, netError: false });
    try {
      const r = await get<Paged<Material>>(`/materials?status=submitted&unitId=${unitId}&pageSize=100`);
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
    go(`/pkg-village/review/index?id=${e.currentTarget.dataset.id}`);
  },
});
