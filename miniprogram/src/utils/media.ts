/**
 * 拍照、录像、选图（FR-MP-302）：
 * - 相机录像单段最长 60 秒；相册视频不限时长，单个不超过 500 MB。
 * - 图片长边大于 2560 px 时上传前压缩。
 */
import { ensureScope, isAuthDenied, showPermissionGuide } from './permission';

export interface PickedFile {
  path: string;
  kind: 'image' | 'video' | 'audio';
  size: number;
  name: string;
  durationSec?: number;
  thumbPath?: string;
}

export const VIDEO_MAX_BYTES = 500 * 1024 * 1024;
export const IMAGE_MAX_SIDE = 2560;

function getImageInfo(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => wx.getImageInfo({ src, success: (r) => resolve(r), fail: () => resolve({ width: 0, height: 0 }) }));
}

function fileSize(path: string): number {
  try {
    return (wx.getFileSystemManager().statSync(path) as WechatMiniprogram.Stats).size;
  } catch {
    return 0;
  }
}

/** 长边 > 2560 时压缩到 2560 */
export async function compressIfNeeded(path: string): Promise<string> {
  const info = await getImageInfo(path);
  const long = Math.max(info.width, info.height);
  if (!long || long <= IMAGE_MAX_SIDE) return path;
  const ratio = IMAGE_MAX_SIDE / long;
  return new Promise((resolve) =>
    wx.compressImage({
      src: path,
      quality: 85,
      compressedWidth: Math.round(info.width * ratio),
      compressedHeight: Math.round(info.height * ratio),
      success: (r) => resolve(r.tempFilePath),
      fail: () => resolve(path),
    }),
  );
}

const extOf = (p: string, fallback: string) => {
  const m = /\.([a-z0-9]+)$/i.exec(p);
  return m ? m[1].toLowerCase() : fallback;
};

export async function pickMedia(opts: { source: 'camera' | 'album'; type: 'image' | 'video' | 'mix'; count: number }): Promise<PickedFile[]> {
  if (opts.source === 'camera' && !(await ensureScope('scope.camera'))) return [];
  const mediaType: ('image' | 'video')[] = opts.type === 'mix' ? ['image', 'video'] : [opts.type];
  const res = await new Promise<WechatMiniprogram.ChooseMediaSuccessCallbackResult | null>((resolve) =>
    wx.chooseMedia({
      count: Math.max(1, Math.min(9, opts.count)),
      mediaType,
      sourceType: [opts.source],
      maxDuration: 60,
      sizeType: ['original'],
      camera: 'back',
      success: resolve,
      fail: async (err) => {
        if (isAuthDenied(err)) await showPermissionGuide('scope.camera');
        resolve(null);
      },
    }),
  );
  if (!res) return [];
  const out: PickedFile[] = [];
  for (const f of res.tempFiles) {
    const isVideo = f.fileType === 'video' || (res.type === 'video' && f.fileType !== 'image');
    if (isVideo) {
      if (f.size > VIDEO_MAX_BYTES) {
        wx.showModal({ title: '视频太大了', content: '单个视频不能超过 500 MB，可以分成几段再选。', showCancel: false });
        continue;
      }
      out.push({ path: f.tempFilePath, kind: 'video', size: f.size, name: `video-${Date.now()}.${extOf(f.tempFilePath, 'mp4')}`, durationSec: f.duration, thumbPath: f.thumbTempFilePath });
    } else {
      const p = await compressIfNeeded(f.tempFilePath);
      out.push({ path: p, kind: 'image', size: p === f.tempFilePath ? f.size : fileSize(p) || f.size, name: `photo-${Date.now()}-${out.length}.${extOf(p, 'jpg')}` });
    }
  }
  return out;
}

export function previewImages(urls: string[], current: string) {
  wx.previewImage({ urls, current });
}
