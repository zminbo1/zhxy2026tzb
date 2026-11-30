import { route, body, clientIp } from "@/server/http";
import { sessionSchema, wxSession } from "@/server/miniprogram/auth";

/** FR-MP-103 静默登录：{ loginCode } → 已绑定返回令牌，否则 { bound: false } */
export const POST = route(async (req) => wxSession(await body(req, sessionSchema), clientIp(req.headers)));
