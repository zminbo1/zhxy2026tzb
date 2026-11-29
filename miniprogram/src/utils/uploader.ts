/**
 * 上传（FR-MP-304）：
 * - 文件选定后先复制到小程序用户目录（防止临时文件被清理），传完后删除本地副本。
 * - ≤ 10 MB 一次上传（wx.uploadFile，有进度）；> 10 MB 按 5 MB 分片，本地记录已传分片，断网后从断点继续。
 * - 每个文件单独显示进度，失败可单独重试。
 */
import { API_BASE } from '../config/env';
import type { MpFile } from '../shared/types';
import { getTokens, refreshTokens, request, type ApiError, NETWORK_MESSAGE } from './request';
import { uuid } from './storage';

export const SIMPLE_MAX = 10 * 1024 * 1024;

export type UploadPurpose = 'material' | 'evidence' | 'description' | 'objection';
/** 网站允许的扩展名（与网站 FILE_TYPES 一致） */
export const ALLOWED_EXT = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'mp4', 'mov', 'mp3', 'm4a', 'amr', 'wav', 'pdf'];

export interface UploadItem {
  localId: string;
  purpose: UploadPurpose;
  kind: 'image' | 'video' | 'audio' | 'document';
  name: string;
  size: number;
  durationSec?: number;
  /** 小程序用户目录里的副本；上传完成后删除并清空 */
  localPath: string;
  /** 本地预览用（图片即 localPath，视频为封面） */
  previewPath?: string;
  status: 'pending' | 'uploading' | 'done' | 'failed';
  progress: number;
  error?: string;
  fileId?: string;
  url?: string;
  thumbUrl?: string;
  uploadId?: string;
  chunkSize?: number;
  totalChunks?: number;
  received?: number[];
}

const fs = () => wx.getFileSystemManager();
const PENDING_DIR = () => `${wx.env.USER_DATA_PATH}/pending`;

function ensureDir() {
  try {
    fs().accessSync(PENDING_DIR());
  } catch {
    try {
      fs().mkdirSync(PENDING_DIR(), true);
    } catch {
      /* ignore */
    }
  }
}

/** 复制到用户目录；失败（空间不足等）时退回用临时文件 */
export function persistLocal(tempPath: string, name: string): string {
  ensureDir();
  const ext = /\.[a-z0-9]+$/i.exec(name)?.[0] ?? /\.[a-z0-9]+$/i.exec(tempPath)?.[0] ?? '';
  const target = `${PENDING_DIR()}/${uuid()}${ext}`;
  try {
    fs().copyFileSync(tempPath, target);
    return target;
  } catch (e) {
    console.warn('复制到用户目录失败，使用临时文件', e);
    return tempPath;
  }
}

export function removeLocal(path?: string) {
  if (!path || !path.startsWith(wx.env.USER_DATA_PATH)) return;
  try {
    fs().unlinkSync(path);
  } catch {
    /* ignore */
  }
}

export function localExists(path?: string) {
  if (!path) return false;
  try {
    fs().accessSync(path);
    return true;
  } catch {
    return false;
  }
}

export function newItem(p: { path: string; kind: UploadItem['kind']; size: number; name: string; durationSec?: number; previewPath?: string; purpose: UploadPurpose }): UploadItem {
  const localPath = persistLocal(p.path, p.name);
  const previewPath = p.kind === 'image' ? localPath : p.previewPath ? persistLocal(p.previewPath, 'cover.jpg') : undefined;
  return { localId: uuid(), purpose: p.purpose, kind: p.kind, name: p.name, size: p.size, durationSec: p.durationSec, localPath, previewPath, status: 'pending', progress: 0 };
}

async function token() {
  const t = getTokens();
  if (t && t.accessExpiresAt < Date.now() + 30_000) await refreshTokens();
  return getTokens()?.accessToken ?? '';
}

function simpleUpload(item: UploadItem, onProgress: (p: number) => void): Promise<MpFile> {
  return new Promise(async (resolve, reject) => {
    const doUpload = async (retried: boolean) => {
      const task = wx.uploadFile({
        url: `${API_BASE}/files/uploads/simple`,
        filePath: item.localPath,
        name: 'file',
        header: { Authorization: `Bearer ${await token()}`, 'X-Client': 'miniprogram' },
        formData: { filename: item.name, durationSec: item.durationSec ? String(Math.round(item.durationSec)) : '' },
        timeout: 120000,
        success: async (res) => {
          let data: unknown;
          try {
            data = JSON.parse(res.data);
          } catch {
            data = null;
          }
          if (res.statusCode === 200) return resolve(data as MpFile);
          if (res.statusCode === 401 && !retried && (await refreshTokens())) return doUpload(true);
          const err = data as { code?: string; message?: string } | null;
          reject({ status: res.statusCode, code: err?.code ?? 'upload_failed', message: err?.message ?? '上传失败' } as ApiError);
        },
        fail: () => reject({ status: 0, code: 'network', message: NETWORK_MESSAGE, network: true } as ApiError),
      });
      task.onProgressUpdate((r) => onProgress(r.progress));
    };
    doUpload(false);
  });
}

function readChunk(path: string, position: number, length: number): ArrayBuffer {
  return fs().readFileSync(path, undefined, position, length) as ArrayBuffer;
}

/**
 * 上传一个文件；onUpdate 每次进度或断点变化都会调用（页面据此刷新并保存草稿）。
 * 成功返回带 fileId 的新对象；失败抛 ApiError（item.status 已置为 failed）。
 */
export async function uploadItem(item: UploadItem, onUpdate: (patch: Partial<UploadItem>) => void): Promise<UploadItem> {
  if (item.status === 'done' && item.fileId) return item;
  let cur: UploadItem = { ...item, status: 'uploading', error: undefined };
  const update = (patch: Partial<UploadItem>) => {
    cur = { ...cur, ...patch };
    onUpdate(patch);
  };
  update({ status: 'uploading', error: undefined });
  try {
    if (!localExists(cur.localPath)) throw { status: 0, code: 'local_missing', message: '本地文件找不到了，请删掉重新选' } as ApiError;
    let fileId: string;
    let thumbUrl: string | undefined;
    let url: string | undefined;
    if (cur.size <= SIMPLE_MAX) {
      const info = await simpleUpload(cur, (p) => update({ progress: p }));
      fileId = info.id;
      thumbUrl = info.thumbUrl ?? undefined;
      url = info.url ?? undefined;
    } else {
      // 网站分片接口：每片 5 MB，分片序号从 1 开始；服务端记录已收到的分片，可断点续传
      let doneId: string | null = null;
      if (cur.uploadId) {
        try {
          const st = await request<{ receivedParts: number[]; partSize: number; totalParts: number; status: string; fileId: string | null }>(`/files/uploads/${cur.uploadId}`);
          if (st.status === 'aborted') update({ uploadId: undefined, received: [] });
          else {
            update({ received: st.receivedParts, chunkSize: st.partSize, totalChunks: st.totalParts });
            doneId = st.fileId;
          }
        } catch (e) {
          if ((e as ApiError).status === 404) update({ uploadId: undefined, received: [] });
          else throw e;
        }
      }
      if (!cur.uploadId) {
        const init = await request<{ id: string; partSize: number; totalParts: number }>('/files/uploads', { method: 'POST', data: { filename: cur.name, size: cur.size } });
        update({ uploadId: init.id, chunkSize: init.partSize, totalChunks: init.totalParts, received: [] });
      }
      if (!doneId) {
        const partSize = cur.chunkSize!;
        const total = cur.totalChunks!;
        for (let n = 1; n <= total; n++) {
          if (cur.received?.includes(n)) continue;
          const start = (n - 1) * partSize;
          const len = Math.min(partSize, cur.size - start);
          const buf = readChunk(cur.localPath, start, len);
          const r = await request<{ receivedParts: number[] }>(`/files/uploads/${cur.uploadId}/parts/${n}`, {
            method: 'PUT',
            data: buf,
            header: { 'content-type': 'application/octet-stream' },
            timeout: 60000,
          });
          update({ received: r.receivedParts, progress: Math.floor((r.receivedParts.length / total) * 99) });
        }
        doneId = (await request<{ id: string }>(`/files/uploads/${cur.uploadId}/complete`, { method: 'POST' })).id;
      }
      fileId = doneId;
    }
    // 图片在拿到缩略图地址前保留本地预览，其他文件传完即删本地副本
    if (!(cur.kind === 'image' && cur.size > SIMPLE_MAX)) removeLocal(cur.localPath);
    update({ status: 'done', progress: 100, fileId, url, thumbUrl, localPath: cur.kind === 'image' && !thumbUrl ? cur.localPath : '' });
    return cur;
  } catch (e) {
    const err = e as ApiError;
    update({ status: 'failed', error: err.message ?? '上传失败' });
    throw err;
  }
}
