import { notFound } from "next/navigation";
import { getActor } from "@/server/http";
import { prisma } from "@/server/db";
import { getRevenue, lockedSettlement } from "@/server/services/revenues";
import { operatorClusters } from "@/server/options";
import { Notice, PageHeader } from "@/components/ui";
import { formatDate, centsToYuanString } from "@/lib/format";
import { RevenueForm } from "../revenue-form";

export default async function EditRevenue({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = (await getActor())!;
  const clusters = await operatorClusters(a);
  if (!clusters.length) return <Notice tone="red">无权限</Notice>;
  let d;
  try { d = await getRevenue(a, id); } catch { notFound(); }
  const r = d.revenue;
  const lock = await lockedSettlement(prisma, r.clusterId, r.period);
  // 编辑时也列出已关联但后来停用的记录（发生日仍生效即可）
  const bs = await prisma.binding.findMany({ where: { OR: [{ status: "active" }, { id: { in: r.bindings.map((b) => b.bindingId) } }] }, include: { element: true, shares: { include: { unit: true } } }, orderBy: { code: "asc" } });
  return (
    <div className="max-w-3xl">
      <PageHeader title={`编辑收益 ${r.code}`} />
      <RevenueForm
        clusters={clusters.map((c) => ({ id: c.id, name: c.name }))}
        bindings={bs.map((b) => ({ id: b.id, code: b.code ?? "", title: b.element.title, units: b.shares.map((s) => s.unit.name).join("、") }))}
        locked={lock ? `${r.period} 结算单 v${lock.version} 已出单，金额已锁定。如需修改请先作废该版本。` : null}
        initial={{
          id: r.id,
          clusterId: r.clusterId,
          category: r.category,
          amount: centsToYuanString(r.amountCents),
          occurredAt: formatDate(r.occurredAt),
          description: r.description,
          evidence: d.evidence.map((f) => ({ id: f.id, originalName: f.originalName, mime: f.mime, size: f.size })),
          bindings: r.bindings.map((b) => ({ bindingId: b.bindingId, weight: b.weight ? String(b.weight) : "", weightReason: b.weightReason ?? "" })),
        }}
      />
    </div>
  );
}
