import { route, body, query } from "@/server/http";
import { costSchema, createCost, listCosts } from "@/server/services/revenues";

export const GET = route(async (req, { actor }) => {
  const { sp, page, pageSize } = query(req);
  return listCosts(actor, { clusterId: sp.get("clusterId") || undefined, period: sp.get("period") || undefined }, page, pageSize);
});
export const POST = route(async (req, { actor }) => createCost(actor, await body(req, costSchema)));
