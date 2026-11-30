import { z } from "zod";
import { route, body, clientIp } from "@/server/http";
import { refreshTokens } from "@/server/miniprogram/auth";

/** 小程序：{ refreshToken } → 新的访问令牌和刷新令牌（旧刷新令牌作废） */
export const POST = route(async (req) => {
  const d = await body(req, z.object({ refreshToken: z.string().min(1) }));
  return { tokens: await refreshTokens(d.refreshToken, clientIp(req.headers)) };
});
