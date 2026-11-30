import { route, isMiniprogram } from "@/server/http";
import { submitMaterial } from "@/server/services/materials";

export const POST = route<{ id: string }>(async (req, { actor, params }) =>
  submitMaterial(actor, params.id, { channel: isMiniprogram(req) ? "miniprogram" : "web" }),
);
