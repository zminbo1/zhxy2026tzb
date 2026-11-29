/** 异议（FR-MP-603）：公示期内对自己的分配行提出疑问（≤ 500 字，或录一段音）；提交时请求订阅“异议回复” */
import { go } from '../../utils/auth';
import { formatDuration } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';
import { errorMessage, post } from '../../utils/request';
import { preloadTemplates, requestSubscribe } from '../../utils/subscribe';
import { newItem, uploadItem, type UploadItem } from '../../utils/uploader';

Page({
  data: { ...fontData(), lineId: '', settlementId: '', content: '', audio: null as UploadItem | null, audioText: '', busy: false },
  onLoad(q: Record<string, string | undefined>) {
    this.setData({ lineId: q.lineId ?? '', settlementId: q.settlementId ?? '' });
    preloadTemplates('submit_objection');
  },
  onShow() {
    applyFont(this);
  },
  onInput(e: WechatMiniprogram.Input) {
    this.setData({ content: e.detail.value });
  },
  record() {
    wx.navigateTo({
      url: '/pkg-contribute/recorder/index?single=1&purpose=objection',
      events: {
        recorded: (r: { path: string; durationSec: number; size: number }) => {
          const item = newItem({ path: r.path, kind: 'audio', size: r.size, name: `objection-${Date.now()}.mp3`, durationSec: r.durationSec, purpose: 'objection' });
          this.setData({ audio: item, audioText: formatDuration(r.durationSec) });
        },
      },
    });
  },
  removeAudio() {
    this.setData({ audio: null, audioText: '' });
  },
  submit() {
    if (!this.data.content.trim() && !this.data.audio) return wx.showToast({ title: '请写下疑问或录一段音', icon: 'none' });
    if (this.data.busy) return;
    // 点击时请求订阅“异议回复”，不等待网络
    requestSubscribe('submit_objection').finally(() => this.doSubmit());
  },
  async doSubmit() {
    this.setData({ busy: true });
    wx.showLoading({ title: '提交中', mask: true });
    try {
      let audioFileId: string | undefined;
      if (this.data.audio) {
        const done = await uploadItem(this.data.audio, (p) => this.setData({ audio: { ...this.data.audio!, ...p } }));
        audioFileId = done.fileId;
      }
      await post(`/settlements/${this.data.settlementId}/objections`, { lineId: this.data.lineId, content: this.data.content.trim(), audioFileId });
      wx.hideLoading();
      await new Promise((r) => wx.showModal({ title: '已提交', content: '运营方回复后会通知你。', showCancel: false, success: r }));
      go('/pkg-account/earnings/index', true);
    } catch (e) {
      wx.hideLoading();
      wx.showModal({ title: '没有提交成功', content: errorMessage(e), showCancel: false });
    } finally {
      this.setData({ busy: false });
    }
  },
});
