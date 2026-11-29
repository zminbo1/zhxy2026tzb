import { route, body } from "@/server/http";
import { deleteUnit, unitSchema, upsertUnit } from "@/server/services/admin";

export const PATCH = route<{ id: string }>(async (req, { actor, params }) => upsertUnit(actor, params.id, await body(req, unitSchema)));
export const DELETE = route<{ id: string }>(async (_req, { actor, params }) => {
  await deleteUnit(actor, params.id);
  return { ok: true };
});
