/**
 * 登录（FR-MP-101 / 102 / 第 3.2 节）
 * - 微信手机号一键登录；失败或余额不足（1400001）时自动切换到短信验证码登录。
 * - 同一微信改用另一个手机号时，先确认改绑。
 * - 登录后回到原来要去的页面（FR-MP-104）；新用户先完善信息（FR-MP-105）。
 */
import type { LoginResult } from '../../shared/types';
import { applyLogin, go, loginCode, returnTo, wechatMode } from '../../utils/auth';
import { applyFont, fontData } from '../../utils/page';
import { errorMessage, post, showError } from '../../utils/request';

/** 演示账号（与网站种子数据一致，仅在后端为模拟微信接口时显示） */
const DEMO_ACCOUNTS = [
  { phone: '13800000007', label: '楼下村种植户（贡献者）' },
  { phone: '13800000005', label: '楼下村数字文化官（村级管理员）' },
  { phone: '13800000006', label: '湖洋村数字文化官（村级管理员）' },
  { phone: '13800000002', label: '镇文化站审核员（镇级审核员）' },
  { phone: '1400001', label: '模拟“手机号验证余额不足”' },
];

Page({
  data: {
    ...fontData(),
    redirect: '/pages/me/index',
    mode: 'phone' as 'phone' | 'sms',
    mock: false,
    demoAccounts: DEMO_ACCOUNTS,
    phone: '',
    code: '',
    countdown: 0,
    busy: false,
    agreed: false,
    tip: '',
  },
  timer: 0 as number,
  onLoad(q: Record<string, string | undefined>) {
    if (q.redirect) this.setData({ redirect: decodeURIComponent(q.redirect) });
    if (q.mode === 'sms') this.setData({ mode: 'sms' });
    wechatMode().then((m) => this.setData({ mock: m === 'mock' }));
  },
  onShow() {
    applyFont(this);
  },
  onUnload() {
    clearInterval(this.timer);
  },
  toggleAgree() {
    this.setData({ agreed: !this.data.agreed });
  },
  openPrivacy() {
    go('/pkg-public/privacy/index');
  },
  checkAgree() {
    if (this.data.agreed) return true;
    wx.showToast({ title: '请先勾选同意隐私政策', icon: 'none' });
    return false;
  },
  async onPhone(e: WechatMiniprogram.CustomEvent<{ code?: string; errMsg?: string; errno?: number }>) {
    if (!this.checkAgree()) return;
    const phoneCode = e.detail.code;
    if (!phoneCode) {
      // 用户拒绝、未同意隐私指引或接口不可用：留在本页，可改用短信
      if (!/deny|cancel/i.test(e.detail.errMsg ?? '')) this.setData({ mode: 'sms', tip: '请用短信验证码登录' });
      return;
    }
    await this.phoneLogin(phoneCode);
  },
  async demoLogin(e: WechatMiniprogram.TouchEvent) {
    if (!this.checkAgree()) return;
    await this.phoneLogin(`mock:${e.currentTarget.dataset.phone}`);
  },
  async phoneLogin(phoneCode: string) {
    if (this.data.busy) return;
    this.setData({ busy: true });
    try {
      const res = await post<LoginResult>('/auth/wx/phone-login', { loginCode: await loginCode(), phoneCode });
      if (res.fallback === 'sms') {
        this.setData({ mode: 'sms', tip: '请用短信验证码登录' });
        wx.showToast({ title: '请用短信验证码登录', icon: 'none' });
        return;
      }
      await this.handleResult(res);
    } catch (e) {
      showError(e);
    } finally {
      this.setData({ busy: false });
    }
  },
  onPhoneInput(e: WechatMiniprogram.Input) {
    this.setData({ phone: e.detail.value.replace(/\D/g, '') });
  },
  onCodeInput(e: WechatMiniprogram.Input) {
    this.setData({ code: e.detail.value.replace(/\D/g, '') });
  },
  async sendCode() {
    if (this.data.countdown > 0) return;
    if (!/^1[3-9]\d{9}$/.test(this.data.phone)) return wx.showToast({ title: '请输入 11 位手机号', icon: 'none' });
    try {
      const r = await post<{ sent: boolean; hint?: string }>('/auth/sms-code', { phone: this.data.phone });
      wx.showToast({ title: r.hint ? '演示环境验证码 123456' : '验证码已发送', icon: 'none' });
      this.setData({ countdown: 60 });
      this.timer = setInterval(() => {
        const n = this.data.countdown - 1;
        this.setData({ countdown: n });
        if (n <= 0) clearInterval(this.timer);
      }, 1000) as unknown as number;
    } catch (e) {
      showError(e);
    }
  },
  async smsLogin() {
    if (!this.checkAgree()) return;
    if (!/^1[3-9]\d{9}$/.test(this.data.phone)) return wx.showToast({ title: '请输入 11 位手机号', icon: 'none' });
    if (this.data.code.length < 4) return wx.showToast({ title: '请输入验证码', icon: 'none' });
    if (this.data.busy) return;
    this.setData({ busy: true });
    try {
      const res = await post<LoginResult>('/auth/wx/sms-login', { loginCode: await loginCode(), phone: this.data.phone, smsCode: this.data.code });
      await this.handleResult(res);
    } catch (e) {
      wx.showModal({ title: '登录没成功', content: errorMessage(e), showCancel: false });
    } finally {
      this.setData({ busy: false });
    }
  },
  async handleResult(res: LoginResult) {
    if (res.needRebind && res.rebindTicket) {
      const ok = await new Promise<boolean>((r) =>
        wx.showModal({
          title: '切换账号',
          content: `将切换到手机号 ${res.newPhoneMasked}，当前微信不再自动登录账号 ${res.currentPhoneMasked}。`,
          confirmText: '确认切换',
          success: (x) => r(x.confirm),
        }),
      );
      if (!ok) return;
      res = await post<LoginResult>('/auth/wx/rebind/confirm', { rebindTicket: res.rebindTicket });
    }
    if (!applyLogin(res)) return wx.showToast({ title: '登录失败，请重试', icon: 'none' });
    wx.showToast({ title: '登录成功', icon: 'success' });
    if (res.needProfile) return go(`/pkg-account/profile/index?redirect=${encodeURIComponent(this.data.redirect)}`, true);
    setTimeout(() => returnTo(this.data.redirect), 300);
  },
  switchMode() {
    this.setData({ mode: this.data.mode === 'phone' ? 'sms' : 'phone', tip: '' });
  },
});
