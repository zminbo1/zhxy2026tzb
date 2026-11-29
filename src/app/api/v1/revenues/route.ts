import { route, body, query } from "@/server/http";
import { createRevenue, listRevenues, revenueSchema } from "@/server/services/revenues";

export const GET = route(async (req, { actor }) => {
  const { sp, page, pageSize } = query(req);
  return listRevenues(actor, { clusterId: sp.get("clusterId") || undefined, period: sp.get("period") || undefined }, page, pageSize);
});
export const POST = route(async (req, { actor }) => createRevenue(actor, await body(req, revenueSchema)));
