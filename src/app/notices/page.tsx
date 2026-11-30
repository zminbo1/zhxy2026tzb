import type { Metadata } from "next";
import { listPublicNotices } from "@/server/services/public";
import { Badge, Card, Empty, LinkButton, PageHeader, Table, Td, Th } from "@/components/ui";
import { formatDate, formatMoney } from "@/lib/format";
import { SETTLEMENT_STATUS, label } from "@/lib/labels";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "公示栏" };

export default async function Notices() {
  const items = await listPublicNotices();
  return (
    <main className="wrap py-8">
      <PageHeader title="公示栏" desc="已出单的季度收益结算汇总。个人明细只对本人和本村管理员可见。" />
      {items.length === 0 && <Empty>暂无公示</Empty>}
      <div className="space-y-6">
        {items.map((n) => (
          <Card key={n.id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-black">{n.clusterName} {n.period} 收益结算 <span className="text-base font-normal text-muted">v{n.version}</span></h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                  <Badge tone={n.status === "issued" ? "amber" : "green"}>{label(SETTLEMENT_STATUS, n.status)}</Badge>
                  <span>出单 {formatDate(n.issuedAt)}</span>
                  {n.status === "issued" && <span>公示截止 {formatDate(n.publicityEndsAt)}</span>}
                  {n.confirmedAt && <span>确认 {formatDate(n.confirmedAt)}</span>}
                </div>
              </div>
              {n.status === "issued" && <LinkButton variant="secondary" href="/me/earnings">对本人 / 本村条目提出异议</LinkButton>}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <div><div className="text-sm text-muted">新增收益</div><div className="tabular text-lg font-bold">{formatMoney(n.incomeCents)}</div></div>
              <div><div className="text-sm text-muted">直接成本</div><div className="tabular text-lg font-bold">{formatMoney(n.costCents)}</div></div>
              <div><div className="text-sm text-muted">可分配收益</div><div className="tabular text-lg font-bold">{formatMoney(n.distributableCents)}</div></div>
              <div><div className="text-sm text-muted">运营主体所得</div><div className="tabular text-lg font-bold">{formatMoney(n.operatorCents)}</div></div>
            </div>
            {n.distributableCents > 0 && (
              <div className="mt-4" aria-label="可分配收益去向">
                <div className="flex h-10 overflow-hidden rounded-lg text-sm text-white">
                  {[
                    ["村集体实得", n.perUnit.reduce((x, u) => x + u.netCents, 0), "bg-flow-collective"],
                    ["文化基金", n.perUnit.reduce((x, u) => x + u.fundCents, 0), "bg-flow-fund"],
                    ["贡献村民", n.contributorCents, "bg-flow-contributor"],
                    ["运营主体", n.operatorCents, "bg-flow-operator"],
                  ].filter(([, v]) => (v as number) > 0).map(([l, v, c]) => (
                    <div key={l as string} className={`flex min-w-0 sm:min-w-[7rem] items-center px-2 ${c}`} style={{ flexGrow: v as number, flexBasis: 0 }} title={`${l} ${formatMoney(v as number)}`}>
                      <span className="truncate">{l} {formatMoney(v as number)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-4">
              <Table>
                <thead><tr><Th>村集体</Th><Th className="text-right">分配额</Th><Th className="text-right">其中文化基金</Th><Th className="text-right">实得</Th></tr></thead>
                <tbody>
                  {n.perUnit.map((u) => (
                    <tr key={u.unitId}><Td>{u.unitName}</Td><Td className="tabular text-right">{formatMoney(u.collectiveCents)}</Td><Td className="tabular text-right">{formatMoney(u.fundCents)}</Td><Td className="tabular text-right">{formatMoney(u.netCents)}</Td></tr>
                  ))}
                  <tr className="font-medium"><Td>贡献村民合计（{n.contributorCount} 人）</Td><Td colSpan={2} /><Td className="tabular text-right">{formatMoney(n.contributorCents)}</Td></tr>
                </tbody>
              </Table>
            </div>
            {n.lossCents > 0 && <p className="mt-2 text-sm text-[#8a4b00]">本期有亏损收益合计 {formatMoney(n.lossCents)}，不产生分配、不向下季度结转。</p>}
          </Card>
        ))}
      </div>
    </main>
  );
}
