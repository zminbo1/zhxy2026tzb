import { NextResponse } from "next/server";
import { route } from "@/server/http";
import { requireActor } from "@/server/auth/actor";
import { anonymizeUser } from "@/server/services/admin";
import { SESSION_COOKIE } from "@/server/auth/session";

export const POST = route(async (_req, { actor }) => {
  const a = requireActor(actor);
  await anonymizeUser(a, a.id);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
});
