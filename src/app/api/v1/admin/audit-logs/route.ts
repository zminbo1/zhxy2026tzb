import { route, query } from "@/server/http";
import { listAuditLogs } from "@/server/services/admin";

export const GET = route(async (req, { actor }) => {
  const { sp, page } = query(req);
  return listAuditLogs(
    actor,
    { actorId: sp.get("actorId") ?? undefined, entityType: sp.get("entityType") ?? undefined, action: sp.get("action") ?? undefined, from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined },
    page,
    50,
  );
});
