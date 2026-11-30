import { route } from "@/server/http";
import { getFileOrThrow } from "@/server/services/files";
import { forbidden, notFound } from "@/server/errors";
import { getStorage, verifyFileSig } from "@/server/storage";

/**
 * 应用代理下载（带短时效签名）。variant：original 原始文件 / thumb 缩略图 / preview 低清预览。
 * 支持 Range（小程序里视频、录音拖动播放需要）。
 */
export const GET = route<{ id: string }>(async (req, { params }) => {
  const sp = req.nextUrl.searchParams;
  const variant = sp.get("variant") === "thumb" ? "thumb" : sp.get("variant") === "preview" ? "preview" : "original";
  if (!verifyFileSig(params.id, variant, sp.get("exp"), sp.get("sig"))) throw forbidden("链接已过期或无效");
  const f = await getFileOrThrow(params.id);
  if (variant !== "original") {
    const key = variant === "preview" ? (f.previewKey ?? f.thumbKey) : f.thumbKey;
    if (!key) throw notFound("该文件没有预览图");
    const buf = await getStorage().getBuffer(key);
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
  }
  const storage = getStorage();
  const inline = sp.get("inline") === "1";
  const baseHeaders: Record<string, string> = {
    "Content-Type": f.mime,
    "Accept-Ranges": "bytes",
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.originalName)}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const range = req.headers.get("range");
  const m = range ? /bytes=(\d*)-(\d*)/.exec(range) : null;
  if (m && process.env.STORAGE_DRIVER !== "s3") {
    const size = f.size;
    let start = m[1] ? parseInt(m[1], 10) : 0;
    let end = m[2] ? parseInt(m[2], 10) : size - 1;
    if (!m[1] && m[2]) {
      start = Math.max(0, size - parseInt(m[2], 10));
      end = size - 1;
    }
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    end = Math.min(end, size - 1);
    const { stream } = await storage.getStream(f.storageKey, { start, end });
    return new Response(stream, { status: 206, headers: { ...baseHeaders, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  const { stream, size } = await storage.getStream(f.storageKey);
  return new Response(stream, { headers: { ...baseHeaders, ...(size ? { "Content-Length": String(size) } : {}) } });
});
