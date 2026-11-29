import { route } from "@/server/http";
import { canReadOriginal, getFileOrThrow } from "@/server/services/files";
import { forbidden, notFound } from "@/server/errors";
import { getStorage } from "@/server/storage";

/** 缩略图 / 低清预览：公开预览文件对所有人开放，其余按原始文件权限 */
export const GET = route<{ id: string }>(async (req, { actor, params }) => {
  const f = await getFileOrThrow(params.id);
  const variant = req.nextUrl.searchParams.get("size") === "preview" ? "preview" : "thumb";
  const key = variant === "preview" ? (f.previewKey ?? f.thumbKey) : f.thumbKey;
  if (!key) throw notFound("该文件没有预览图");
  if (!f.isPublicPreview && !(await canReadOriginal(actor, f.id))) throw forbidden();
  const buf = await getStorage().getBuffer(key);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": f.isPublicPreview ? "public, max-age=604800" : "private, max-age=600",
    },
  });
});
