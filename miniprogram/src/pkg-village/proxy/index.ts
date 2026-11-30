/**
 * 代录入（FR-MP-403 / FR-MP-405）：先选择已有贡献人或新建（姓名必填、手机号选填），再进入同一套四步表单；
 * 第 4 步改为“授权凭证”。页面顶部是公共文化符号登记入口。
 * 无手机号的档案可以在这里补录手机号，本人之后用该号码登录即可看到自己的素材和收益。
 */
import type { ContributorPerson } from '../../shared/types';
import { adminUnitId, go, hasRole, requireLogin, whenReady } from '../../utils/auth';
import { applyFont, fontData } from '../../utils/page';
import { get, patch, post, showError } from '../../utils/request';

type Person = ContributorPerson & { name: string };

Page({
  data: { ...fontData(), q: '', list: [] as Person[], loading: false, showNew: false, newName: '', newPhone: '', newAlias: '', busy: false, forbidden: false },
  timer: 0 as number,
  async onShow() {
    applyFont(this);
    await whenReady();
    if (!requireLogin()) return;
    if (!hasRole('village_admin')) return this.setData({ forbidden: true });
    this.search();
  },
  onQ(e: WechatMiniprogram.Input) {
    this.setData({ q: e.detail.value });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.search(), 300) as unknown as number;
  },
  async search() {
    this.setData({ loading: true });
    try {
      const r = await get<{ items: ContributorPerson[] }>(`/users/contributors?q=${encodeURIComponent(this.data.q.trim())}`);
      this.setData({ list: r.items.map((p) => ({ ...p, name: p.realName })) });
    } catch (e) {
      showError(e);
    } finally {
      this.setData({ loading: false });
    }
  },
  pick(e: WechatMiniprogram.TouchEvent) {
    const p = this.data.list[Number(e.currentTarget.dataset.index)];
    go(`/pkg-contribute/form/index?mode=proxy&contributorId=${p.id}&contributorName=${encodeURIComponent(p.name)}`);
  },
  publicSymbol() {
    go('/pkg-contribute/form/index?mode=public_symbol');
  },
  openNew() {
    this.setData({ showNew: true, newName: this.data.q.trim(), newPhone: '', newAlias: '' });
  },
  closeNew() {
    this.setData({ showNew: false });
  },
  onNewName(e: WechatMiniprogram.Input) {
    this.setData({ newName: e.detail.value });
  },
  onNewPhone(e: WechatMiniprogram.Input) {
    this.setData({ newPhone: e.detail.value.replace(/\D/g, '') });
  },
  onNewAlias(e: WechatMiniprogram.Input) {
    this.setData({ newAlias: e.detail.value });
  },
  async createPerson() {
    const name = this.data.newName.trim();
    if (!name) return wx.showToast({ title: '请填写姓名', icon: 'none' });
    if (this.data.newPhone && !/^1[3-9]\d{9}$/.test(this.data.newPhone)) return wx.showToast({ title: '手机号格式不对', icon: 'none' });
    this.setData({ busy: true });
    try {
      // 网站接口：手机号已有账号时直接返回该账号（existed = true）
      const p = await post<{ id: string; realName: string; existed: boolean }>('/contributor-profiles', {
        realName: name,
        phone: this.data.newPhone || undefined,
        alias: this.data.newAlias.trim() || undefined,
        unitId: adminUnitId(),
      });
      this.setData({ showNew: false });
      if (p.existed) wx.showToast({ title: '这个手机号已有账号，已直接选用', icon: 'none' });
      go(`/pkg-contribute/form/index?mode=proxy&contributorId=${p.id}&contributorName=${encodeURIComponent(p.realName)}`);
    } catch (e) {
      showError(e);
    } finally {
      this.setData({ busy: false });
    }
  },
  addPhone(e: WechatMiniprogram.TouchEvent) {
    const p = this.data.list[Number(e.currentTarget.dataset.index)];
    wx.showModal({
      title: `给 ${p.name} 补录手机号`,
      editable: true,
      placeholderText: '11 位手机号',
      success: async (r) => {
        if (!r.confirm) return;
        const phone = (r.content || '').replace(/\D/g, '');
        if (!/^1[3-9]\d{9}$/.test(phone)) return wx.showToast({ title: '手机号格式不对', icon: 'none' });
        try {
          await patch(`/users/contributors/${p.id}`, { phone });
          wx.showToast({ title: '已补录', icon: 'success' });
          this.search();
        } catch (err) {
          showError(err);
        }
      },
    });
  },
  noop() {},
});
