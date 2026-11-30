import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicUnit } from "@/server/services/public";
import { WorkCard } from "@/components/public/work-card";
import { Badge, Card, Empty } from "@/components/ui";
import { DEV_LEVELS, LICENSE_LEVEL_SHORT, MATERIAL_TYPES, UNIT_TYPES, label } from "@/lib/labels";

export const revalidate = 300;

type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const d = await getPublicUnit((await params).slug);
  return d ? { title: d.unit.name, description: d.unit.intro } : { title: "单元不存在" };
}

export default async function UnitPage({ params, searchParams }: P) {
  const { slug } = await params;
  const tab = (await searchParams).tab ?? "overview";
  const d = await getPublicUnit(slug);
  if (!d) notFound();
  const { unit } = d;
  const color = unit.themeColor ?? "#2f6553";
  const tabs = [
    ["overview", "概况"],
    ["materials", `文化素材（${d.materials.length}）`],
    ["works", `设计成果（${d.bindings.length}）`],
  ];
  return (
    <main>
      <section className="text-white" style={{ background: `linear-gradient(135deg, ${color}, ${color}d9)` }}>
        <div className="wrap py-8">
          <Link href="/units" className="text-sm text-white/85 underline">← {unit.cluster.name} · 全部单元</Link>
          <h1 className="font-display mt-2 text-5xl font-black">{unit.name}</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge className="bg-card/90 text-ink">{label(UNIT_TYPES, unit.type)}</Badge>
            <Badge className="bg-card/90 text-ink">开发级别：{label(DEV_LEVELS, unit.devLevel)}</Badge>
            {unit.functionTags.map((t) => <Badge key={t} className="bg-card/90 text-ink">{t}</Badge>)}
          </div>
        </div>
      </section>
      <div className="wrap">
        <nav className="flex gap-1 overflow-x-auto border-b border-line" aria-label="单元标签页">
          {tabs.map(([k, t]) => (
            <Link key={k} href={`/units/${slug}?tab=${k}`} aria-current={tab === k ? "page" : undefined}
              className={`min-h-11 shrink-0 border-b-2 px-4 py-3 no-underline ${tab === k ? "border-brand-600 font-bold text-brand-700" : "border-transparent text-muted"}`}>
              {t}
            </Link>
          ))}
        </nav>
        <div className="py-6">
          {tab === "overview" && (
            <Card>
              <h2 className="text-lg font-bold">独有资源</h2>
              <p className="mt-2 whitespace-pre-line">{unit.intro}</p>
              <p className="mt-4 text-sm text-muted">所属片区：{unit.cluster.name}（母品牌「{unit.cluster.motherBrandName}」）</p>
            </Card>
          )}
          {tab === "materials" && (d.materials.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {d.materials.map((m) => (
                <Card key={m.id} className="p-0 overflow-hidden">
                  {m.thumbFileId && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/v1/files/${m.thumbFileId}/thumb`} alt={m.title} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                  )}
                  <div className="p-4">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge>{label(MATERIAL_TYPES, m.type)}</Badge>
                      <Badge tone="green">{LICENSE_LEVEL_SHORT[m.licenseLevel]}</Badge>
                      {m.isPublicSymbol && <Badge tone="amber">公共文化符号</Badge>}
                    </div>
                    <div className="mt-2 font-bold">{m.title}</div>
                    <div className="mt-1 text-sm text-muted">署名：{m.attribution}</div>
                    {m.code && <div className="text-sm text-muted">素材编号：{m.code}</div>}
                  </div>
                </Card>
              ))}
            </div>
          ) : <Empty>暂无入库素材</Empty>)}
          {tab === "works" && (d.bindings.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{d.bindings.map((w) => <WorkCard key={w.code} w={{ ...w, color: unit.themeColor ?? undefined }} />)}</div>
          ) : <Empty>暂无确权成果</Empty>)}
        </div>
      </div>
    </main>
  );
}
