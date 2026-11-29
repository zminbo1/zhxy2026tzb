import Link from "next/link";
import { getActor } from "@/server/http";
import { prisma } from "@/server/db";
import { clusterFilter, hasRole, villageAdminUnits } from "@/server/auth/actor";
import { settlementReminders } from "@/server/services/settlements";
import { Card, Notice, PageHeader, Stat } from "@/components/ui";
import { formatDate } from "@/lib/format";

export default async function ConsoleHome() {
  const a = (await getActor())!;
  const cards: { label: string; value: number; href: string }[] = [];
  const vu = villageAdminUnits(a);
  if (vu.length) {
    cards.push({ label: "待村级初审", value: await prisma.material.count({ where: { unitId: { in: vu }, status: "submitted" } }), href: "/console/materials?status=submitted" });
    cards.push({ label: "本村入库素材", value: await prisma.material.count({ where: { unitId: { in: vu }, status: "in_library" } }), href: "/console/materials?scope=village&status=in_library" });
  }
  if (hasRole(a, "town_reviewer")) {
    const cf = clusterFilter(a, "town_reviewer");
    cards.push({ label: "待镇级终审", value: await prisma.material.count({ where: { status: "village_approved", ...(cf ? { unit: { clusterId: cf } } : {}) } }), href: "/console/materials?status=village_approved" });
    cards.push({ label: "待确认绑定", value: await prisma.binding.count({ where: { status: "pending" } }), href: "/console/bindings?status=pending" });
    cards.push({ label: "公示中结算单", value: await prisma.settlement.count({ where: { status: "issued", ...(cf ? { clusterId: cf } : {}) } }), href: "/console/settlements" });
  }
  if (hasRole(a, "designer")) {
    cards.push({ label: "我的未绑定元素", value: await prisma.element.count({ where: { designerId: a.id, status: "draft" } }), href: "/console/elements" });
    cards.push({ label: "绑定审核中", value: await prisma.element.count({ where: { designerId: a.id, status: "pending" } }), href: "/console/bindings?mine=1" });
  }
  if (hasRole(a, "operator")) {
    cards.push({ label: "待处理异议", value: await prisma.objection.count({ where: { status: "open" } }), href: "/console/objections" });
    cards.push({ label: "草稿结算单", value: await prisma.settlement.count({ where: { status: "draft" } }), href: "/console/settlements" });
  }
  if (hasRole(a, "admin")) {
    cards.push({ label: "账号数", value: await prisma.user.count({ where: { status: { not: "disabled" } } }), href: "/console/admin/users" });
    cards.push({ label: "生效确权记录", value: await prisma.binding.count({ where: { status: "active" } }), href: "/console/bindings" });
  }
  const reminders = await settlementReminders(a);
  return (
    <div>
      <PageHeader title="工作台" desc={`您好，${a.realName}。下面是需要您处理的事项。`} />
      {reminders.map((r) => (
        <Notice key={r.clusterId} tone={r.overdue ? "red" : "amber"} className="mb-3">
          {r.overdue ? "【逾期】" : "【提醒】"}{r.clusterName} {r.period} 结算单尚未出单，应在 {formatDate(r.dueAt)} 前生成并出单（季度结束后 10 个工作日内）。
          <Link href="/console/settlements" className="ml-2 underline">去生成</Link>
        </Notice>
      ))}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="no-underline">
            <Stat label={c.label} value={c.value} />
          </Link>
        ))}
      </div>
      <Card className="mt-6">
        <h2 className="font-bold">确权链路</h2>
        <p className="mt-1 text-muted">提交素材 → 村级初审 → 镇级终审入库 → 设计师上传元素并发起绑定 → 镇级确认生成确权编号 → 运营登记使用和收益 → 季度结算 → 公示与异议 → 确认 → 线下付款登记。</p>
      </Card>
    </div>
  );
}
