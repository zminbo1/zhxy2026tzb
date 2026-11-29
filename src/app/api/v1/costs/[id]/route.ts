import { route, body } from "@/server/http";
import { costSchema, deleteCost, updateCost } from "@/server/services/revenues";

export const PATCH = route<{ id: string }>(async (req, { actor, params }) => updateCost(actor, params.id, await body(req, costSchema)));
export const DELETE = route<{ id: string }>(async (_req, { actor, params }) => {
  await deleteCost(actor, params.id);
  return { ok: true };
});
