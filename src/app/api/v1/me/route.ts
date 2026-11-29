import { route, body } from "@/server/http";
import { getMe, mePatchSchema, patchMe } from "@/server/services/me";

export const dynamic = "force-dynamic";
export const GET = route(async (_req, { actor }) => ({ user: await getMe(actor) }));
export const PATCH = route(async (req, { actor }) => {
  await patchMe(actor, await body(req, mePatchSchema));
  return { user: await getMe(actor) };
});
