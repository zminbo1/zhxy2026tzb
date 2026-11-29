import { route } from "@/server/http";
import { listObjections } from "@/server/services/settlements";

export const GET = route(async (req, { actor }) => ({
  items: await listObjections(actor, { status: req.nextUrl.searchParams.get("status") || undefined, settlementId: req.nextUrl.searchParams.get("settlementId") || undefined }),
}));
