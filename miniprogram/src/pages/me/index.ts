/** 我的（MP-M5）：村级工作台入口（仅村级管理员）、我的素材、收益、消息、大字模式、退出与注销 */
import type { Me } from '../../shared/types';
import { ROLE_TEXT } from '../../shared/labels';
import { currentUser, go, hasRole, logout, mpConfig, onUserChange, refreshMe, requireLogin, setCurrentUser, whenReady } from '../../utils/auth';
import { applyFont, fontData } from '../../utils/page';
import { patch, post, showError } from '../../utils/request';
import { setPrefs, getPrefs } from '../../utils/storage';
import { TEXT } from '../../utils/texts';

Page({
  data: { ...fontData(), me: null as Me | null, phoneMasked: '', roleText: '', isVillageAdmin: false, isTown: false, workbenchTip: '', websiteUrl: '', largeFontOn: false },
  unsub: null as null | (() => void),
  onLoad() {
    this.unsub = onUserChange(() => this.render());
  },
  onUnload() {
    this.unsub?.();
  },
  async onShow() {
    applyFont(this);
    await whenReady();
    const cfg = await mpConfig();
    this.setData({ websiteUrl: cfg.websiteUrl });
    this.render();
    if (currentUser()) refreshMe();
  },
  render() {
    const me = currentUser();
    const desk = hasRole('designer', 'operator', 'town_reviewer', 'admin');
    this.setData({
      me,
      phoneMasked: me?.phone ? `${me.phone.slice(0, 3)}****${me.phone.slice(-4)}` : '',
      roleText: me ? [...new Set(me.roles.map((r) => (r.role === 'village_admin' && r.unitName ? `${r.unitName}管理员` : ROLE_TEXT[r.role] ?? r.role)))].join('、') : '',
      isVillageAdmin: hasRole('village_admin'),
      isTown: hasRole('town_reviewer'),
      workbenchTip: me && desk ? TEXT.workbenchTip(this.data.websiteUrl) : '',
      largeFontOn: me ? me.largeFont : getPrefs().largeFont,
    });
    applyFont(this);
  },
  login() {
    requireLogin('/pages/me/index', { needProfile: false });
  },
  open(e: WechatMiniprogram.TouchEvent) {
    const url = e.currentTarget.dataset.url as string;
    const needLogin = e.currentTarget.dataset.login === 'true' || e.currentTarget.dataset.login === true;
    if (needLogin && !requireLogin(url, { needProfile: false })) return;
    go(url);
  },
  async toggleFont(e: WechatMiniprogram.SwitchChange) {
    const on = e.detail.value;
    setPrefs({ largeFont: on });
    const me = currentUser();
    if (me) {
      setCurrentUser({ ...me, largeFont: on });
      try {
        setCurrentUser((await patch<{ user: Me }>('/me', { largeFont: on })).user);
      } catch {
        /* 网络失败时只存本地，下次再同步 */
      }
    }
    this.render();
  },
  copyWebsite() {
    if (this.data.websiteUrl) wx.setClipboardData({ data: `${this.data.websiteUrl}/console` });
  },
  async doLogout() {
    const r = await new Promise<boolean>((res) => wx.showModal({ title: '退出登录？', content: '退出后可以随时再登录。草稿会保留在这台手机上。', confirmText: '退出', success: (x) => res(x.confirm) }));
    if (!r) return;
    await logout();
    this.render();
  },
  async requestDeletion() {
    const r = await new Promise<boolean>((res) =>
      wx.showModal({ title: '注销账号？', content: '注销后不能再登录，姓名和手机号会被匿名化，微信绑定也会解除。已结算的记录保留。未结清的收益请先联系村里或平台。', confirmText: '确认注销', confirmColor: '#B42318', success: (x) => res(x.confirm) }),
    );
    if (!r) return;
    try {
      await post('/me/deactivate');
      await logout();
      wx.showToast({ title: '账号已注销', icon: 'none' });
      this.render();
    } catch (e) {
      showError(e);
    }
  },
});
