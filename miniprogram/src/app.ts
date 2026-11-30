import { APP_VERSION } from './config/env';
import { silentLogin } from './utils/auth';
import { reportError } from './utils/request';

App<WechatMiniprogram.IAnyObject>({
  onLaunch() {
    // FR-MP-103：启动即静默登录，不弹任何框；未绑定则保持游客
    silentLogin();
    // 小程序更新提示
    if (wx.canIUse('getUpdateManager')) {
      const um = wx.getUpdateManager();
      um.onUpdateReady(() => {
        wx.showModal({ title: '有新版本', content: '新版本已经准备好，重启一下就能用。', confirmText: '重启', success: (r) => r.confirm && um.applyUpdate() });
      });
    }
  },
  onError(msg: string) {
    const pages = getCurrentPages();
    reportError(pages.length ? pages[pages.length - 1].route : 'app', msg, APP_VERSION);
  },
  onUnhandledRejection(res: { reason: unknown }) {
    const pages = getCurrentPages();
    const reason = res.reason as { message?: string; network?: boolean } | undefined;
    if (reason?.network) return; // 网络错误各页面自己提示
    reportError(pages.length ? pages[pages.length - 1].route : 'app', `unhandled: ${reason?.message ?? String(res.reason)}`, APP_VERSION);
  },
});
