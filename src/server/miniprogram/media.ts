/**
 * 小程序用的文件访问地址。小程序的 <image>/<video>/<audio> 不能带请求头，
 * 所以非公开文件一律用带签名、有时效的地址；签名地址只发给有权限查看的人（FR-MP-904）。
 * 被机器检测判为风险的文件在审核页打码：不返回地址（FR-MP-902）。
 */
import type { File } from "@prisma/client";
import { getStorage, signFileUrl } from "../storage";
import { appBaseUrl } from "../url";

export interface MpFile {
  id: string;
  name: string;
  mime: string;
  kind: "image" | "video" | "audio" | "document";
  size: number;
  durationSec: number | null;
  url: string | null;
  thumbUrl: string | null;
  previewUrl: string | null;
  secResult: string | null;
  masked: boolean;
  purpose: string | null;
}

export const kindOfMime = (mime: string): MpFile["kind"] =>
  mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "audio" : "document";

/** 过期时间向上取整到 6 小时边界，同一时段内地址稳定，便于小程序缓存图片 */
function blockExp() {
  const block = 6 * 3600;
  return (Math.ceil(Date.now() / 1000 / block) + 1) * block;
}

export async function mpFile(f: File, opts: { ttlSec?: number } = {}): Promise<MpFile> {
  const kind = kindOfMime(f.mime);
  const masked = f.secResult === "risky";
  const base = appBaseUrl();
  let url: string | null = null;
  let thumbUrl: string | null = null;
  let previewUrl: string | null = null;
  if (!masked) {
    const exp = opts.ttlSec ? Math.floor(Date.now() / 1000) + opts.ttlSec : blockExp();
    const direct = process.env.STORAGE_DRIVER === "s3" ? await getStorage().presignedUrl(f.storageKey, exp - Math.floor(Date.now() / 1000), f.originalName, f.mime) : null;
    url = direct ?? `${base}${signFileUrl(f.id, "original", 0, exp)}&inline=1`;
    if (f.thumbKey) {
      if (f.isPublicPreview) {
        thumbUrl = `${base}/api/v1/files/${f.id}/thumb`;
        previewUrl = `${base}/api/v1/files/${f.id}/thumb?size=preview`;
      } else {
        thumbUrl = `${base}${signFileUrl(f.id, "thumb", 0, exp)}`;
        previewUrl = `${base}${signFileUrl(f.id, "preview", 0, exp)}`;
      }
    }
  }
  return {
    id: f.id,
    name: f.originalName,
    mime: f.mime,
    kind,
    size: f.size,
    durationSec: f.durationSec ?? null,
    url,
    thumbUrl,
    previewUrl,
    secResult: f.secResult ?? null,
    masked,
    purpose: f.purpose ?? null,
  };
}

/** 公开预览图（元素预览、已入库素材缩略图）地址，无需签名 */
export function publicThumbUrl(fileId: string | null | undefined, size: "thumb" | "preview" = "thumb") {
  if (!fileId) return null;
  return `${appBaseUrl()}/api/v1/files/${fileId}/thumb${size === "preview" ? "?size=preview" : ""}`;
}
