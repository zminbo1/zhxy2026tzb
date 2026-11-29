/** 本村素材（FR-MP-406）：按状态筛选；含代录入与公共文化符号 */
import type { Material, Paged } from '../../shared/types';
import { MATERIAL_TYPES, displayStatus } from '../../shared/labels';
import { adminUnitId, currentUser, go, requireLogin } from '../../utils/auth';
import { formatDate } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';
import { get } from '../../utils/request';

const FILTERS = [
  { key: '', label: '全部' },
  { key: 'submitted', label: '等村里审核' },
  { key: 'returned', label: '被退回' },
  { key: 'draft', label: '草稿' },
  { key: 'village_approved', label: '等镇里审核' },
  { key: 'in_library', label: '已收录' },
];

interface Item {
  id: string;
  title: string;
  typeText: string;
  status: string;
  who: string;
  proxy: boolean;
  mine: boolean;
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
    if (!requireLogin()) return;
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
      const me = currentUser();
      const r = await get<Paged<Material>>(`/materials?unitId=${adminUnitId()}&pageSize=100`);
      this.all = r.items
        // 别人的草稿不显示
        .filter((m: Material) => m.status !== 'draft' || m.submittedById === me?.id || !!m.lastReviewReason)
        .map((m: Material) => ({
          id: m.id,
          title: m.title || '（还没写标题）',
          typeText: MATERIAL_TYPES[m.type] ?? m.type,
          status: displayStatus(m),
          who: m.isPublicSymbol ? '公共文化符号' : m.contributors[0]?.user?.realName || '—',
          proxy: m.isProxyEntry,
          mine: m.submittedById === me?.id,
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
    const m = this.all.find((x) => x.id === e.currentTarget.dataset.id);
    if (!m) return;
    // 自己的草稿 / 被退回的进表单修改；其余看审核详情
    if ((m.status === 'draft' || m.status === 'returned') && m.mine) go(`/pkg-contribute/form/index?id=${m.id}`);
    else go(`/pkg-village/review/index?id=${m.id}`);
  },
});
