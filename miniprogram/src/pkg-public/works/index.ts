/** 设计成果列表（网站 FR-104）：可按村落筛选；每次显示 20 个，触底再加载 */
import type { Work } from '../../shared/types';
import { ELEMENT_KINDS } from '../../shared/labels';
import { go } from '../../utils/auth';
import { applyFont, fontData } from '../../utils/page';
import { get } from '../../utils/request';
import { publicThumb } from '../../utils/urls';

type W = Work & { thumb: string; unitText: string; kindText: string };

Page({
  data: { ...fontData(), unitId: '', items: [] as W[], total: 0, loading: false, netError: false },
  all: [] as W[],
  onLoad(q: Record<string, string | undefined>) {
    this.setData({ unitId: q.unitId ?? '' });
    this.load();
  },
  onShow() {
    applyFont(this);
  },
  async onPullDownRefresh() {
    await this.load();
    wx.stopPullDownRefresh();
  },
  onReachBottom() {
    const start = this.data.items.length;
    if (start >= this.all.length) return;
    // 分页追加，单次 setData 只传新增部分（NFR-MP-06）
    const patch: Record<string, unknown> = {};
    this.all.slice(start, start + 20).forEach((it, i) => (patch[`items[${start + i}]`] = it));
    this.setData(patch);
  },
  async load() {
    this.setData({ loading: true, netError: false });
    try {
      const r = await get<{ items: Work[] }>(`/public/works${this.data.unitId ? `?unitId=${this.data.unitId}` : ''}`);
      this.all = r.items.map((w) => ({ ...w, thumb: publicThumb(w.previewFileId), unitText: w.units.map((u) => u.name).join('、'), kindText: ELEMENT_KINDS[w.kind] ?? w.kind }));
      this.setData({ items: this.all.slice(0, 20), total: this.all.length });
    } catch {
      this.setData({ netError: true });
    } finally {
      this.setData({ loading: false });
    }
  },
  open(e: WechatMiniprogram.TouchEvent) {
    go(`/pages/trace/index?code=${e.currentTarget.dataset.code}`);
  },
});
