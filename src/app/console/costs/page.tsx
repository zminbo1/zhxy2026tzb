import { getActor } from "@/server/http";
import { hasRole } from "@/server/auth/actor";
import { prisma } from "@/server/db";
import { listCosts } from "@/server/services/revenues";
import { operatorClusters } from "@/server/options";
import { Badge, Button, Empty, Input, Notice, PageHeader, Pager, Table, Td, Th } from "@/components/ui";
import { COST_CATEGORIES, label } from "@/lib/labels";
import { formatDate, formatMoney } from "@/lib/format";
import { DeleteButton } from "@/components/delete-button";
import { CostForm } from "./cost-form";

export default async function Costs({ searchParams }: { searchParams: Promise<{ period?: string; page?: string }> }) {
  const a = (await getActor())!;
  if (!hasRole(a, "operator", "town_reviewer", "admin")) return <Notice tone="red">无权限</Notice>;
  const sp = await searchParams;
  const page = parseInt(sp.page ?? "1", 10) || 1;
  const clusters = await operatorClusters(a);
  const [r, revenues] = await Promise.all([
    listCosts(a, { period: sp.period || undefined }, page, 20),
    prisma.revenue.findMany({ where: { deletedAt: null, clusterId: { in: clusters.map((c) => c.id) } }, orderBy: { occurredAt: "desc" }, take: 200 }),
  ]);
  return (
    <div>
      <PageHeader title="成本" desc="直接成本可关联到某笔收益；不关联则作为当期公共成本，按收入占比分摊到各笔收益。没有凭证的成本不参与结算。" />
      {hasRole(a, "operator") && clusters.length > 0 && (
        <CostForm clusters={clusters.map((c) => ({ id: c.id, name: c.name }))} revenues={revenues.map((x) => ({ id: x.id, code: x.code, clusterId: x.clusterId, period: x.period, description: x.description }))} />
      )}
      <form method="get" className="mt-6 mb-3 flex gap-2"><Input name="period" defaultValue={sp.period ?? ""} placeholder="季度，如 2026Q4" className="max-w-48" aria-label="季度" /><Button type="submit">筛选</Button></form>
      {r.items.length === 0 ? <Empty>暂无成本</Empty> : (
        <Table>
          <thead><tr><Th>季度</Th><Th>类别</Th><Th className="text-right">金额</Th><Th>关联收益</Th><Th>凭证</Th><Th>日期</Th><Th>说明</Th><Th /></tr></thead>
          <tbody>
            {r.items.map((c) => (
              <tr key={c.id}>
                <Td>{c.period}</Td>
                <Td>{label(COST_CATEGORIES, c.category)}</Td>
                <Td className="tabular text-right">{formatMoney(c.amountCents)}</Td>
                <Td>{c.revenue ? c.revenue.code : <Badge>公共成本</Badge>}</Td>
                <Td>{c.evidenceFileIds.length ? `${c.evidenceFileIds.length} 个` : <Badge tone="red">缺凭证</Badge>}</Td>
                <Td className="whitespace-nowrap">{formatDate(c.occurredAt)}</Td>
                <Td className="text-sm">{c.description}</Td>
                <Td>{hasRole(a, "operator") && <DeleteButton path={`/costs/${c.id}`} />}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pager page={r.page} pageSize={r.pageSize} total={r.total} href={(p) => `/console/costs?page=${p}`} />
    </div>
  );
}
