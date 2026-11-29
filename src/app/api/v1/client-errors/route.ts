import { z } from "zod";
import { route, body, clientIp } from "@/server/http";
import { rateLimit } from "@/server/auth/rate-limit";

/** NFR-MP-13：小程序前端错误上报到后端日志 */
export const POST = route(async (req, { actor }) => {
  rateLimit(`client-err:${clientIp(req.headers) ?? "unknown"}`, 60, 10 * 60 * 1000);
  const d = await body(req, z.object({ page: z.string().max(200).optional(), message: z.string().max(2000).optional(), version: z.string().max(40).optional() }));
  console.warn("[miniprogram] client error", JSON.stringify({ userId: actor?.id ?? null, ...d }));
  return { ok: true };
});
