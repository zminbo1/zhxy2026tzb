/** 村落详情（FR-MP-205 / 206）：支持 slug、小程序码 scene=u:{slug}、扫码 q=/units/{slug} 三种入口 */
import type { Cluster, PublicUnitDetail } from '../../shared/types';
import { DEV_LEVELS, LICENSE_LEVELS, MATERIAL_TYPES, ELEMENT_KINDS } from '../../shared/labels';
import { go } from '../../utils/auth';
import { applyFont, fontData } from '../../utils/page';
import { get, isApiError } from '../../utils/request';
import { parseUnitQuery } from '../../utils/trace';
import { publicThumb } from '../../utils/urls';

Page({
  data: {
    ...fontData(),
    slug: '',
    u: null as null | (PublicUnitDetail['unit'] & { color: string; levelText: string; tags: string; cover: string }),
    works: [] as { code: string; title: string; kindText: string; thumb: string; disabled: boolean }[],
    materials: [] as { id: string; title: string; meta: string; attribution: string; thumb: string }[],
    brandName: '',
    state: 'loading' as 'loading' | 'ok' | 'notfound' | 'neterror',
  },
  onLoad(query: Record<string, string | undefined>) {
    const slug = parseUnitQuery(query);
    if (!slug) return this.setData({ state: 'notfound' });
    this.setData({ slug });
    this.load();
  },
  onShow() {
    applyFont(this);
  },
  async load() {
    this.setData({ state: 'loading' });
    try {
      const d = await get<PublicUnitDetail>(`/public/units/${this.data.slug}`);
      const c: Cluster = d.unit.cluster;
      this.setData({
        u: {
          ...d.unit,
          color: d.unit.themeColor || '#2F6F4F',
          levelText: d.unit.devLevel && d.unit.devLevel !== 'unrated' ? DEV_LEVELS[d.unit.devLevel] ?? '' : '',
          tags: d.unit.functionTags.join(' · '),
          cover: publicThumb(d.unit.coverFileId, 'preview'),
        },
        brandName: c.motherBrandName || c.name,
        works: d.bindings.map((b) => ({ code: b.code, title: b.title, kindText: ELEMENT_KINDS[b.kind] ?? b.kind, thumb: publicThumb(b.previewFileId), disabled: b.status === 'disabled' })),
        materials: d.materials.map((m) => ({
          id: m.id,
          title: m.title,
          meta: `${MATERIAL_TYPES[m.type] ?? m.type} · ${LICENSE_LEVELS[m.licenseLevel] ?? m.licenseLevel}`,
          attribution: m.attribution,
          thumb: publicThumb(m.thumbFileId),
        })),
        state: 'ok',
      });
      wx.setNavigationBarTitle({ title: d.unit.name });
    } catch (e) {
      this.setData({ state: isApiError(e) && e.status === 404 ? 'notfound' : 'neterror' });
    }
  },
  openTrace(e: WechatMiniprogram.TouchEvent) {
    go(`/pages/trace/index?code=${e.currentTarget.dataset.code}`);
  },
  contribute() {
    go('/pages/contribute/index');
  },
  onShareAppMessage() {
    const u = this.data.u;
    return { title: u ? `${u.name}·${this.data.brandName}` : '联村品牌', path: `/pkg-public/unit/index?slug=${this.data.slug}`, imageUrl: u?.cover || undefined };
  },
  onShareTimeline() {
    const u = this.data.u;
    return { title: u ? `${u.name}·${this.data.brandName}` : '联村品牌', query: `slug=${this.data.slug}`, imageUrl: u?.cover || undefined };
  },
});
