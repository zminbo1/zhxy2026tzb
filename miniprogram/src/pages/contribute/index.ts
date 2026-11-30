/** 交素材入口（FR-MP-301）：开始新素材、继续草稿；未登录先登录再回来 */
import { currentUser, go, hasRole, isLoggedIn, onUserChange, requireLogin, whenReady } from '../../utils/auth';
import { listDrafts, removeDraft, type Draft } from '../../utils/draft';
import { formatTime } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';

interface DraftView {
  key: string;
  title: string;
  stepText: string;
  timeText: string;
  modeText: string;
  fileCount: number;
}

Page({
  data: { ...fontData(), loggedIn: false, isAdmin: false, name: '', drafts: [] as DraftView[] },
  unsub: null as null | (() => void),
  onLoad() {
    this.unsub = onUserChange(() => this.refresh());
  },
  onUnload() {
    this.unsub?.();
  },
  async onShow() {
    applyFont(this);
    await whenReady();
    this.refresh();
  },
  refresh() {
    const me = currentUser();
    const drafts: DraftView[] = isLoggedIn()
      ? listDrafts(me!.id).map((d: Draft) => ({
          key: d.key,
          title: d.title || '（还没写标题）',
          stepText: `做到第 ${d.step} 步`,
          timeText: formatTime(new Date(d.updatedAt).toISOString()),
          modeText: d.mode === 'proxy' ? '代录入' : d.mode === 'public_symbol' ? '公共文化符号' : '',
          fileCount: d.files.length,
        }))
      : [];
    this.setData({ loggedIn: isLoggedIn(), isAdmin: hasRole('village_admin'), name: me?.realName ?? '', drafts });
  },
  start() {
    if (!requireLogin('/pkg-contribute/form/index')) return;
    go('/pkg-contribute/form/index');
  },
  login() {
    requireLogin('/pages/contribute/index');
  },
  continueDraft(e: WechatMiniprogram.TouchEvent) {
    go(`/pkg-contribute/form/index?draft=${encodeURIComponent(e.currentTarget.dataset.key)}`);
  },
  deleteDraft(e: WechatMiniprogram.TouchEvent) {
    const key = e.currentTarget.dataset.key as string;
    wx.showModal({
      title: '删除这个草稿？',
      content: '删除后拍的照片和录音也会一起删掉。',
      confirmText: '删除',
      confirmColor: '#B42318',
      success: (r) => {
        if (!r.confirm) return;
        const d = listDrafts(currentUser()?.id ?? '').find((x) => x.key === key);
        if (d) removeDraft(d);
        this.refresh();
      },
    });
  },
  proxy() {
    go('/pkg-village/proxy/index');
  },
  mine() {
    if (requireLogin('/pkg-account/materials/index')) go('/pkg-account/materials/index');
  },
});
