import { NextResponse } from "next/server";
import { z } from "zod";
import { route, body, clientIp } from "@/server/http";
import { cookieSecure, login, SESSION_COOKIE } from "@/server/auth/session";

export const POST = route(async (req) => {
  const d = await body(req, z.object({ phone: z.string(), code: z.string() }));
  const r = await login(d.phone, d.code, clientIp(req.headers));
  const res = NextResponse.json({
    user: { id: r.user.id, realName: r.user.realName, largeFont: r.user.largeFont, roles: r.user.roles.map((x) => x.role) },
    isNew: r.isNew,
    needsProfile: r.needsProfile,
  });
  res.cookies.set(SESSION_COOKIE, r.token, {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: "lax",
    path: "/",
    expires: r.expiresAt,
  });
  return res;
});
