import { route } from "@/server/http";
import { getUploadStatus } from "@/server/services/files";

export const GET = route<{ id: string }>(async (_req, { actor, params }) => getUploadStatus(actor, params.id));
