import { getActor } from "@/server/http";
import { prisma } from "@/server/db";
import { hasRole } from "@/server/auth/actor";
import { ElementForm } from "@/components/element-form";
import { Notice, PageHeader } from "@/components/ui";

/** ?material= 从任务流水线“用它做设计”进来时，预先选好来源素材 */
export default async function NewElement({ searchParams }: { searchParams: Promise<{ material?: string }> }) {
  const a = (await getActor())!;
  const mid = (await searchParams).material;
  const m = mid ? await prisma.material.findFirst({ where: { id: mid, status: "in_library" }, include: { unit: true } }) : null;
  return (
    <div className="max-w-3xl">
      <PageHeader title="新建设计元素" desc={m ? <>来源素材已选好：<b>{m.title}</b>（{m.unit.name}）。所属村落由来源素材决定，不能手填。</> : "先选来源素材，所属村落由素材决定。"} />
      {hasRole(a, "designer") ? (
        <ElementForm
          initial={
            m
              ? {
                  title: "",
                  kind: "ip",
                  description: "",
                  intendedLevel: "L1",
                  externalUrl: "",
                  sources: [{ id: m.id, code: m.code, title: m.title, unitName: m.unit.name, licenseLevel: m.licenseLevel, isPublicSymbol: m.isPublicSymbol }],
                  previews: [],
                  sourceFiles: [],
                }
              : undefined
          }
        />
      ) : (
        <Notice tone="red">只有设计师可以上传设计元素</Notice>
      )}
    </div>
  );
}
