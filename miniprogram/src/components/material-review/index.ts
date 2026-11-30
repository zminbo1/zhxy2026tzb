/**
 * 审核详情（FR-MP-402 村级初审 / FR-MP-701 镇级终审共用）：
 * 展示全部字段和文件（可播放）、机器检测提示；通过或退回，退回必填原因，可选常用原因。
 * 按钮是否显示只是体验优化；能否审核由后端校验。镇级只能“通过 / 驳回”，村级只能“通过 / 退回”（与网站一致）。
 */
import type { MaterialDetail } from '../../shared/types';
import { ATTRIBUTIONS, LICENSE_LEVELS, MATERIAL_TYPES, RETURN_REASONS, displayStatus } from '../../shared/labels';
import { currentUser, hasRole } from '../../utils/auth';
import { formatTime } from '../../utils/format';
import { del, errorMessage, get, isApiError, post, showError } from '../../utils/request';

/** 贡献人显示：个人姓名 / 来源社区，占比为万分比 */
function contributorText(d: MaterialDetail) {
  return d.material.contributors.map((c) => `${c.user?.realName || c.communityUnit?.name || '—'} ${(c.sharePercent / 100).toFixed(0)}%`);
}

Component({
  options: { styleIsolation: 'apply-shared' },
  properties: { materialId: { type: String, value: '' }, stage: { type: String, value: 'village' } },
  data: {
    m: null as MaterialDetail | null,
    view: null as null | { status: string; typeText: string; licenseText: string; attributionText: string; submittedText: string; contributors: string[]; reviews: { text: string }[]; images: string[] },
    loading: true,
    netError: false,
    forbidden: '',
    reasons: RETURN_REASONS,
    picked: '',
    reason: '',
    showReturn: false,
    submitting: false,
    canReview: false,
    hints: [] as { text: string; danger: boolean }[],
  },
  observers: {
    materialId(id: string) {
      if (id) this.load();
    },
  },
  methods: {
    noop() {},
    async load() {
      this.setData({ loading: true, netError: false, forbidden: '' });
      try {
        const d = await get<MaterialDetail>(`/materials/${this.data.materialId}`);
        const m = d.material;
        const me = currentUser();
        // 只决定是否显示按钮；能不能审核由后端判断（只能审本村、不能审自己提交的）
        const canReview =
          !!me && m.submittedById !== me.id &&
          (this.data.stage === 'town'
            ? m.status === 'village_approved' && hasRole('town_reviewer')
            : m.status === 'submitted' && me.roles.some((r) => r.role === 'village_admin' && r.unitId === m.unitId));
        this.setData({
          m: d,
          view: {
            status: displayStatus(m),
            typeText: MATERIAL_TYPES[m.type] ?? m.type,
            licenseText: LICENSE_LEVELS[m.licenseLevel] ?? m.licenseLevel,
            attributionText: m.isPublicSymbol ? '来源社区' : ATTRIBUTIONS[m.attribution] ?? m.attribution,
            submittedText: formatTime(m.submittedAt),
            contributors: contributorText(d),
            reviews: d.reviews.map((r) => ({
              text: `${r.stage === 'village' ? '村级' : '镇级'}：${{ approve: '通过', return: '退回', reject: '驳回', skipped: '跳过' }[r.decision] ?? r.decision}${r.reason ? `（${r.reason}）` : ''} ${r.reviewerName}`,
            })),
            images: d.mpFiles.filter((f) => f.kind === 'image' && !f.masked && f.url).map((f) => f.previewUrl || f.url!),
          },
          canReview,
          hints: d.secHints.map((h) => ({ text: h.text, danger: h.level === 'danger' })),
          loading: false,
        });
      } catch (e) {
        if (isApiError(e) && (e.status === 403 || e.status === 404)) this.setData({ forbidden: e.status === 403 ? '没有权限查看这条素材（只能审核本村的素材）' : '这条素材不存在', loading: false });
        else this.setData({ netError: true, loading: false });
      }
    },
    previewImg(e: WechatMiniprogram.TouchEvent) {
      wx.previewImage({ urls: this.data.view!.images, current: e.currentTarget.dataset.url });
    },
    previewEvidence(e: WechatMiniprogram.TouchEvent) {
      wx.previewImage({ urls: [e.currentTarget.dataset.url], current: e.currentTarget.dataset.url });
    },
    async removeRisky(e: WechatMiniprogram.TouchEvent) {
      const id = e.currentTarget.dataset.id;
      const r = await new Promise<boolean>((res) => wx.showModal({ title: '删除风险文件？', content: '删除后才能继续收录这条素材。', confirmText: '删除', confirmColor: '#B42318', success: (x) => res(x.confirm) }));
      if (!r) return;
      try {
        await del(`/materials/${this.data.materialId}/files/${id}`);
        wx.showToast({ title: '已删除', icon: 'success' });
        this.load();
      } catch (err) {
        showError(err);
      }
    },
    pickReason(e: WechatMiniprogram.TouchEvent) {
      const r = e.currentTarget.dataset.r as string;
      this.setData({ picked: r === this.data.picked ? '' : r });
    },
    onReason(e: WechatMiniprogram.Input) {
      this.setData({ reason: e.detail.value });
    },
    openReturn() {
      this.setData({ showReturn: true });
    },
    closeReturn() {
      this.setData({ showReturn: false });
    },
    async approve() {
      const ok = await new Promise<boolean>((res) => wx.showModal({ title: '确认通过？', content: this.data.stage === 'town' ? '通过后素材正式收录进素材库。' : '通过后交给镇里审核。', confirmText: '通过', success: (x) => res(x.confirm) }));
      if (ok) this.decide('approve', '');
    },
    confirmReturn() {
      const reason = [this.data.picked, this.data.reason.trim()].filter(Boolean).join('；');
      if (!reason) return wx.showToast({ title: this.data.stage === 'town' ? '请选或写驳回原因' : '请选或写退回原因', icon: 'none' });
      // 村级只能“退回”（回到草稿可修改）；镇级只能“驳回”（不再收录），与网站一致
      this.decide(this.data.stage === 'town' ? 'reject' : 'return', reason);
    },
    async decide(decision: 'approve' | 'return' | 'reject', reason: string) {
      if (this.data.submitting) return;
      this.setData({ submitting: true });
      try {
        await post(`/materials/${this.data.materialId}/${this.data.stage === 'town' ? 'town-review' : 'village-review'}`, { decision, reason });
        wx.showToast({ title: decision === 'approve' ? '已通过' : decision === 'reject' ? '已驳回' : '已退回', icon: 'success' });
        this.setData({ showReturn: false });
        this.triggerEvent('done', { decision });
      } catch (e) {
        wx.showModal({ title: '没有提交成功', content: errorMessage(e), showCancel: false });
      } finally {
        this.setData({ submitting: false });
      }
    },
  },
});
