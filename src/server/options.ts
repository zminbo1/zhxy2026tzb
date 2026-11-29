import { prisma } from "./db";
import { clusterFilter, hasRole, type Actor } from "./auth/actor";

export async function operatorClusters(a: Actor) {
  if (!hasRole(a, "operator", "admin")) return [];
  const cf = hasRole(a, "admin") ? undefined : clusterFilter(a, "operator");
  return prisma.cluster.findMany({ where: cf ? { id: cf } : {}, orderBy: { sortOrder: "asc" } });
}

/** 可用于登记使用 / 关联收益的生效确权记录 */
export async function activeBindingOptions(clusterIds?: string[]) {
  const bs = await prisma.binding.findMany({
    where: { status: "active", ...(clusterIds ? { shares: { some: { unit: { clusterId: { in: clusterIds } } } } } : {}) },
    include: { element: true, shares: { include: { unit: true } } },
    orderBy: { code: "asc" },
  });
  return bs.map((b) => ({ id: b.id, code: b.code!, title: b.element.title, units: b.shares.map((s) => s.unit.name).join("、"), confirmedAt: b.confirmedAt?.toISOString() ?? null }));
}
