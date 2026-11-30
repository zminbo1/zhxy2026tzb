import { notFound } from "next/navigation";
import { getActor } from "@/server/http";
import { prisma } from "@/server/db";
import { hasRole, inClusterScope, isVillageAdminOf } from "@/server/auth/actor";
import { canEditDraftOf, getMaterial } from "@/server/services/materials";
import { AppError } from "@/server/errors";
import { MaterialDetail } from "@/components/material-detail";
import { LinkButton, Notice, PageHeader } from "@/components/ui";
import { ReviewActions, UnlockEdit } from "./actions";

export default async function ConsoleMaterial({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ submitted?: string }> }) {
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
  const submitted = (await searchParams).submitted;
  const canVillage = m.status === "submitted" && isVillageAdminOf(a, m.unitId) && m.submittedById !== a.id;
  const submitterIsReviewer = !!(await prisma.roleAssignment.findFirst({ where: { userId: m.submittedById, role: "town_reviewer" } }));
  const canTown =
    m.status === "village_approved" && m.submittedById !== a.id &&
    (inClusterScope(a, "town_reviewer", m.unit.clusterId) || (hasRole(a, "admin") && m.isPublicSymbol && submitterIsReviewer));
  const units = hasRole(a, "admin") ? await prisma.unit.findMany({ orderBy: { sortOrder: "asc" } }) : [];
  const canEditDraft = m.status === "draft" && canEditDraftOf(a, m);
  return (
    <div className="max-w-4xl">
      {submitted && <Notice tone="green" className="mb-4">已提交，素材编号 {m.code}。</Notice>}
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
