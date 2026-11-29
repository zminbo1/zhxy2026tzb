import { getActor } from "@/server/http";
import { hasRole } from "@/server/auth/actor";
import { prisma } from "@/server/db";
import { Notice, PageHeader } from "@/components/ui";
import { ClusterEditor, UnitEditor } from "./editors";

export default async function AdminUnits() {
  const a = (await getActor())!;
  if (!hasRole(a, "admin")) return <Notice tone="red">仅平台管理员可访问</Notice>;
  const clusters = await prisma.cluster.findMany({ orderBy: { sortOrder: "asc" }, include: { units: { orderBy: { sortOrder: "asc" }, include: { _count: { select: { materials: true } } } } } });
  const cl = clusters.map((c) => ({ id: c.id, name: c.name }));
  return (
    <div className="max-w-5xl">
      <PageHeader title="片区与单元" desc="支持多个片区；单元类型可以是行政村、社区或文旅点位。已有素材的单元不能删除，只能停用。" />
      {clusters.map((c) => (
        <section key={c.id} className="mb-8">
          <ClusterEditor c={{ id: c.id, name: c.name, slug: c.slug, motherBrandName: c.motherBrandName, intro: c.intro, sortOrder: c.sortOrder }} />
          <div className="mt-2 space-y-2">
            {c.units.map((u) => (
              <UnitEditor key={u.id} clusters={cl} u={{ id: u.id, clusterId: u.clusterId, type: u.type, name: u.name, slug: u.slug, intro: u.intro, themeColor: u.themeColor ?? "", devLevel: u.devLevel, functionTags: u.functionTags, sortOrder: u.sortOrder, enabled: u.enabled, materialCount: u._count.materials }} />
            ))}
            <UnitEditor clusters={cl} u={{ clusterId: c.id, type: "village", name: "", slug: "", intro: "", themeColor: "", devLevel: "unrated", functionTags: [], sortOrder: c.units.length + 1, enabled: true }} />
          </div>
        </section>
      ))}
      <ClusterEditor c={{ name: "", slug: "", motherBrandName: "", intro: "", sortOrder: clusters.length + 1 }} />
    </div>
  );
}
