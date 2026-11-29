import Link from "next/link";
import { notFound } from "next/navigation";
import { getActor } from "@/server/http";
import { getElement, validateBinding } from "@/server/services/bindings";
import { prisma } from "@/server/db";
import { AppError } from "@/server/errors";
import { ElementForm } from "@/components/element-form";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { BindingStatus, ElementStatus } from "@/components/status";
import { FileList } from "@/components/file-list";
import { ELEMENT_KINDS, label } from "@/lib/labels";
import { formatBp, formatDateTime } from "@/lib/format";
import { RequestBindingButton } from "./request-button";

export default async function ElementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = (await getActor())!;
  let d;
  try {
    d = await getElement(a, id);
  } catch (e) {
    if (e instanceof AppError && (e.status === 403 || e.status === 404)) notFound();
    throw e;
  }
  const e = d.element;
  const mine = e.designerId === a.id;
  const toUp = (f: (typeof d.files)[number]) => ({ id: f.id, originalName: f.originalName, mime: f.mime, size: f.size, hasThumb: !!f.thumbKey });
  const check = e.status === "draft" ? await validateBinding(prisma, e) : null;
  return (
    <div className="max-w-4xl">
      <PageHeader title={e.title} desc={<span className="inline-flex flex-wrap items-center gap-2"><ElementStatus s={e.status} /><Badge>{label(ELEMENT_KINDS, e.kind)}</Badge><span>预期用途 {e.intendedLevel}</span></span>} />
      {e.status === "draft" && mine && (
        <Card className="mb-4 border-brand-500">
          <h2 className="text-lg font-bold">发起“素材—元素—村落”绑定</h2>
          {check && check.issues.length > 0 ? (
            <Notice tone="red" className="mt-2">暂不能发起绑定：<ul className="list-disc pl-5">{check.issues.map((i, k) => <li key={k}>{i.message}</li>)}</ul></Notice>
          ) : (
            <p className="mt-1 text-muted">校验通过：来源素材均已入库且授权级别覆盖用途。所属村落及份额由系统按来源素材自动计算。</p>
          )}
          {check && check.duplicates.length > 0 && <Notice tone="amber" className="mt-2">疑似重复：与 {check.duplicates.map((x) => `${x.code}「${x.title}」`).join("、")} 的文件相同，镇级审核员确认前需要核对。</Notice>}
          <div className="mt-3"><RequestBindingButton id={e.id} disabled={!!check?.issues.length} /></div>
        </Card>
      )}
      {e.bindings.length > 0 && (
        <Card className="mb-4">
          <h2 className="mb-2 font-bold">确权记录</h2>
          <ul className="space-y-2">
            {e.bindings.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-2">
                <BindingStatus s={b.status} />
                {b.code ? <Link href={`/trace/${b.code}`} className="font-mono underline">{b.code}</Link> : <span>待确认</span>}
                <span className="text-sm">{b.shares.map((s) => `${s.unit.name} ${formatBp(s.sharePercent)}`).join("、")}</span>
                <span className="text-sm text-muted">申请于 {formatDateTime(b.requestedAt)}</span>
                {b.rejectReason && <span className="text-sm text-[#a3362b]">驳回原因：{b.rejectReason}</span>}
                <Link href={`/console/bindings/${b.id}`} className="text-sm underline">详情</Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {e.status === "draft" && mine ? (
        <ElementForm
          initial={{
            id: e.id,
            title: e.title,
            kind: e.kind,
            description: e.description,
            intendedLevel: e.intendedLevel,
            externalUrl: e.externalUrl ?? "",
            sources: e.sources.map((s) => ({ id: s.material.id, code: s.material.code, title: s.material.title, unitName: s.material.unit.name, licenseLevel: s.material.licenseLevel, isPublicSymbol: s.material.isPublicSymbol })),
            previews: d.files.filter((f) => f.purpose === "preview").map(toUp),
            sourceFiles: d.files.filter((f) => f.purpose === "source").map(toUp),
          }}
        />
      ) : (
        <Card>
          <p className="whitespace-pre-line">{e.description || "（无说明）"}</p>
          <h3 className="mt-4 mb-2 font-bold">来源素材</h3>
          <ul className="space-y-1">{e.sources.map((s) => <li key={s.materialId}>{s.material.code} · {s.material.unit.name} · {s.material.title}（{s.material.licenseLevel}）</li>)}</ul>
          {d.files.length > 0 && <><h3 className="mt-4 mb-2 font-bold">文件</h3><FileList files={d.files} /></>}
          {e.status !== "draft" && <p className="mt-4 text-sm text-muted">已发起绑定或已确权的元素不能直接修改；如需变更，请由镇级审核员停用后新建。</p>}
        </Card>
      )}
    </div>
  );
}
