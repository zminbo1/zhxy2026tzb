import { notFound } from "next/navigation";
import { getActor } from "@/server/http";
import { prisma } from "@/server/db";
import { clusterFilter, hasRole, inClusterScope, isVillageAdminOf, villageAdminUnits } from "@/server/auth/actor";
import { canEditDraftOf, getMaterial } from "@/server/services/materials";
import { AppError } from "@/server/errors";
import { MaterialDetail } from "@/components/material-detail";
import { LinkButton, Notice, PageHeader } from "@/components/ui";
import { ReviewActions, UnlockEdit } from "./actions";

export default async function ConsoleMaterial({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ submitted?: string; reviewed?: string }> }) {
  const { id } = await params;
  const a = (await getActor())!;
  let d;
  try {
    d = await getMaterial(a, id);
  } catch (e) {
    if (e instanceof AppError && (e.status === 403 || e.status === 404)) notFound();
    throw e;
  }
  const m = d.material;
  const { submitted, reviewed } = await searchParams;
  const canVillage = m.status === "submitted" && isVillageAdminOf(a, m.unitId) && m.submittedById !== a.id;
  const submitterIsReviewer = !!(await prisma.roleAssignment.findFirst({ where: { userId: m.submittedById, role: "town_reviewer" } }));
  const canTown =
    m.status === "village_approved" && m.submittedById !== a.id &&
    (inClusterScope(a, "town_reviewer", m.unit.clusterId) || (hasRole(a, "admin") && m.isPublicSymbol && submitterIsReviewer));
  const units = hasRole(a, "admin") ? await prisma.unit.findMany({ orderBy: { sortOrder: "asc" } }) : [];
  const canEditDraft = m.status === "draft" && canEditDraftOf(a, m);
  // 审完一条后：同一站的下一条（顺着任务走，不用回菜单找）
  let next: { id: string; title: string } | null = null;
  if (reviewed) {
    const vu = villageAdminUnits(a);
    const cf = clusterFilter(a, "town_reviewer");
    const or = [
      ...(vu.length ? [{ status: "submitted" as const, unitId: { in: vu } }] : []),
      ...(hasRole(a, "town_reviewer") ? [{ status: "village_approved" as const, ...(cf ? { unit: { clusterId: cf } } : {}) }] : []),
    ];
    if (or.length) next = await prisma.material.findFirst({ where: { OR: or, id: { not: m.id }, submittedById: { not: a.id } }, orderBy: { submittedAt: "asc" }, select: { id: true, title: true } });
  }
  const designNext = reviewed === "approve" && m.status === "in_library" && hasRole(a, "designer");
  return (
    <div className="max-w-4xl">
      {submitted && <Notice tone="green" className="mb-4">已提交，素材编号 {m.code}。</Notice>}
      {reviewed && (
        <Notice tone={reviewed === "approve" ? "green" : "amber"} className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <span>{reviewed === "approve" ? (m.status === "in_library" ? "已通过终审，素材入库，四项元数据已锁定。" : "已通过初审，等待镇级终审。") : "已退回，提交人会收到原因。"}</span>
          <span className="flex flex-wrap gap-2">
            {designNext && <LinkButton href={`/console/elements/new?material=${m.id}`}>用它做设计 →</LinkButton>}
            {next ? <LinkButton href={`/console/materials/${next.id}`}>下一条：{next.title.slice(0, 12)} →</LinkButton> : <LinkButton variant="secondary" href="/console">没有待审了，回任务流水线</LinkButton>}
          </span>
        </Notice>
      )}
      <PageHeader
        title="素材详情"
        actions={canEditDraft ? <LinkButton href={`/console/materials/new?mode=${m.isPublicSymbol ? "public" : "proxy"}&id=${m.id}`}>编辑草稿</LinkButton> : undefined}
      />
      {(canVillage || canTown) && <ReviewActions id={m.id} stage={canVillage ? "village" : "town"} />}
      <MaterialDetail d={d} canRemoveRisky={canVillage || canTown || hasRole(a, "admin")} />
      {hasRole(a, "admin") && m.status !== "draft" && (
        <UnlockEdit id={m.id} current={{ unitId: m.unitId, type: m.type, sourceNote: m.sourceNote }} units={units.map((u) => ({ id: u.id, name: u.name }))} />
      )}
    </div>
  );
}
