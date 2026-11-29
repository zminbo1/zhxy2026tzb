import Link from "next/link";
import { getActor } from "@/server/http";
import { listElements } from "@/server/services/bindings";
import { Empty, LinkButton, PageHeader, Table, Td, Th } from "@/components/ui";
import { BindingStatus, ElementStatus } from "@/components/status";
import { ELEMENT_KINDS, label } from "@/lib/labels";
import { formatDate } from "@/lib/format";

export default async function Elements() {
  const a = (await getActor())!;
  const items = await listElements(a, { mine: true });
  return (
    <div>
      <PageHeader title="我的设计元素" desc="上传设计稿并关联来源素材，然后发起“素材—元素—村落”绑定。" actions={<LinkButton href="/console/elements/new">新建元素</LinkButton>} />
      {items.length === 0 ? <Empty>还没有设计元素</Empty> : (
        <Table>
          <thead><tr><Th>名称</Th><Th>类型</Th><Th>预期用途</Th><Th>来源素材</Th><Th>状态</Th><Th>确权</Th><Th>更新</Th></tr></thead>
          <tbody>
            {items.map((e) => {
              const b = e.bindings[0];
              return (
                <tr key={e.id}>
                  <Td><Link href={`/console/elements/${e.id}`} className="font-medium underline">{e.title}</Link></Td>
                  <Td>{label(ELEMENT_KINDS, e.kind)}</Td>
                  <Td>{e.intendedLevel}</Td>
                  <Td className="text-sm">{e.sources.map((s) => `${s.material.unit.name}·${s.material.title}`).join("；")}</Td>
                  <Td><ElementStatus s={e.status} /></Td>
                  <Td>{b ? <span className="inline-flex items-center gap-1">{b.code && <Link href={`/trace/${b.code}`} className="font-mono underline">{b.code}</Link>}<BindingStatus s={b.status} /></span> : "—"}</Td>
                  <Td className="text-sm">{formatDate(e.updatedAt)}</Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </div>
  );
}
