/** 本地存储（小程序 SRS 7.3）：auth、draft:{id}、prefs */

export function getItem<T>(key: string): T | null {
  try {
    const v = wx.getStorageSync(key);
    return v === '' || v === undefined ? null : (v as T);
  } catch {
    return null;
  }
}

export function setItem(key: string, value: unknown) {
  try {
    wx.setStorageSync(key, value);
  } catch (e) {
    console.error('存储失败', key, e);
  }
}

export function removeItem(key: string) {
  try {
    wx.removeStorageSync(key);
  } catch {
    /* ignore */
  }
}

export function keys(): string[] {
  try {
    return wx.getStorageInfoSync().keys;
  } catch {
    return [];
  }
}

export interface Prefs {
  largeFont: boolean;
  deviceId?: string;
}

export function getPrefs(): Prefs {
  return { largeFont: false, ...(getItem<Prefs>('prefs') ?? {}) };
}

export function setPrefs(p: Partial<Prefs>) {
  setItem('prefs', { ...getPrefs(), ...p });
}

/** 本机稳定 ID（仅演示环境模拟微信登录用） */
export function deviceId() {
  const p = getPrefs();
  if (p.deviceId) return p.deviceId;
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  setPrefs({ deviceId: id });
  return id;
}

export function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
