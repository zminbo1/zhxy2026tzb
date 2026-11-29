// 公开前台查询（M1）：所有返回值都不包含手机号（AC-06），署名按 BR-102 处理
import { prisma } from "../db";
import { attributionText } from "@/lib/attribution";
import type { SettlementTotalsJson } from "./settlements";
import { PUBLIC_STATUSES } from "./settlements";

const publicUserSelect = { realName: true, alias: true } as const;

export async function getClusters() {
  return prisma.cluster.findMany({ orderBy: { sortOrder: "asc" } });
}

export async function getCluster(slug: string) {
  return prisma.cluster.findUnique({ where: { slug } });
}

export async function getDefaultCluster() {
  const slug = process.env.DEFAULT_CLUSTER_SLUG ?? "jingtou";
  return (await prisma.cluster.findUnique({ where: { slug } })) ?? (await prisma.cluster.findFirst({ orderBy: { sortOrder: "asc" } }));
}

export async function listPublicUnits(clusterId?: string) {
  const units = await prisma.unit.findMany({
    where: { enabled: true, ...(clusterId ? { clusterId } : {}) },
    include: { cluster: true, _count: { select: { bindingShares: { where: { binding: { status: "active" } } }, materials: { where: { status: "in_library" } } } } },
    orderBy: [{ cluster: { sortOrder: "asc" } }, { sortOrder: "asc" }],
  });
  return units;
}

export async function getPublicUnit(slug: string) {
  const unit = await prisma.unit.findUnique({ where: { slug }, include: { cluster: true } });
  if (!unit || !unit.enabled) return null;
  const materials = await prisma.material.findMany({
    where: { unitId: unit.id, status: "in_library" },
    include: { unit: true, contributors: { include: { user: { select: publicUserSelect }, communityUnit: true } } },
    orderBy: { lockedAt: "desc" },
  });
  const files = await prisma.file.findMany({
    where: { ownerType: "material", ownerId: { in: materials.map((m) => m.id) }, isPublicPreview: true, thumbKey: { not: null } },
    orderBy: { sortOrder: "asc" },
  });
  const bindings = await listPublicWorks({ unitId: unit.id, status: "active" });
  return {
    unit,
    materials: materials.map((m) => ({
      id: m.id,
      code: m.code,
      title: m.title,
      type: m.type,
      description: m.description,
      licenseLevel: m.licenseLevel,
      license: m.license,
      isPublicSymbol: m.isPublicSymbol,
      attribution: attributionText(m),
      thumbFileId: files.find((f) => f.ownerId === m.id)?.id ?? null,
    })),
    bindings,
  };
}

export async function listPublicWorks(f: { unitId?: string; kind?: string; status?: "active" | "disabled"; take?: number } = {}) {
  const bindings = await prisma.binding.findMany({
    where: {
      status: f.status ? f.status : { in: ["active", "disabled"] },
      code: { not: null },
      ...(f.unitId ? { shares: { some: { unitId: f.unitId } } } : {}),
      ...(f.kind ? { element: { kind: f.kind } } : {}),
    },
    include: { element: true, shares: { include: { unit: true } } },
    orderBy: [{ confirmedAt: "desc" }, { code: "desc" }],
    take: f.take,
  });
  const previews = await prisma.file.findMany({
    where: { ownerType: "element", ownerId: { in: bindings.map((b) => b.elementId) }, purpose: "preview", isPublicPreview: true },
    orderBy: { sortOrder: "asc" },
  });
  return bindings.map((b) => ({
    id: b.id,
    code: b.code!,
    status: b.status,
    title: b.element.title,
    kind: b.element.kind,
    confirmedAt: b.confirmedAt,
    disabledAt: b.disabledAt,
    isCrossUnit: b.isCrossUnit,
    units: b.shares.map((s) => ({ name: s.unit.name, slug: s.unit.slug, sharePercent: s.sharePercent })),
    previewFileId: previews.find((p) => p.ownerId === b.elementId)?.id ?? null,
    externalUrl: b.element.externalUrl,
  }));
}

/** FR-103 溯源：编号不区分大小写 */
export async function getTrace(codeRaw: string) {
  const code = decodeURIComponent(codeRaw).trim().toUpperCase();
  if (!/^BD-\d{3,}$/.test(code)) return null;
  const b = await prisma.binding.findUnique({
    where: { code },
    include: {
      element: {
        include: {
          sources: {
            include: { material: { include: { unit: true, contributors: { include: { user: { select: publicUserSelect }, communityUnit: true }, orderBy: { id: "asc" } } } } },
          },
        },
      },
      shares: { include: { unit: { include: { cluster: true } } } },
    },
  });
  if (!b || (b.status !== "active" && b.status !== "disabled")) return null;
  const previews = await prisma.file.findMany({
    where: { ownerType: "element", ownerId: b.elementId, purpose: "preview", isPublicPreview: true },
    orderBy: { sortOrder: "asc" },
  });
  return {
    code: b.code!,
    status: b.status,
    title: b.element.title,
    kind: b.element.kind,
    description: b.element.description,
    externalUrl: b.element.externalUrl,
    isCrossUnit: b.isCrossUnit,
    isLegacy: b.isLegacy,
    authMethod: b.authMethod,
    evidenceNote: b.evidenceNote,
    contentHash: b.contentHash,
    confirmedAt: b.confirmedAt,
    disabledAt: b.disabledAt,
    disabledReason: b.disabledReason,
    units: b.shares
      .map((s) => ({ name: s.unit.name, slug: s.unit.slug, sharePercent: s.sharePercent, clusterName: s.unit.cluster.name, themeColor: s.unit.themeColor }))
      .sort((x, y) => y.sharePercent - x.sharePercent),
    previews: previews.map((p) => p.id),
    sources: b.element.sources.map((s) => ({
      code: s.material.code,
      title: s.material.title,
      type: s.material.type,
      unitName: s.material.unit.name,
      licenseLevel: s.material.licenseLevel,
      license: s.material.license,
      isPublicSymbol: s.material.isPublicSymbol,
      attribution: attributionText(s.material),
    })),
  };
}

export async function listPublicNotices(take = 50) {
  const settlements = await prisma.settlement.findMany({
    where: { status: { in: PUBLIC_STATUSES } },
    include: { cluster: true },
    orderBy: [{ period: "desc" }, { issuedAt: "desc" }],
    take,
  });
  const unitIds = [...new Set(settlements.flatMap((s) => (s.totalsJson as unknown as SettlementTotalsJson).totals.perUnit.map((u) => u.unitId)))];
  const units = await prisma.unit.findMany({ where: { id: { in: unitIds } } });
  return settlements.map((s) => {
    const t = (s.totalsJson as unknown as SettlementTotalsJson).totals;
    return {
      id: s.id,
      period: s.period,
      version: s.version,
      status: s.status,
      clusterName: s.cluster.name,
      issuedAt: s.issuedAt,
      publicityEndsAt: s.publicityEndsAt,
      confirmedAt: s.confirmedAt,
      distributableCents: t.distributableCents,
      incomeCents: t.incomeCents,
      costCents: t.costCents,
      contributorCount: t.contributorCount,
      contributorCents: t.contributorCents,
      operatorCents: t.operatorCents,
      lossCents: t.lossCents,
      perUnit: t.perUnit.map((u) => ({ ...u, unitName: units.find((x) => x.id === u.unitId)?.name ?? "—" })),
    };
  });
}

export async function getSiteContent(key: string) {
  return prisma.siteContent.findUnique({ where: { key } });
}

export async function getAgreement(version?: string) {
  if (version) return prisma.agreementVersion.findUnique({ where: { version } });
  return prisma.agreementVersion.findFirst({ where: { effectiveAt: { lte: new Date() } }, orderBy: { effectiveAt: "desc" } });
}

export async function homeStats(clusterId: string) {
  const [materials, bindings, units] = await Promise.all([
    prisma.material.count({ where: { status: "in_library", unit: { clusterId } } }),
    prisma.binding.count({ where: { status: "active", shares: { some: { unit: { clusterId } } } } }),
    prisma.unit.count({ where: { clusterId, enabled: true } }),
  ]);
  return { materials, bindings, units };
}
