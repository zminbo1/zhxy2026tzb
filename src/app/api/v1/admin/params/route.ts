import { route, body } from "@/server/http";
import { requireRole } from "@/server/auth/actor";
import { createParams, paramsSchema } from "@/server/services/admin";
import { prisma } from "@/server/db";

export const GET = route(async (_req, { actor }) => {
  requireRole(actor, "admin");
  return { items: await prisma.distributionParams.findMany({ include: { cluster: true }, orderBy: [{ clusterId: "asc" }, { effectiveFrom: "desc" }] }) };
});
export const POST = route(async (req, { actor }) => createParams(actor, await body(req, paramsSchema)));
