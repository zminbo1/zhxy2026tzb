/** 镇级终审（P1，FR-MP-701）：不能审核自己提交的内容；确认绑定等重操作仍在网站 */
import { requireLogin } from '../../utils/auth';
import { applyFont, fontData } from '../../utils/page';

Page({
  data: { ...fontData(), id: '' },
  targetId: '',
  onLoad(q: Record<string, string | undefined>) {
    this.targetId = q.id ?? '';
  },
  onShow() {
    applyFont(this);
    if (!requireLogin()) return;
    if (!this.data.id) this.setData({ id: this.targetId });
  },
  onDone() {
    setTimeout(() => wx.navigateBack({ fail: () => wx.redirectTo({ url: '/pkg-town/reviews/index' }) }), 600);
  },
});
