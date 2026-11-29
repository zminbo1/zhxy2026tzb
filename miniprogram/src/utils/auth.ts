/**
 * 登录状态（小程序 SRS 第 3 节）
 * - 启动时静默登录（FR-MP-103）：有未过期刷新令牌就刷新；否则 wx.login → /auth/wx/session；未绑定保持游客，不弹框。
 * - 按需登录（FR-MP-104）：requireLogin() 跳登录页，登录后回到原页面。
 * 角色只用于显示或隐藏入口，权限一律由后端校验。
 */
import type { LoginResult, Me, MpConfig, Role } from '../shared/types';
import { clearTokens, get, getTokens, onAuthLost, post, refreshTokens, setTokens } from './request';
import { deviceId, getPrefs, setPrefs } from './storage';

type Listener = (me: Me | null) => void;

const state: { me: Me | null; config: MpConfig | null; ready: boolean } = { me: null, config: null, ready: false };
const listeners: Listener[] = [];
let readyResolvers: (() => void)[] = [];

export function currentUser() {
  return state.me;
}

export function isLoggedIn() {
  return !!state.me && !!getTokens();
}

export function hasRole(...roles: Role[]) {
  return !!state.me && state.me.roles.some((r) => roles.includes(r.role));
}

/** 村级管理员管辖的村落 id（第一个） */
export function adminUnitId(): string | null {
  return state.me?.roles.find((r) => r.role === 'village_admin' && r.unitId)?.unitId ?? null;
}

export function adminUnitName(): string {
  return state.me?.roles.find((r) => r.role === 'village_admin' && r.unitId)?.unitName ?? '';
}

export function displayName(me: Me | null) {
  return me ? me.realName || '还没填姓名' : '';
}

export function onUserChange(fn: Listener) {
  listeners.push(fn);
  return () => {
    const i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  };
}

function setMe(me: Me | null) {
  state.me = me;
  if (me) setPrefs({ largeFont: me.largeFont });
  listeners.forEach((f) => f(me));
  updateTabBadge();
}

export function updateTabBadge() {
  const n = state.me?.unread ?? 0;
  try {
    if (n > 0) wx.setTabBarBadge({ index: 3, text: n > 99 ? '99+' : String(n), fail: () => {} });
    else wx.removeTabBarBadge({ index: 3, fail: () => {} });
  } catch {
    /* 非标签页时可能失败，忽略 */
  }
}

/** 等启动时的静默登录完成 */
export function whenReady(): Promise<void> {
  if (state.ready) return Promise.resolve();
  return new Promise((r) => readyResolvers.push(r));
}

function markReady() {
  state.ready = true;
  readyResolvers.forEach((r) => r());
  readyResolvers = [];
}

/** 后端配置（是否模拟微信接口、默认片区、网站地址）；不含任何密钥 */
export async function mpConfig(): Promise<MpConfig> {
  if (state.config) return state.config;
  try {
    state.config = await get<MpConfig>('/mp/config');
  } catch {
    return { wechat: 'real', demo: false, defaultCluster: 'jingtou', websiteUrl: '' };
  }
  return state.config;
}

export async function wechatMode(): Promise<'mock' | 'real'> {
  return (await mpConfig()).wechat;
}

/** wx.login 取 code；演示环境用本机稳定 ID 代替，保证模拟 openid 不变 */
export async function loginCode(): Promise<string> {
  if ((await wechatMode()) === 'mock') return `mock:${deviceId()}`;
  return new Promise((resolve, reject) => {
    wx.login({ success: (r) => (r.code ? resolve(r.code) : reject({ status: 0, code: 'wx_login', message: '微信登录失败，请重试' })), fail: () => reject({ status: 0, code: 'wx_login', message: '微信登录失败，请重试' }) });
  });
}

/** 用接口返回的最新账号信息更新本地状态 */
export function setCurrentUser(me: Me | null) {
  setMe(me);
}

export async function refreshMe() {
  if (!getTokens()) {
    setMe(null);
    return null;
  }
  try {
    const r = await get<{ user: Me | null }>('/me');
    setMe(r.user);
    return r.user;
  } catch {
    return state.me;
  }
}

export async function silentLogin() {
  try {
    const t = getTokens();
    if (t && t.refreshExpiresAt > Date.now()) {
      if (await refreshTokens()) {
        await refreshMe();
        return;
      }
    }
    const res = await post<LoginResult>('/auth/wx/session', { loginCode: await loginCode() });
    if (res.bound && res.tokens && res.user) {
      setTokens(res.tokens);
      setMe(res.user);
    } else {
      clearTokens();
      setMe(null);
    }
  } catch {
    // 网络失败：保留本地令牌，下次请求时再试
  } finally {
    markReady();
  }
}

/** 登录成功（任一方式）后调用 */
export function applyLogin(res: LoginResult) {
  if (!res.tokens || !res.user) return false;
  setTokens(res.tokens);
  setMe(res.user);
  return true;
}

export async function logout() {
  const t = getTokens();
  try {
    if (t) await post('/auth/logout', { refreshToken: t.refreshToken });
  } catch {
    /* ignore */
  }
  clearTokens();
  setMe(null);
}

onAuthLost(() => setMe(null));

/** 当前页面完整路径（含参数），用于登录后返回 */
export function currentPageUrl() {
  const pages = getCurrentPages();
  const p = pages[pages.length - 1];
  if (!p) return '/pages/home/index';
  const q = Object.entries((p.options ?? {}) as Record<string, string>)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  return `/${p.route}${q ? `?${q}` : ''}`;
}

/**
 * 按需登录：未登录跳登录页；已登录但未完善信息跳完善信息页。返回 true 表示可以继续。
 */
export function requireLogin(redirect?: string, opts: { needProfile?: boolean } = {}) {
  const target = encodeURIComponent(redirect ?? currentPageUrl());
  if (!isLoggedIn()) {
    wx.navigateTo({ url: `/pkg-account/login/index?redirect=${target}` });
    return false;
  }
  if (opts.needProfile !== false && state.me?.needsProfile) {
    wx.navigateTo({ url: `/pkg-account/profile/index?redirect=${target}` });
    return false;
  }
  return true;
}

const TAB_PAGES = ['/pages/home/index', '/pages/units/index', '/pages/contribute/index', '/pages/me/index'];

/** 跳转到任意页面（标签页用 switchTab） */
export function go(url: string, replace = false) {
  const u = url.startsWith('/') ? url : `/${url}`;
  const path = u.split('?')[0];
  if (TAB_PAGES.includes(path)) return wx.switchTab({ url: path });
  if (replace) return wx.redirectTo({ url: u });
  return wx.navigateTo({ url: u, fail: () => wx.redirectTo({ url: u }) });
}

/**
 * 登录 / 完善信息完成后回到原来要去的页面：
 * 上一页就是目标页时直接返回（避免页面栈里出现两个同样的页面），否则替换当前页。
 */
export function returnTo(redirect: string) {
  const pages = getCurrentPages();
  const target = redirect.split('?')[0];
  for (let i = pages.length - 2; i >= 0; i--) {
    if (`/${pages[i].route}` === target) return wx.navigateBack({ delta: pages.length - 1 - i });
  }
  return go(redirect, true);
}

export function largeFontEnabled() {
  return state.me ? state.me.largeFont : getPrefs().largeFont;
}
