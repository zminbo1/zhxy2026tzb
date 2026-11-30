import { route } from "@/server/http";
import { canReadOriginal, getFileOrThrow } from "@/server/services/files";
import { forbidden } from "@/server/errors";
import { getStorage, signFileUrl } from "@/server/storage";
import { hasRole } from "@/server/auth/actor";

/** 原始文件的短时效签名地址（10 分钟） */
export const GET = route<{ id: string }>(async (_req, { actor, params }) => {
  const f = await getFileOrThrow(params.id);
  if (!(await canReadOriginal(actor, f.id))) throw forbidden("无权查看原始文件");
  if (f.secResult === "risky" && !hasRole(actor, "admin")) throw forbidden("该文件被判为风险，已打码");
  const direct = await getStorage().presignedUrl(f.storageKey, 600, f.originalName, f.mime);
  return { url: direct ?? signFileUrl(f.id, "original", 600), expiresIn: 600 };
});
