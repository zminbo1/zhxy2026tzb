import { route } from "@/server/http";
import { listSettlements } from "@/server/services/settlements";

export const GET = route(async (req, { actor }) => ({
  items: await listSettlements(actor, { clusterId: req.nextUrl.searchParams.get("clusterId") || undefined, status: req.nextUrl.searchParams.get("status") || undefined }),
}));
