import type { Metadata } from "next";
import { listPublicUnits, listPublicWorks } from "@/server/services/public";
import { WorkCard } from "@/components/public/work-card";
import { Button, Empty, PageHeader, Select } from "@/components/ui";
import { ELEMENT_KINDS } from "@/lib/labels";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "设计成果" };

export default async function Works({ searchParams }: { searchParams: Promise<{ unit?: string; kind?: string }> }) {
  const sp = await searchParams;
  const units = await listPublicUnits();
  const unit = units.find((u) => u.slug === sp.unit);
  const works = await listPublicWorks({ unitId: unit?.id, kind: sp.kind || undefined });
  return (
    <main className="wrap py-8">
      <PageHeader title="设计成果" desc="所有已确权（含已停用）的设计元素。每项成果都有唯一的确权编号和公开溯源页。" />
      <form className="mb-6 flex flex-wrap items-end gap-3" method="get">
        <label className="min-w-40 flex-1 sm:flex-none">
          <span className="mb-1 block text-sm">所属单元</span>
          <Select name="unit" defaultValue={sp.unit ?? ""}>
            <option value="">全部单元</option>
            {units.map((u) => <option key={u.id} value={u.slug}>{u.name}</option>)}
          </Select>
        </label>
        <label className="min-w-40 flex-1 sm:flex-none">
          <span className="mb-1 block text-sm">元素类型</span>
          <Select name="kind" defaultValue={sp.kind ?? ""}>
            <option value="">全部类型</option>
            {Object.entries(ELEMENT_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </label>
        <Button type="submit">筛选</Button>
      </form>
      {works.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{works.map((w) => <WorkCard key={w.code} w={{ ...w, color: units.find((u) => u.slug === w.units[0]?.slug)?.themeColor ?? undefined }} />)}</div>
      ) : <Empty>没有符合条件的成果</Empty>}
    </main>
  );
}
