import { z } from "zod";
import { route, body } from "@/server/http";
import { createUpload } from "@/server/services/files";

export const POST = route(async (req, { actor }) => {
  const d = await body(req, z.object({ filename: z.string().min(1).max(200), size: z.number().int() }));
  return createUpload(actor, d);
});
