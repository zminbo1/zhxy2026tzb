/** 隐私政策（内容来自网站，与网站同一份 Markdown） */
import { markdownToParas, type Para } from '../../utils/markdown';
import { applyFont, fontData } from '../../utils/page';
import { get } from '../../utils/request';

Page({
  data: { ...fontData(), title: '', version: '', paras: [] as Para[], netError: false, zoom: false },
  onLoad() {
    this.load();
  },
  onShow() {
    applyFont(this);
  },
  async load() {
    this.setData({ netError: false });
    try {
      const c = await get<{ title: string; contentMarkdown: string; version?: string }>('/public/content/privacy');
      this.setData({ title: c.title, version: c.version ?? '', paras: markdownToParas(c.contentMarkdown) });
    } catch {
      this.setData({ netError: true });
    }
  },
  // 协议全文可放大阅读（MP-F3.5）
  toggleZoom() {
    this.setData({ zoom: !this.data.zoom });
  },
});
