import { route } from "@/server/http";
import { requireRole } from "@/server/auth/actor";
import { prisma } from "@/server/db";
import { audit } from "@/server/audit";
import { seedBase } from "@/server/seed";

/** FR-406 导入页：导入（或补齐）种子数据与历史台账，可重复执行 */
export const POST = route(async (_req, { actor }) => {
  const a = requireRole(actor, "admin");
  const logs: string[] = [];
  await seedBase(prisma, (m) => logs.push(m));
  await audit(prisma, { actorId: a.id, action: "data.import", entityType: "System", entityId: "seed", after: logs, ip: a.ip });
  return { logs };
});
