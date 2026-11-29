/** 我的素材（FR-MP-601）：状态用大白话；被退回的可直接修改后重新提交 */
import type { Material, Paged } from '../../shared/types';
import { MATERIAL_TYPES, displayStatus } from '../../shared/labels';
import { go, requireLogin } from '../../utils/auth';
import { formatDate } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';
import { get } from '../../utils/request';

const FILTERS = [
  { key: '', label: '全部' },
  { key: 'returned', label: '被退回' },
  { key: 'draft', label: '草稿' },
  { key: 'submitted', label: '等村里审核' },
  { key: 'village_approved', label: '等镇里审核' },
  { key: 'in_library', label: '已收录' },
];

interface Item {
  id: string;
  title: string;
  typeText: string;
  status: string;
  unitName: string;
  proxy: boolean;
  dateText: string;
}

Page({
  data: { ...fontData(), filters: FILTERS, status: '', items: [] as Item[], loading: false, netError: false, loaded: false },
  all: [] as Item[],
  onLoad(q: Record<string, string | undefined>) {
    if (q.status) this.setData({ status: q.status });
  },
  onShow() {
    applyFont(this);
    if (!requireLogin(undefined, { needProfile: false })) return;
    this.load();
  },
  async onPullDownRefresh() {
    await this.load();
    wx.stopPullDownRefresh();
  },
  setFilter(e: WechatMiniprogram.TouchEvent) {
    this.setData({ status: e.currentTarget.dataset.key });
    this.render();
  },
  async load() {
    this.setData({ loading: true, netError: false });
    try {
      const r = await get<Paged<Material>>('/me/materials?page=1&pageSize=100');
      this.all = r.items.map((m) => ({
        id: m.id,
        title: m.title || '（还没写标题）',
        typeText: MATERIAL_TYPES[m.type] ?? m.type,
        status: displayStatus(m),
        unitName: m.unit.name,
        proxy: m.isProxyEntry,
        dateText: formatDate(m.submittedAt ?? m.updatedAt),
      }));
      this.render();
      this.setData({ loaded: true });
    } catch {
      this.setData({ netError: true });
    } finally {
      this.setData({ loading: false });
    }
  },
  render() {
    const s = this.data.status;
    this.setData({ items: s ? this.all.filter((x) => x.status === s) : this.all });
  },
  open(e: WechatMiniprogram.TouchEvent) {
    go(`/pkg-account/material/index?id=${e.currentTarget.dataset.id}`);
  },
});
