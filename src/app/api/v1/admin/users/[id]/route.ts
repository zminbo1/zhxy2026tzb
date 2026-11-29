import { z } from "zod";
import { route, body } from "@/server/http";
import { setUserStatus } from "@/server/services/admin";

export const PATCH = route<{ id: string }>(async (req, { actor, params }) => {
  const d = await body(req, z.object({ disabled: z.boolean() }));
  await setUserStatus(actor, params.id, d.disabled);
  return { ok: true };
});
