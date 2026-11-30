import { API_BASE } from '../config/env';

/** 公开预览图（元素预览、已入库素材缩略图）；未公开的文件后端会返回 403 */
export function publicThumb(fileId: string | null | undefined, size: 'thumb' | 'preview' = 'thumb') {
  if (!fileId) return '';
  return `${API_BASE}/files/${fileId}/thumb${size === 'preview' ? '?size=preview' : ''}`;
}
