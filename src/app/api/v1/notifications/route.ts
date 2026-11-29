import { route, query } from "@/server/http";
import { listNotifications } from "@/server/services/me";

export const GET = route(async (req, { actor }) => {
  const { page, pageSize } = query(req);
  return listNotifications(actor, page, pageSize);
});
