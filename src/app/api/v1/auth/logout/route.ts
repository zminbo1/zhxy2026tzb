import { NextResponse } from "next/server";
import { route } from "@/server/http";
import { logout, SESSION_COOKIE } from "@/server/auth/session";
import { revokeRefreshToken } from "@/server/miniprogram/auth";

export const POST = route(async (req) => {
  await logout(req.cookies.get(SESSION_COOKIE)?.value);
  // 小程序：同时作废当前刷新令牌
  const data = (await req.json().catch(() => null)) as { refreshToken?: string } | null;
  if (data?.refreshToken) await revokeRefreshToken(data.refreshToken);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
});
