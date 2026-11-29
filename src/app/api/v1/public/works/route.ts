import { route } from "@/server/http";
import { listPublicWorks } from "@/server/services/public";

export const GET = route(async (req) => {
  const sp = req.nextUrl.searchParams;
  return { items: await listPublicWorks({ unitId: sp.get("unitId") ?? undefined, kind: sp.get("kind") ?? undefined }) };
});
