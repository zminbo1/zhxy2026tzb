/**
 * 相机、麦克风权限（NFR-MP-03）：被拒绝后显示图文引导和“去设置里开启”，不反复弹窗索取。
 * 隐私授权弹窗（NFR-MP-02）由 components/privacy-popup 处理，这里只管系统权限。
 */
import { TEXT } from './texts';

export type Scope = 'scope.camera' | 'scope.record';

function getSetting(): Promise<Record<string, boolean | undefined>> {
  return new Promise((resolve) => wx.getSetting({ success: (r) => resolve(r.authSetting as Record<string, boolean>), fail: () => resolve({}) }));
}

/** 显示引导；用户点“去设置里开启”后打开设置页，返回是否已开启 */
export function showPermissionGuide(scope: Scope): Promise<boolean> {
  const g = TEXT.permissionGuide[scope];
  return new Promise((resolve) => {
    wx.showModal({
      title: g.title,
      content: g.body,
      confirmText: '去设置里开启',
      cancelText: '先不用',
      success: (r) => {
        if (!r.confirm) return resolve(false);
        wx.openSetting({ success: (s) => resolve(!!(s.authSetting as Record<string, boolean>)[scope]), fail: () => resolve(false) });
      },
      fail: () => resolve(false),
    });
  });
}

/** 确保有权限：从未询问过则请求一次；已拒绝则显示引导 */
export async function ensureScope(scope: Scope): Promise<boolean> {
  const setting = await getSetting();
  if (setting[scope] === true) return true;
  if (setting[scope] === false) return showPermissionGuide(scope);
  const ok = await new Promise<boolean>((resolve) => wx.authorize({ scope, success: () => resolve(true), fail: () => resolve(false) }));
  if (ok) return true;
  return showPermissionGuide(scope);
}

/** 判断一个失败是不是因为权限被拒 */
export function isAuthDenied(err: { errMsg?: string } | undefined) {
  const m = err?.errMsg ?? '';
  return /auth deny|auth denied|authorize no response|permission/i.test(m);
}
