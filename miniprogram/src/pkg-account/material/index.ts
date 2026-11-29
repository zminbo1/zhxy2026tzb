/** 我的素材详情（FR-MP-306）：顶部显示退回原因；被退回的可直接编辑后重新提交 */
import type { MaterialDetail } from '../../shared/types';
import { ATTRIBUTIONS, LICENSE_LEVELS, MATERIAL_TYPES, displayStatus } from '../../shared/labels';
import { go, requireLogin } from '../../utils/auth';
import { formatTime } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';
import { get, isApiError } from '../../utils/request';

Page({
  data: {
    ...fontData(),
    id: '',
    m: null as MaterialDetail | null,
    items: [] as unknown[],
    view: null as null | { status: string; used: boolean; typeText: string; licenseText: string; attrText: string; timeText: string; contributors: string[]; reviews: string[]; elements: { code: string; title: string }[] },
    state: 'loading' as 'loading' | 'ok' | 'error' | 'forbidden',
  },
  onLoad(q: Record<string, string | undefined>) {
    this.setData({ id: q.id ?? '' });
  },
  onShow() {
    applyFont(this);
    if (!requireLogin(undefined, { needProfile: false })) return;
    this.load();
  },
  async load() {
    try {
      const d = await get<MaterialDetail>(`/materials/${this.data.id}`);
      const m = d.material;
      const elements = d.usedBy.flatMap((u) => u.bindings.filter((b) => b.code && b.status === 'active').map((b) => ({ code: b.code!, title: u.element.title })));
      this.setData({
        m: d,
        state: 'ok',
        items: d.mpFiles.map((f) => ({ localId: `srv-${f.id}`, kind: f.kind, status: 'done', progress: 100, url: f.url, thumbUrl: f.thumbUrl, size: f.size, name: f.name, durationSec: f.durationSec })),
        view: {
          status: displayStatus(m),
          used: elements.length > 0,
          typeText: MATERIAL_TYPES[m.type] ?? m.type,
          licenseText: LICENSE_LEVELS[m.licenseLevel] ?? m.licenseLevel,
          attrText: m.isPublicSymbol ? '来源社区' : ATTRIBUTIONS[m.attribution] ?? m.attribution,
          timeText: formatTime(m.submittedAt ?? m.updatedAt),
          contributors: m.contributors.map((c) => `${c.user?.realName || c.communityUnit?.name || '—'} ${(c.sharePercent / 100).toFixed(0)}%`),
          reviews: d.reviews.map((r) => `${r.stage === 'village' ? '村里' : '镇里'}：${{ approve: '通过', return: '退回', reject: '未通过', skipped: '跳过（本村仅一名管理员）' }[r.decision] ?? r.decision}${r.reason && r.decision !== 'approve' && r.decision !== 'skipped' ? '，' + r.reason : ''}`),
          elements,
        },
      });
    } catch (e) {
      this.setData({ state: isApiError(e) && (e.status === 403 || e.status === 404) ? 'forbidden' : 'error' });
    }
  },
  edit() {
    go(`/pkg-contribute/form/index?id=${this.data.id}`);
  },
  openElement(e: WechatMiniprogram.TouchEvent) {
    go(`/pages/trace/index?code=${e.currentTarget.dataset.code}`);
  },
});
