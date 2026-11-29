import { pageActor } from "@/server/page-auth";
import { getMaterial } from "@/server/services/materials";
import { MaterialDetail } from "@/components/material-detail";
import { LinkButton, Notice, PageHeader } from "@/components/ui";
import { AppError } from "@/server/errors";
import { notFound } from "next/navigation";

export default async function MyMaterial({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ submitted?: string }> }) {
  const { id } = await params;
  const a = await pageActor(`/me/materials/${id}`);
  const submitted = (await searchParams).submitted;
  let d;
  try {
    d = await getMaterial(a, id);
  } catch (e) {
    if (e instanceof AppError && (e.status === 404 || e.status === 403)) notFound();
    throw e;
  }
  const m = d.material;
  return (
    <main>
      {submitted && <Notice tone="green" className="mb-4">提交成功！素材编号 {m.code}。审核结果会通过“消息”通知您。</Notice>}
      <PageHeader
        title="素材详情"
        actions={m.status === "draft" && m.submittedById === a.id ? <LinkButton href={`/me/materials/new?id=${m.id}`}>继续编辑并提交</LinkButton> : undefined}
      />
      <MaterialDetail d={d} />
    </main>
  );
}
