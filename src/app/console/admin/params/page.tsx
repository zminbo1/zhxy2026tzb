import { getActor } from "@/server/http";
import { hasRole } from "@/server/auth/actor";
import { prisma } from "@/server/db";
import { Notice, PageHeader, Table, Td, Th } from "@/components/ui";
import { formatBp, formatDate } from "@/lib/format";
import { ParamsForm } from "./params-form";

export default async function AdminParams() {
  const a = (await getActor())!;
  if (!hasRole(a, "admin")) return <Notice tone="red">仅平台管理员可访问</Notice>;
  const [items, clusters] = await Promise.all([
    prisma.distributionParams.findMany({ include: { cluster: true }, orderBy: [{ clusterId: "asc" }, { effectiveFrom: "desc" }] }),
    prisma.cluster.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  return (
    <div className="max-w-5xl">
      <PageHeader title="分配参数" desc="参数只增不改，带生效日期；生成结算单时使用该季度第一天生效的版本，不影响历史结算。" />
      <ParamsForm clusters={clusters.map((c) => ({ id: c.id, name: c.name }))} />
      <div className="mt-6">
        <Table>
          <thead><tr><Th>片区</Th><Th>生效日期</Th><Th>村集体</Th><Th>贡献村民</Th><Th>运营主体</Th><Th>文化基金</Th><Th>公示天数</Th><Th>创建</Th></tr></thead>
          <tbody>{items.map((p) => <tr key={p.id}><Td>{p.cluster.name}</Td><Td>{formatDate(p.effectiveFrom)}</Td><Td>{formatBp(p.collectivePct)}</Td><Td>{formatBp(p.contributorPct)}</Td><Td>{formatBp(p.operatorPct)}</Td><Td>{formatBp(p.fundPct)}</Td><Td>{p.publicityDays}</Td><Td className="text-sm">{formatDate(p.createdAt)}</Td></tr>)}</tbody>
        </Table>
      </div>
    </div>
  );
}
