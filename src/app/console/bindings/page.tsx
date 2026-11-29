import Link from "next/link";
import { getActor } from "@/server/http";
import { prisma } from "@/server/db";
import { villageAdminUnits } from "@/server/auth/actor";
import { listBindings } from "@/server/services/bindings";
import { Badge, Button, Empty, Input, PageHeader, Pager, Select, Table, Td, Th } from "@/components/ui";
import { BindingStatus } from "@/components/status";
import { AUTH_METHODS, BINDING_STATUS, ELEMENT_KINDS, label } from "@/lib/labels";
import { formatBp, formatDate } from "@/lib/format";

type SP = { status?: string; unitId?: string; mine?: string; q?: string; page?: string; scope?: string };

export default async function Bindings({ searchParams }: { searchParams: Promise<SP> }) {
  const a = (await getActor())!;
  const sp = await searchParams;
  const page = parseInt(sp.page ?? "1", 10) || 1;
  const vu = villageAdminUnits(a);
  const unitId = sp.unitId || (sp.scope === "village" && vu.length === 1 ? vu[0] : undefined);
  const r = await listBindings(a, { status: sp.status, unitId, mine: sp.mine === "1", q: sp.q }, page, 20);
  const units = await prisma.unit.findMany({ orderBy: { sortOrder: "asc" } });
  const qs = (p: number) => `/console/bindings?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)), page: String(p) } as Record<string, string>)}`;
  const title = sp.status === "pending" ? "待确认绑定" : sp.mine === "1" ? "我的绑定申请" : sp.scope === "village" ? "本村确权元素" : "确权台账";
  return (
    <div>
      <PageHeader title={title} desc="“素材—元素—村落”唯一绑定记录。确认后生成确权编号，不能直接修改，只能停用后新建。" />
      <form method="get" className="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-line bg-white p-3 md:grid-cols-5">
        {sp.mine && <input type="hidden" name="mine" value={sp.mine} />}
        <Select name="status" defaultValue={sp.status ?? ""} aria-label="状态"><option value="">全部状态</option>{Object.entries(BINDING_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select name="unitId" defaultValue={sp.unitId ?? ""} aria-label="单元"><option value="">全部单元</option>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>
        <Input name="q" defaultValue={sp.q ?? ""} placeholder="编号 / 元素名称" aria-label="关键词" />
        <Button type="submit">筛选</Button>
      </form>
      {r.items.length === 0 ? <Empty>没有记录</Empty> : (
        <Table>
          <thead><tr><Th>确权编号</Th><Th>设计元素</Th><Th>所属单元</Th><Th>授权方式</Th><Th>调用次数</Th><Th>状态</Th><Th>确权时间</Th></tr></thead>
          <tbody>
            {r.items.map((b) => (
              <tr key={b.id}>
                <Td className="font-mono whitespace-nowrap"><Link href={`/console/bindings/${b.id}`} className="font-bold underline">{b.code ?? "待生成"}</Link>{b.isLegacy && <Badge tone="blue" className="ml-1">历史</Badge>}</Td>
                <Td>{b.element.title}<div className="text-sm text-muted">{label(ELEMENT_KINDS, b.element.kind)}</div></Td>
                <Td className="text-sm">{b.shares.map((s) => `${s.unit.name}${b.isCrossUnit ? ` ${formatBp(s.sharePercent)}` : ""}`).join("、")}</Td>
                <Td className="text-sm">{label(AUTH_METHODS, b.authMethod)}</Td>
                <Td className="tabular">{b._count.usages}</Td>
                <Td><BindingStatus s={b.status} />{b.duplicateWarning && b.status === "pending" && <Badge tone="red" className="ml-1">疑似重复</Badge>}</Td>
                <Td className="text-sm whitespace-nowrap">{formatDate(b.confirmedAt)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pager page={r.page} pageSize={r.pageSize} total={r.total} href={qs} />
    </div>
  );
}
