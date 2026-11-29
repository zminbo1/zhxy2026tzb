import { route } from "@/server/http";
import { requireRole } from "@/server/auth/actor";
import { prisma } from "@/server/db";

// 字典维护（FR-904）为 P1；第一版只读
export const GET = route(async (_req, { actor }) => {
  requireRole(actor, "admin");
  return { items: await prisma.dictionary.findMany({ orderBy: [{ group: "asc" }, { sortOrder: "asc" }] }) };
});
