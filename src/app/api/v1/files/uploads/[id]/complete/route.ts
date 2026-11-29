import { route } from "@/server/http";
import { completeUpload } from "@/server/services/files";

export const POST = route<{ id: string }>(async (_req, { actor, params }) => {
  const f = await completeUpload(actor, params.id);
  return { id: f.id, originalName: f.originalName, mime: f.mime, size: f.size, sha256: f.sha256, hasThumb: !!f.thumbKey };
});
