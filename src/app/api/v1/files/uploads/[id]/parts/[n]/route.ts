import { route } from "@/server/http";
import { putPart } from "@/server/services/files";
import { badRequest } from "@/server/errors";

export const PUT = route<{ id: string; n: string }>(async (req, { actor, params }) => {
  const n = parseInt(params.n, 10);
  const len = parseInt(req.headers.get("content-length") ?? "0", 10);
  if (len > 6 * 1024 * 1024) throw badRequest("PART_TOO_LARGE", "分片过大");
  const buf = Buffer.from(await req.arrayBuffer());
  return putPart(actor, params.id, n, buf);
});
