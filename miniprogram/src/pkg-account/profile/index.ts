/**
 * 完善信息（FR-MP-105）：填姓名、选所属村落（按片区分组）；不要求头像昵称。
 * 与网站规则一致：所属村落首次选定后不能自己修改（防止借改村提交他村素材），需联系管理员。
 */
import type { Me, PublicUnit } from '../../shared/types';
import { currentUser, returnTo, setCurrentUser } from '../../utils/auth';
import { applyFont, fontData } from '../../utils/page';
import { get, patch, showError } from '../../utils/request';

interface Group {
  area: string;
  units: { id: string; name: string }[];
}

Page({
  data: { ...fontData(), redirect: '', name: '', alias: '', unitId: '', unitName: '', groups: [] as Group[], lockUnit: false, busy: false, showPicker: false },
  onLoad(q: Record<string, string | undefined>) {
    if (q.redirect) this.setData({ redirect: decodeURIComponent(q.redirect) });
    const me = currentUser();
    if (me) this.setData({ name: me.realName, alias: me.alias ?? '', unitId: me.unitId ?? '', unitName: me.unitName ?? '', lockUnit: !!me.unitId });
    get<{ items: PublicUnit[] }>('/public/units')
      .then((r) => {
        const groups: Group[] = [];
        for (const u of r.items) {
          let g = groups.find((x) => x.area === u.clusterName);
          if (!g) groups.push((g = { area: u.clusterName, units: [] }));
          g.units.push({ id: u.id, name: u.name });
        }
        this.setData({ groups });
      })
      .catch(() => {});
  },
  onShow() {
    applyFont(this);
  },
  onName(e: WechatMiniprogram.Input) {
    this.setData({ name: e.detail.value });
  },
  onAlias(e: WechatMiniprogram.Input) {
    this.setData({ alias: e.detail.value });
  },
  openPicker() {
    if (this.data.lockUnit) return wx.showModal({ title: '提示', content: '所属村落已设置，如需修改请联系村里或平台管理员。', showCancel: false });
    this.setData({ showPicker: true });
  },
  closePicker() {
    this.setData({ showPicker: false });
  },
  pick(e: WechatMiniprogram.TouchEvent) {
    this.setData({ unitId: e.currentTarget.dataset.id, unitName: e.currentTarget.dataset.name, showPicker: false });
  },
  noop() {},
  async save() {
    const name = this.data.name.trim();
    if (!name) return wx.showToast({ title: '请填写姓名', icon: 'none' });
    if (!this.data.unitId) return wx.showToast({ title: '请选择所属村落', icon: 'none' });
    this.setData({ busy: true });
    try {
      const body: Record<string, unknown> = { realName: name, alias: this.data.alias.trim() || null };
      if (!this.data.lockUnit) body.unitId = this.data.unitId;
      const r = await patch<{ user: Me }>('/me', body);
      setCurrentUser(r.user);
      wx.showToast({ title: '已保存', icon: 'success' });
      setTimeout(() => (this.data.redirect ? returnTo(this.data.redirect) : wx.navigateBack()), 300);
    } catch (e) {
      showError(e);
    } finally {
      this.setData({ busy: false });
    }
  },
});
