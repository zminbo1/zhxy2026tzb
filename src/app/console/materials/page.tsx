import Link from "next/link";
import { getActor } from "@/server/http";
import { prisma } from "@/server/db";
import { hasRole, villageAdminUnits } from "@/server/auth/actor";
import { listMaterials } from "@/server/services/materials";
import { attributionText } from "@/lib/attribution";
import { Badge, Button, Empty, Input, LinkButton, PageHeader, Pager, Select, Table, Td, Th } from "@/components/ui";
import { MaterialStatus } from "@/components/status";
import { LICENSE_LEVELS, MATERIAL_STATUS, MATERIAL_TYPES, label } from "@/lib/labels";
import { formatDate } from "@/lib/format";

type SP = { unitId?: string; type?: string; status?: string; licenseLevel?: string; pub?: string; q?: string; page?: string; scope?: string };

export default async function ConsoleMaterials({ searchParams }: { searchParams: Promise<SP> }) {
  const a = (await getActor())!;
  const sp = await searchParams;
  const page = parseInt(sp.page ?? "1", 10) || 1;
  const vu = villageAdminUnits(a);
  const unitFilter = sp.unitId || (sp.scope === "village" && vu.length === 1 ? vu[0] : undefined);
  const r = await listMaterials(
    a,
    { unitId: unitFilter, type: sp.type, status: sp.status, licenseLevel: sp.licenseLevel, isPublicSymbol: sp.pub ? sp.pub === "1" : undefined, q: sp.q },
    page,
    20,
  );
  const units = await prisma.unit.findMany({ where: sp.scope === "village" ? { id: { in: vu } } : {}, orderBy: { sortOrder: "asc" } });
  const qs = (p: number) => `/console/materials?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)), page: String(p) } as Record<string, string>)}`;
  const title = sp.status === "submitted" ? "待村级初审" : sp.status === "village_approved" ? "待镇级终审" : sp.status === "in_library" && hasRole(a, "designer") ? "素材广场" : sp.scope === "village" ? "本村素材" : "素材库检索";
  return (
    <div>
      <PageHeader
        title={title}
        desc={hasRole(a, "designer") && sp.status === "in_library" ? "所有已入库素材及其授权级别。在“我的元素”中新建元素时可选择它们作为来源。" : undefined}
        actions={
          <>
            {vu.length > 0 && <LinkButton href="/console/materials/new?mode=proxy">代录入</LinkButton>}
            {hasRole(a, "designer") && <LinkButton href="/console/elements/new">新建设计元素</LinkButton>}
          </>
        }
      />
      <form method="get" className="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-line bg-white p-3 md:grid-cols-4 xl:grid-cols-7">
        {sp.scope && <input type="hidden" name="scope" value={sp.scope} />}
        <Select name="unitId" defaultValue={sp.unitId ?? ""} aria-label="单元">
          <option value="">全部单元</option>
          {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Select>
        <Select name="type" defaultValue={sp.type ?? ""} aria-label="类型">
          <option value="">全部类型</option>
          {Object.entries(MATERIAL_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select name="status" defaultValue={sp.status ?? ""} aria-label="状态">
          <option value="">全部状态</option>
          {Object.entries(MATERIAL_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select name="licenseLevel" defaultValue={sp.licenseLevel ?? ""} aria-label="授权级别">
          <option value="">全部级别</option>
          {Object.entries(LICENSE_LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select name="pub" defaultValue={sp.pub ?? ""} aria-label="公共符号">
          <option value="">是否公共符号</option>
          <option value="1">公共文化符号</option>
          <option value="0">非公共符号</option>
        </Select>
        <Input name="q" defaultValue={sp.q ?? ""} placeholder="关键词 / 编号" aria-label="关键词" />
        <Button type="submit">筛选</Button>
      </form>
      {r.items.length === 0 ? (
        <Empty>没有符合条件的素材</Empty>
      ) : (
        <Table>
          <thead><tr><Th>编号</Th><Th>标题</Th><Th>单元</Th><Th>类型</Th><Th>授权</Th><Th>署名</Th><Th>状态</Th><Th>更新</Th></tr></thead>
          <tbody>
            {r.items.map((m) => (
              <tr key={m.id} className="hover:bg-brand-50/50">
                <Td className="font-mono text-sm whitespace-nowrap">{m.code ?? "—"}</Td>
                <Td><Link href={`/console/materials/${m.id}`} className="font-medium underline">{m.title || "（未填写）"}</Link>{m.isPublicSymbol && <Badge tone="amber" className="ml-1">公共符号</Badge>}{m.isProxyEntry && <Badge tone="blue" className="ml-1">代录入</Badge>}</Td>
                <Td className="whitespace-nowrap">{m.unit.name}</Td>
                <Td className="whitespace-nowrap">{label(MATERIAL_TYPES, m.type)}</Td>
                <Td className="whitespace-nowrap">{m.licenseLevel}</Td>
                <Td className="text-sm">{attributionText(m)}</Td>
                <Td><MaterialStatus s={m.status} /></Td>
                <Td className="text-sm whitespace-nowrap">{formatDate(m.updatedAt)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pager page={r.page} pageSize={r.pageSize} total={r.total} href={qs} />
    </div>
  );
}
