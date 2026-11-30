/** 消息（FR-MP-604）：与网站站内消息同一份数据；点击跳转到对应页面；未读数显示在“我的”标签上 */
import type { NotificationItem } from '../../shared/types';
import { mpPathFromLink } from '../../utils/links';
import { go, refreshMe, requireLogin } from '../../utils/auth';
import { formatTime } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';
import { get, post } from '../../utils/request';

Page({
  data: { ...fontData(), items: [] as (NotificationItem & { timeText: string; read: boolean })[], page: 0, done: false, loading: false, netError: false, unread: 0 },
  onShow() {
    applyFont(this);
    if (!requireLogin(undefined, { needProfile: false })) return;
    this.reload();
  },
  async onPullDownRefresh() {
    await this.reload();
    wx.stopPullDownRefresh();
  },
  onReachBottom() {
    this.loadMore();
  },
  async reload() {
    this.setData({ items: [], page: 0, done: false });
    await this.loadMore();
  },
  async loadMore() {
    if (this.data.loading || this.data.done) return;
    this.setData({ loading: true, netError: false });
    try {
      const r = await get<{ items: NotificationItem[]; total: number; unread: number; page: number }>(`/notifications?page=${this.data.page + 1}&pageSize=20`);
      const items = this.data.items.concat(r.items.map((n) => ({ ...n, read: !!n.readAt, timeText: formatTime(n.createdAt) })));
      this.setData({ items, page: r.page, done: items.length >= r.total, unread: r.unread });
    } catch {
      this.setData({ netError: true });
    } finally {
      this.setData({ loading: false });
    }
  },
  async open(e: WechatMiniprogram.TouchEvent) {
    const i = Number(e.currentTarget.dataset.index);
    const n = this.data.items[i];
    if (!n.read) {
      this.setData({ [`items[${i}].read`]: true, unread: Math.max(0, this.data.unread - 1) });
      post(`/notifications/${n.id}/read`).then(() => refreshMe()).catch(() => {});
    }
    go(mpPathFromLink(n.link, n.type));
  },
  async readAll() {
    await post('/notifications/all/read').catch(() => {});
    this.setData({ items: this.data.items.map((x) => ({ ...x, read: true })), unread: 0 });
    refreshMe();
  },
});
