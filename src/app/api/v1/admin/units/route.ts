import { route, body } from "@/server/http";
import { requireRole } from "@/server/auth/actor";
import { unitSchema, upsertUnit } from "@/server/services/admin";
import { prisma } from "@/server/db";

export const GET = route(async (_req, { actor }) => {
  requireRole(actor, "admin");
  return { items: await prisma.unit.findMany({ orderBy: [{ clusterId: "asc" }, { sortOrder: "asc" }], include: { cluster: true } }) };
});
export const POST = route(async (req, { actor }) => upsertUnit(actor, null, await body(req, unitSchema)));
