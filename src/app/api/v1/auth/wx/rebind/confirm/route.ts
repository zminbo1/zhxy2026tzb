import { z } from "zod";
import { route, body, clientIp } from "@/server/http";
import { confirmRebind } from "@/server/miniprogram/auth";

/** 小程序 SRS 3.2：确认把当前微信改绑到新手机号 */
export const POST = route(async (req) => {
  const d = await body(req, z.object({ rebindTicket: z.string().min(1) }));
  return confirmRebind(d.rebindTicket, clientIp(req.headers));
});
