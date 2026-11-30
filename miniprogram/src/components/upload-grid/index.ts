/**
 * 文件列表：每个文件显示上传进度；失败可单独重试；可删除；点击图片全屏预览。
 * items 为 utils/uploader 的 UploadItem 数组。
 */
import { formatDuration, formatSize } from '../../utils/format';

interface Item {
  localId: string;
  kind: string;
  status: string;
  progress: number;
  previewPath?: string;
  thumbUrl?: string;
  url?: string;
  localPath?: string;
  durationSec?: number;
  size: number;
  name: string;
  error?: string;
}

Component({
  properties: {
    items: { type: Array, value: [] as Item[] },
    editable: { type: Boolean, value: true },
  },
  data: { view: [] as (Item & { src: string; play: string; meta: string })[] },
  observers: {
    items(items: Item[]) {
      this.setData({
        view: (items || []).map((i) => ({
          ...i,
          src: i.status === 'done' && i.thumbUrl ? i.thumbUrl : i.previewPath || '',
          play: i.status === 'done' && i.url ? i.url : i.localPath || '',
          meta: `${i.durationSec ? formatDuration(i.durationSec) + ' · ' : ''}${formatSize(i.size)}`,
        })),
      });
    },
  },
  methods: {
    preview(e: WechatMiniprogram.TouchEvent) {
      const id = e.currentTarget.dataset.id as string;
      const imgs = this.data.view.filter((v) => v.kind === 'image');
      const urls = imgs.map((v) => (v.status === 'done' && v.url ? v.url : v.previewPath || v.src)).filter(Boolean);
      const cur = imgs.find((v) => v.localId === id);
      if (cur) wx.previewImage({ urls, current: cur.status === 'done' && cur.url ? cur.url : cur.previewPath || cur.src });
    },
    playVideo(e: WechatMiniprogram.TouchEvent) {
      const id = e.currentTarget.dataset.id as string;
      const v = this.data.view.find((x) => x.localId === id);
      if (v?.play) wx.previewMedia({ sources: [{ url: v.play, type: 'video' }] });
    },
    retry(e: WechatMiniprogram.TouchEvent) {
      this.triggerEvent('retry', { localId: e.currentTarget.dataset.id });
    },
    remove(e: WechatMiniprogram.TouchEvent) {
      const id = e.currentTarget.dataset.id;
      wx.showModal({ title: '删除这个文件？', confirmText: '删除', confirmColor: '#B42318', success: (r) => r.confirm && this.triggerEvent('remove', { localId: id }) });
    },
  },
});
