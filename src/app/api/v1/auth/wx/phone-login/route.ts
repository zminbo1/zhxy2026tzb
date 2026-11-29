import { route, body, clientIp } from "@/server/http";
import { phoneLoginSchema, wxPhoneLogin } from "@/server/miniprogram/auth";

/** FR-MP-101 手机号一键登录：{ loginCode, phoneCode } */
export const POST = route(async (req) => wxPhoneLogin(await body(req, phoneLoginSchema), clientIp(req.headers)));
