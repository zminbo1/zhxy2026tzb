import { route, body, clientIp } from "@/server/http";
import { smsLoginSchema, wxSmsLogin } from "@/server/miniprogram/auth";

/** FR-MP-102 短信验证码登录：{ loginCode, phone, smsCode } */
export const POST = route(async (req) => wxSmsLogin(await body(req, smsLoginSchema), clientIp(req.headers)));
