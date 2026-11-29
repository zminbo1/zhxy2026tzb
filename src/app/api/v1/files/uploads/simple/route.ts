import { route } from "@/server/http";
import { badRequest } from "@/server/errors";
import { simpleUpload } from "@/server/services/files";
import { mpFile } from "@/server/miniprogram/media";

/** 小程序：≤ 10 MB 文件单次上传（multipart，字段 file；可带 filename、durationSec） */
export const POST = route(async (req, { actor }) => {
  const len = parseInt(req.headers.get("content-length") ?? "0", 10);
  if (len > 11 * 1024 * 1024) throw badRequest("FILE_TOO_LARGE", "超过 10 MB 的文件请用分片上传");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !file || typeof file === "string") throw badRequest("NO_FILE", "没有收到文件");
  const filename = String(form.get("filename") || file.name || "file");
  const dur = Number(form.get("durationSec"));
  const f = await simpleUpload(actor, { filename, data: Buffer.from(await file.arrayBuffer()), durationSec: Number.isFinite(dur) && dur > 0 ? Math.round(dur) : null });
  return mpFile(f);
});
