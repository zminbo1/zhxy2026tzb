import Link from "next/link";
import { getActor } from "@/server/http";
import { hasRole } from "@/server/auth/actor";
import { listSettlements, type SettlementTotalsJson } from "@/server/services/settlements";
import { operatorClusters } from "@/server/options";
import { Empty, PageHeader, Table, Td, Th } from "@/components/ui";
import { SettlementStatus } from "@/components/status";
import { formatDate, formatMoney, periodOf, previousPeriod } from "@/lib/format";
import { GenerateForm } from "./generate-form";

export default async function Settlements() {
  const a = (await getActor())!;
  const items = await listSettlements(a);
  const clusters = hasRole(a, "operator") ? await operatorClusters(a) : [];
  const cur = periodOf(new Date());
  const periods = [cur, previousPeriod(cur), previousPeriod(previousPeriod(cur)), previousPeriod(previousPeriod(previousPeriod(cur)))];
  return (
    <div>
      <PageHeader title="季度结算单" desc="新增收益减去直接成本后，按确权记录拆分，再按村集体 / 贡献村民 / 运营主体三方分配，并从村集体份额中提取文化基金。" />
      {clusters.length > 0 && <GenerateForm clusters={clusters.map((c) => ({ id: c.id, name: c.name }))} periods={periods} />}
      <div className="mt-5">
        {items.length === 0 ? <Empty>暂无结算单</Empty> : (
          <Table>
            <thead><tr><Th>片区</Th><Th>季度</Th><Th>版本</Th><Th>状态</Th><Th className="text-right">可分配</Th><Th>未处理异议</Th><Th>出单</Th><Th>公示截止</Th></tr></thead>
            <tbody>
              {items.map((s) => {
                const t = (s.totalsJson as unknown as SettlementTotalsJson).totals;
                return (
                  <tr key={s.id}>
                    <Td>{s.cluster.name}</Td>
                    <Td><Link href={`/console/settlements/${s.id}`} className="font-bold underline">{s.period}</Link></Td>
                    <Td>v{s.version}</Td>
                    <Td><SettlementStatus s={s.status} /></Td>
                    <Td className="tabular text-right">{formatMoney(t.distributableCents)}</Td>
                    <Td>{s._count.objections || "—"}</Td>
                    <Td className="text-sm">{formatDate(s.issuedAt)}</Td>
                    <Td className="text-sm">{formatDate(s.publicityEndsAt)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </div>
    </div>
  );
}
