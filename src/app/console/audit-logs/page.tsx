import { getActor } from "@/server/http";
import { hasRole } from "@/server/auth/actor";
import { listAuditLogs } from "@/server/services/admin";
import { Button, Input, Notice, PageHeader, Pager, Select, Table, Td, Th } from "@/components/ui";
import { formatDateTime } from "@/lib/format";

const ENTITY_TYPES = ["Material", "Element", "Binding", "UsageRecord", "Revenue", "Cost", "Settlement", "SettlementLine", "Objection", "DistributionParams", "User", "Unit", "Cluster", "SiteContent", "System"];

export default async function AuditLogs({ searchParams }: { searchParams: Promise<{ entityType?: string; action?: string; from?: string; to?: string; actorId?: string; page?: string }> }) {
  const a = (await getActor())!;
  if (!hasRole(a, "admin", "town_reviewer")) return <Notice tone="red">无权限</Notice>;
  const sp = await searchParams;
  const page = parseInt(sp.page ?? "1", 10) || 1;
  const r = await listAuditLogs(a, sp, page, 50);
  const qs = (p: number) => `/console/audit-logs?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)), page: String(p) } as Record<string, string>)}`;
  return (
    <div>
      <PageHeader title="审计日志" desc="只读。审核、绑定、结算、参数修改、角色变更等全部留痕；数据库层面禁止修改与删除。" />
      <form method="get" className="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-line bg-white p-3 md:grid-cols-5">
        <Select name="entityType" defaultValue={sp.entityType ?? ""} aria-label="实体类型"><option value="">全部实体</option>{ENTITY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</Select>
        <Input name="action" defaultValue={sp.action ?? ""} placeholder="操作，如 binding.confirm" aria-label="操作" />
        <Input name="from" type="date" defaultValue={sp.from ?? ""} aria-label="起始日期" />
        <Input name="to" type="date" defaultValue={sp.to ?? ""} aria-label="截止日期" />
        <Button type="submit">筛选</Button>
      </form>
      <Table>
        <thead><tr><Th>时间</Th><Th>操作人</Th><Th>操作</Th><Th>实体</Th><Th>详情</Th></tr></thead>
        <tbody>
          {r.items.map((l) => (
            <tr key={l.id}>
              <Td className="text-sm whitespace-nowrap">{formatDateTime(l.at)}</Td>
              <Td className="text-sm">{l.actorName}</Td>
              <Td className="font-mono text-sm">{l.action}</Td>
              <Td className="font-mono text-xs">{l.entityType}<br />{l.entityId.slice(0, 40)}</Td>
              <Td><details><summary className="cursor-pointer text-sm text-brand-700">查看</summary><pre className="mt-1 max-w-xl overflow-x-auto rounded bg-paper p-2 text-xs whitespace-pre-wrap">{JSON.stringify({ before: l.beforeJson, after: l.afterJson, ip: l.ip }, null, 2).slice(0, 4000)}</pre></details></Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Pager page={r.page} pageSize={r.pageSize} total={r.total} href={qs} />
    </div>
  );
}
