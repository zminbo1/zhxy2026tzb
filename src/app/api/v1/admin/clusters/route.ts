import { route, body } from "@/server/http";
import { requireRole } from "@/server/auth/actor";
import { clusterSchema, upsertCluster } from "@/server/services/admin";
import { prisma } from "@/server/db";

export const GET = route(async (_req, { actor }) => {
  requireRole(actor, "admin");
  return { items: await prisma.cluster.findMany({ orderBy: { sortOrder: "asc" }, include: { units: { orderBy: { sortOrder: "asc" } } } }) };
});
export const POST = route(async (req, { actor }) => upsertCluster(actor, null, await body(req, clusterSchema)));
