import { route, body } from "@/server/http";
import { deleteRevenue, getRevenue, revenueSchema, updateRevenue } from "@/server/services/revenues";

export const GET = route<{ id: string }>(async (_req, { actor, params }) => getRevenue(actor, params.id));
export const PATCH = route<{ id: string }>(async (req, { actor, params }) => updateRevenue(actor, params.id, await body(req, revenueSchema)));
export const DELETE = route<{ id: string }>(async (_req, { actor, params }) => {
  await deleteRevenue(actor, params.id);
  return { ok: true };
});
