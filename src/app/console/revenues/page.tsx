import Link from "next/link";
import { getActor } from "@/server/http";
import { hasRole } from "@/server/auth/actor";
import { listRevenues } from "@/server/services/revenues";
import { Badge, Button, Empty, Input, LinkButton, Notice, PageHeader, Pager, Table, Td, Th } from "@/components/ui";
import { REVENUE_CATEGORIES, label } from "@/lib/labels";
import { formatDate, formatMoney } from "@/lib/format";
import { DeleteButton } from "@/components/delete-button";

export default async function Revenues({ searchParams }: { searchParams: Promise<{ period?: string; page?: string }> }) {
  const a = (await getActor())!;
  if (!hasRole(a, "operator", "town_reviewer", "admin")) return <Notice tone="red">无权限</Notice>;
  const sp = await searchParams;
  const page = parseInt(sp.page ?? "1", 10) || 1;
  const r = await listRevenues(a, { period: sp.period || undefined }, page, 20);
  return (
    <div>
      <PageHeader title="收益" desc="按四类来源录入联村品牌带来的新增收益；每笔须附凭证并关联确权记录。" actions={hasRole(a, "operator") ? <LinkButton href="/console/revenues/new">录入收益</LinkButton> : undefined} />
      <form method="get" className="mb-4 flex gap-2"><Input name="period" defaultValue={sp.period ?? ""} placeholder="季度，如 2026Q4" className="max-w-48" aria-label="季度" /><Button type="submit">筛选</Button></form>
      {r.items.length === 0 ? <Empty>暂无收益</Empty> : (
        <Table>
          <thead><tr><Th>编号</Th><Th>季度</Th><Th>类别</Th><Th className="text-right">金额</Th><Th className="text-right">直接成本</Th><Th>关联确权</Th><Th>凭证</Th><Th>日期</Th><Th /></tr></thead>
          <tbody>
            {r.items.map((x) => (
              <tr key={x.id}>
                <Td className="font-mono">{x.code}</Td>
                <Td>{x.period}</Td>
                <Td>{label(REVENUE_CATEGORIES, x.category)}<div className="text-sm text-muted">{x.description}</div></Td>
                <Td className="tabular text-right whitespace-nowrap">{formatMoney(x.amountCents)}</Td>
                <Td className="tabular text-right whitespace-nowrap">{formatMoney(x.costs.reduce((s, c) => s + c.amountCents, 0))}</Td>
                <Td className="text-sm">{x.bindings.map((b) => <span key={b.bindingId} className="mr-1 inline-block"><Badge tone="green">{b.binding.code}</Badge>{b.weight ? `×${b.weight}` : ""}</span>)}</Td>
                <Td>{x.evidenceFileIds.length ? `${x.evidenceFileIds.length} 个` : <Badge tone="red">缺凭证</Badge>}</Td>
                <Td className="text-sm whitespace-nowrap">{formatDate(x.occurredAt)}</Td>
                <Td className="whitespace-nowrap">
                  {hasRole(a, "operator") && <><Link href={`/console/revenues/${x.id}`} className="mr-2 underline">编辑</Link><DeleteButton path={`/revenues/${x.id}`} /></>}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pager page={r.page} pageSize={r.pageSize} total={r.total} href={(p) => `/console/revenues?page=${p}${sp.period ? `&period=${sp.period}` : ""}`} />
    </div>
  );
}
