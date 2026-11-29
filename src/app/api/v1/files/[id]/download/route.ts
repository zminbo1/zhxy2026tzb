import { route } from "@/server/http";
import { getFileOrThrow } from "@/server/services/files";
import { forbidden } from "@/server/errors";
import { getStorage, verifyFileSig } from "@/server/storage";

export const GET = route<{ id: string }>(async (req, { params }) => {
  const sp = req.nextUrl.searchParams;
  if (!verifyFileSig(params.id, "original", sp.get("exp"), sp.get("sig"))) throw forbidden("链接已过期或无效");
  const f = await getFileOrThrow(params.id);
  const { stream, size } = await getStorage().getStream(f.storageKey);
  const inline = sp.get("inline") === "1";
  return new Response(stream, {
    headers: {
      "Content-Type": f.mime,
      ...(size ? { "Content-Length": String(size) } : {}),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.originalName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
