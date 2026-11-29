import { route, body, clientIp } from "@/server/http";
import { sendSmsCode } from "@/server/auth/session";
import { z } from "zod";

export const POST = route(async (req) => {
  const d = await body(req, z.object({ phone: z.string() }));
  return sendSmsCode(d.phone, clientIp(req.headers));
});
