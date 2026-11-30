/**
 * 统一隐私授权弹窗（NFR-MP-02）：监听“隐私接口需要授权”事件，弹出说明；
 * “同意”是平台指定的 agreePrivacyAuthorization 按钮，用户点后原接口才继续执行；拒绝则原接口失败、停留在当前状态。
 * 每个需要相机、麦克风、相册、手机号的页面都放一个 <privacy-popup />。
 */
const REASONS: Record<string, string> = {
  getPhoneNumber: '用你微信绑定的手机号登录。',
  chooseMedia: '拍照片、拍视频或从相册选取，用来提交素材。',
  chooseImage: '拍照片或从相册选取，用来提交素材。',
  authorize: '使用相机拍照、使用麦克风录音。',
  startRecord: '使用麦克风录音。',
  getRecorderManager: '使用麦克风录音。',
  scanCode: '扫描溯源二维码。',
};

type Resolver = (o: { buttonId?: string; event: 'agree' | 'disagree' }) => void;

Component({
  properties: {},
  data: { show: false, title: '', reason: '', contractName: '《用户隐私保护指引》' },
  lifetimes: {
    attached() {
      this.listen();
    },
  },
  pageLifetimes: {
    // 同一时间只有一个监听生效：页面显示时重新注册，保证弹窗出现在当前页
    show() {
      this.listen();
    },
  },
  methods: {
    listen() {
      if (!wx.onNeedPrivacyAuthorization) return;
      // 官方运行时回调为 (resolve, eventInfo)，类型定义不完整，这里显式声明
      const on = wx.onNeedPrivacyAuthorization as unknown as (cb: (resolve: Resolver, eventInfo?: { referrer?: string }) => void) => void;
      on((resolve, eventInfo) => {
        (this as unknown as { _resolve: Resolver })._resolve = resolve;
        const api = eventInfo?.referrer ?? '';
        this.setData({ show: true, title: '使用前请先阅读隐私指引', reason: REASONS[api] ?? '使用相机、麦克风、相册或手机号。' });
      });
      if (wx.getPrivacySetting) {
        wx.getPrivacySetting({ success: (r) => r.privacyContractName && this.setData({ contractName: r.privacyContractName }) });
      }
    },
    openContract() {
      wx.openPrivacyContract({ fail: () => wx.navigateTo({ url: '/pkg-public/privacy/index' }) });
    },
    onAgree() {
      const r = (this as unknown as { _resolve?: Resolver })._resolve;
      r?.({ buttonId: 'privacy-agree-btn', event: 'agree' });
      this.setData({ show: false });
    },
    onDisagree() {
      const r = (this as unknown as { _resolve?: Resolver })._resolve;
      r?.({ event: 'disagree' });
      this.setData({ show: false });
      this.triggerEvent('disagree');
    },
    noop() {},
  },
});
