/** 村级初审（FR-MP-402）：后端校验只能审本村、不能审自己提交的（AC-MP-24、FR-MP-404） */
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
    setTimeout(() => wx.navigateBack({ fail: () => wx.redirectTo({ url: '/pkg-village/reviews/index' }) }), 600);
  },
});
