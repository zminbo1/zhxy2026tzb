/** 网络错误占位（NFR-MP-07）：“网络不太好，点此重试”，不白屏 */
Component({
  properties: { message: { type: String, value: '网络不太好，点此重试' } },
  methods: {
    retry() {
      this.triggerEvent('retry');
    },
  },
});
