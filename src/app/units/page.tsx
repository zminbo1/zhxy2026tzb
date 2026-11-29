import type { Metadata } from "next";
import { listPublicUnits } from "@/server/services/public";
import { UnitCard } from "@/components/public/unit-card";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "村落与单元" };

export default async function Units() {
  const units = await listPublicUnits();
  const groups = new Map<string, typeof units>();
  for (const u of units) groups.set(u.cluster.name, [...(groups.get(u.cluster.name) ?? []), u]);
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <PageHeader title="村落与单元" desc="每个单元对应一个子品牌；点进去查看文化素材和已确权的设计元素。" />
      {[...groups.entries()].map(([name, list]) => (
        <section key={name} className="mb-8">
          <h2 className="mb-3 text-xl font-bold">{name}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {list.map((u) => <UnitCard key={u.id} u={{ ...u, bindingCount: u._count.bindingShares }} />)}
          </div>
        </section>
      ))}
    </main>
  );
}
