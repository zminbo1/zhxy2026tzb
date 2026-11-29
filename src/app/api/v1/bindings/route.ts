import { route, query } from "@/server/http";
import { listBindings } from "@/server/services/bindings";

export const GET = route(async (req, { actor }) => {
  const { sp, page, pageSize } = query(req);
  return listBindings(
    actor,
    { status: sp.get("status") || undefined, unitId: sp.get("unitId") || undefined, mine: sp.get("mine") === "1", q: sp.get("q") || undefined },
    page,
    pageSize,
  );
});
