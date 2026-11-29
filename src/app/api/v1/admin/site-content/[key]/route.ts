import { z } from "zod";
import { route, body } from "@/server/http";
import { updateSiteContent } from "@/server/services/admin";
import { badRequest } from "@/server/errors";

export const PUT = route<{ key: string }>(async (req, { actor, params }) => {
  if (!["about", "privacy"].includes(params.key)) throw badRequest("KEY_INVALID", "不支持的内容");
  return updateSiteContent(actor, params.key, await body(req, z.object({ title: z.string(), contentMarkdown: z.string() })));
});
