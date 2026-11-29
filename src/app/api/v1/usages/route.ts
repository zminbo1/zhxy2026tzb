import { route, body, query } from "@/server/http";
import { createUsage, listUsages, usageSchema } from "@/server/services/revenues";

export const GET = route(async (req, { actor }) => {
  const { sp, page, pageSize } = query(req);
  return listUsages(actor, { bindingId: sp.get("bindingId") || undefined, revenueId: sp.get("revenueId") || undefined }, page, pageSize);
});
export const POST = route(async (req, { actor }) => createUsage(actor, await body(req, usageSchema)));
