import { route, query } from "@/server/http";
import { searchUsers } from "@/server/services/admin";
import { maskPhone } from "@/lib/format";

export const GET = route(async (req, { actor }) => {
  const { sp, page, pageSize } = query(req);
  const r = await searchUsers(actor, sp.get("q") ?? "", page, pageSize);
  return { ...r, items: r.items.map((u) => ({ ...u, phone: maskPhone(u.phone) })) };
});
