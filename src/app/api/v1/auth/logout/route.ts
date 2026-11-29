import { NextResponse } from "next/server";
import { route } from "@/server/http";
import { logout, SESSION_COOKIE } from "@/server/auth/session";

export const POST = route(async (req) => {
  await logout(req.cookies.get(SESSION_COOKIE)?.value);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
});
