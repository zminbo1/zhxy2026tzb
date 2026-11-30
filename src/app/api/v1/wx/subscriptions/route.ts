import { z } from "zod";
import { route, body } from "@/server/http";
import { requireActor } from "@/server/auth/actor";
import { addQuota } from "@/server/miniprogram/subscribe";

/** FR-MP-502：上报订阅弹窗结果 { results: { templateKey: accept|reject|ban } } */
export const POST = route(async (req, { actor }) => {
  const a = requireActor(actor);
  const d = await body(req, z.object({ results: z.record(z.string(), z.string()) }));
  return addQuota(a.id, d.results);
});
