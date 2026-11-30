/**
 * 接口请求封装（NFR-MP-14）：统一加令牌、401 时刷新一次、错误处理、15 秒超时。
 * 小程序不用 Cookie，用 Authorization: Bearer（小程序 SRS 3.3）。
 */
import { API_BASE } from '../config/env';
import type { ApiErrorBody, TokenPair } from '../shared/types';
import { getItem, removeItem, setItem } from './storage';

export interface ApiError {
  status: number;
  code: string;
  message: string;
  details?: unknown;
  network?: boolean;
}

export const NETWORK_MESSAGE = '网络不太好，点此重试';

export function getTokens(): TokenPair | null {
  return getItem<TokenPair>('auth');
}

export function setTokens(t: TokenPair) {
  setItem('auth', t);
}

export function clearTokens() {
  removeItem('auth');
}

type Listener = () => void;
const authLostListeners: Listener[] = [];
/** 刷新失败（回到游客状态）时通知 */
export function onAuthLost(fn: Listener) {
  authLostListeners.push(fn);
}

let refreshing: Promise<boolean> | null = null;

/** 用刷新令牌换新令牌；并发调用只刷新一次 */
export function refreshTokens(): Promise<boolean> {
  if (refreshing) return refreshing;
  const t = getTokens();
  if (!t || t.refreshExpiresAt < Date.now()) return Promise.resolve(false);
  refreshing = new Promise<boolean>((resolve) => {
    wx.request({
      url: `${API_BASE}/auth/refresh`,
      method: 'POST',
      data: { refreshToken: t.refreshToken },
      header: { 'X-Client': 'miniprogram' },
      timeout: 15000,
      success: (res) => {
        const data = res.data as { tokens?: TokenPair };
        if (res.statusCode === 200 && data.tokens) {
          setTokens(data.tokens);
          resolve(true);
        } else {
          if (res.statusCode === 401) clearTokens();
          resolve(false);
        }
      },
      fail: () => resolve(false),
      complete: () => {
        refreshing = null;
      },
    });
  });
  return refreshing;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  data?: unknown;
  /** 默认带令牌（有就带）；公开接口也带上，后端按游客/用户处理 */
  auth?: boolean;
  header?: Record<string, string>;
  timeout?: number;
}

function raw<T>(path: string, opts: RequestOptions, token: string | null): Promise<{ status: number; data: T }> {
  return new Promise((resolve, reject) => {
    const header: Record<string, string> = { 'X-Client': 'miniprogram', ...(opts.header ?? {}) };
    if (token) header.Authorization = `Bearer ${token}`;
    wx.request({
      url: path.startsWith('http') ? path : `${API_BASE}${path}`,
      method: (opts.method ?? 'GET') as 'GET',
      data: opts.data as WechatMiniprogram.IAnyObject,
      header,
      timeout: opts.timeout ?? 15000,
      success: (res) => resolve({ status: res.statusCode, data: res.data as T }),
      fail: (err) => reject({ status: 0, code: 'network', message: NETWORK_MESSAGE, network: true, details: err.errMsg } as ApiError),
    });
  });
}

export async function request<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  let tokens = getTokens();
  if (opts.auth !== false && tokens && tokens.accessExpiresAt < Date.now() + 30_000) {
    await refreshTokens();
    tokens = getTokens();
  }
  let res = await raw<T>(path, opts, opts.auth === false ? null : tokens?.accessToken ?? null);
  if (res.status === 401 && opts.auth !== false && tokens) {
    // 先刷新一次，仍失败再回到游客状态
    const ok = await refreshTokens();
    if (ok) res = await raw<T>(path, opts, getTokens()?.accessToken ?? null);
    if (!ok || res.status === 401) {
      clearTokens();
      authLostListeners.forEach((f) => f());
    }
  }
  if (res.status >= 200 && res.status < 300) return res.data;
  // 网站统一错误格式：{ code, message, details }
  const body = res.data as unknown as Partial<ApiErrorBody> | undefined;
  throw { status: res.status, code: body?.code ?? 'error', message: body?.message ?? '出了点问题，请稍后再试', details: body?.details } as ApiError;
}

export const get = <T>(path: string, data?: unknown) => request<T>(path, { data });
export const post = <T>(path: string, data?: unknown) => request<T>(path, { method: 'POST', data });
export const patch = <T>(path: string, data?: unknown) => request<T>(path, { method: 'PATCH', data });
export const del = <T>(path: string) => request<T>(path, { method: 'DELETE' });

export function isApiError(e: unknown): e is ApiError {
  return !!e && typeof e === 'object' && 'message' in e && 'status' in e;
}

export function errorMessage(e: unknown) {
  return isApiError(e) ? e.message : '出了点问题，请稍后再试';
}

/** 显示错误提示（长文本用弹窗，短的用 toast） */
export function showError(e: unknown) {
  const msg = errorMessage(e);
  if ([...msg].length > 7) wx.showModal({ title: '提示', content: msg, showCancel: false, confirmText: '知道了' });
  else wx.showToast({ title: msg, icon: 'none' });
}

/** 前端错误上报（NFR-MP-13） */
export function reportError(page: string, message: string, version: string) {
  try {
    wx.request({ url: `${API_BASE}/client-errors`, method: 'POST', data: { page, message: message.slice(0, 2000), version }, header: { 'X-Client': 'miniprogram' } });
  } catch {
    /* ignore */
  }
}
