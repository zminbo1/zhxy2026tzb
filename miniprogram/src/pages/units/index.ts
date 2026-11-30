/** 村落列表（FR-MP-205）：按片区分组；每次显示 20 个，触底再加载 */
import type { PublicUnit } from '../../shared/types';
import { DEV_LEVELS } from '../../shared/labels';
import { go } from '../../utils/auth';
import { applyFont, fontData } from '../../utils/page';
import { get } from '../../utils/request';

type U = PublicUnit & { color: string; tagText: string; levelText: string };

Page({
  data: { ...fontData(), groups: [] as { area: string; units: U[] }[], shown: 0, total: 0, loading: false, netError: false },
  all: [] as U[],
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
  onReachBottom() {
    this.render(this.data.shown + 20);
  },
  async load() {
    this.setData({ loading: true, netError: false });
    try {
      const r = await get<{ items: PublicUnit[] }>('/public/units');
      this.all = r.items.map((u) => ({
        ...u,
        color: u.themeColor || '#5F5B52',
        tagText: u.functionTags.join(' · ') || (u.type === 'point' ? '文旅点位' : u.type === 'community' ? '社区' : ''),
        levelText: u.devLevel && u.devLevel !== 'unrated' ? DEV_LEVELS[u.devLevel] ?? '' : '',
      }));
      this.render(20);
    } catch {
      this.setData({ netError: true });
    } finally {
      this.setData({ loading: false });
    }
  },
  render(n: number) {
    const list = this.all.slice(0, n);
    const groups: { area: string; units: U[] }[] = [];
    for (const u of list) {
      let g = groups.find((x) => x.area === u.clusterName);
      if (!g) groups.push((g = { area: u.clusterName, units: [] }));
      g.units.push(u);
    }
    this.setData({ groups, shown: list.length, total: this.all.length });
  },
  open(e: WechatMiniprogram.TouchEvent) {
    go(`/pkg-public/unit/index?slug=${e.currentTarget.dataset.slug}`);
  },
  onShareAppMessage() {
    return { title: '同源不同村 · 联村共品牌', path: '/pages/units/index' };
  },
});
