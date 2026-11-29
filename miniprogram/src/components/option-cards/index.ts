/** 大卡片点选（少打字）：每个选项一句大白话解释 */
Component({
  properties: {
    options: { type: Array, value: [] as { key: string; label: string; hint: string }[] },
    value: { type: String, value: '' },
    columns: { type: Number, value: 1 },
  },
  methods: {
    pick(e: WechatMiniprogram.TouchEvent) {
      const key = e.currentTarget.dataset.key as string;
      this.triggerEvent('change', { value: key });
    },
  },
});
