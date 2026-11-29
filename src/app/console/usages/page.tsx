import Link from "next/link";
import { getActor } from "@/server/http";
import { hasRole } from "@/server/auth/actor";
import { listUsages } from "@/server/services/revenues";
import { activeBindingOptions, operatorClusters } from "@/server/options";
import { prisma } from "@/server/db";
import { Empty, Notice, PageHeader, Pager, Table, Td, Th } from "@/components/ui";
import { USAGE_PURPOSES, label } from "@/lib/labels";
import { formatDate } from "@/lib/format";
import { UsageForm } from "./usage-form";

export default async function Usages({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const a = (await getActor())!;
  if (!hasRole(a, "operator", "town_reviewer", "admin")) return <Notice tone="red">无权限</Notice>;
  const page = parseInt((await searchParams).page ?? "1", 10) || 1;
  const clusters = await operatorClusters(a);
  const [r, bindings, revenues] = await Promise.all([
    listUsages(a, {}, page, 20),
    activeBindingOptions(clusters.map((c) => c.id)),
    prisma.revenue.findMany({ where: { deletedAt: null, clusterId: { in: clusters.map((c) => c.id) } }, include: { bindings: true }, orderBy: { occurredAt: "desc" }, take: 100 }),
  ]);
  return (
    <div>
      <PageHeader title="使用登记" desc="登记确权元素用在哪里（包装、线路、课程、宣传、授权），作为“调用量”。关联到某笔收益的使用记录，会作为该笔收益在多个元素间拆分的权重。" />
      {hasRole(a, "operator") && (
        <UsageForm bindings={bindings} revenues={revenues.map((x) => ({ id: x.id, code: x.code, description: x.description, bindingIds: x.bindings.map((b) => b.bindingId) }))} />
      )}
      <h2 className="mt-6 mb-2 text-lg font-bold">使用记录</h2>
      {r.items.length === 0 ? <Empty>暂无</Empty> : (
        <Table>
          <thead><tr><Th>日期</Th><Th>确权编号</Th><Th>元素</Th><Th>用途</Th><Th>数量</Th><Th>说明</Th><Th>关联收益</Th></tr></thead>
          <tbody>
            {r.items.map((u) => (
              <tr key={u.id}>
                <Td className="whitespace-nowrap">{formatDate(u.occurredAt)}</Td>
                <Td className="font-mono"><Link href={`/console/bindings/${u.bindingId}`} className="underline">{u.binding.code}</Link></Td>
                <Td>{u.binding.element.title}</Td>
                <Td>{label(USAGE_PURPOSES, u.purpose)}</Td>
                <Td className="tabular">{u.quantity}</Td>
                <Td className="text-sm">{u.description}</Td>
                <Td className="text-sm">{u.revenue?.code ?? "—"}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pager page={r.page} pageSize={r.pageSize} total={r.total} href={(p) => `/console/usages?page=${p}`} />
    </div>
  );
}
