import Link from "next/link";
import { notFound } from "next/navigation";
import { getActor } from "@/server/http";
import { inClusterScope } from "@/server/auth/actor";
import { getBindingDetail } from "@/server/services/bindings";
import { AppError } from "@/server/errors";
import { Badge, Card, Notice, PageHeader, Placeholder } from "@/components/ui";
import { BindingStatus } from "@/components/status";
import { FileList } from "@/components/file-list";
import { attributionText } from "@/lib/attribution";
import { AUTH_METHODS, ELEMENT_KINDS, LICENSE_LEVELS, USAGE_PURPOSES, label } from "@/lib/labels";
import { formatBp, formatDate, formatDateTime } from "@/lib/format";
import { ConfirmPanel, DisablePanel } from "./panels";
import { prisma } from "@/server/db";
import { getStory } from "@/server/services/story";
import { Provenance } from "@/components/story/provenance";
import { SplitFlow } from "@/components/story/split-flow";
import { BINDING_STATUS, MATERIAL_TYPES, REVENUE_CATEGORIES } from "@/lib/labels";

export default async function BindingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = (await getActor())!;
  let d;
  try {
    d = await getBindingDetail(a, id);
  } catch (e) {
    if (e instanceof AppError && (e.status === 403 || e.status === 404)) notFound();
    throw e;
  }
  const { binding: b, element: e } = d;
  const isReviewer = b.shares.every((s) => inClusterScope(a, "town_reviewer", s.unit.clusterId));
  const preview = d.files.find((f) => f.purpose === "preview" && f.thumbKey);
  const revenueLinks = await prisma.revenueBinding.findMany({ where: { bindingId: b.id, revenue: { deletedAt: null } }, include: { revenue: true } });
  const story = b.status === "active" && b.code ? await getStory(b.code) : null;
  const usageTotal = b.usages.reduce((x, u) => x + u.quantity, 0);
  return (
    <div className="max-w-[1400px]">
      <PageHeader
        title={<span>{b.code ? <span className="font-mono">{b.code}</span> : "绑定申请"} · {e.title}</span>}
        desc={<span className="inline-flex flex-wrap items-center gap-2"><BindingStatus s={b.status} /><Badge>{label(ELEMENT_KINDS, e.kind)}</Badge>{b.isCrossUnit && <Badge tone="amber">跨村共有</Badge>}{b.isLegacy && <Badge tone="blue">历史条目</Badge>}{b.code && <Link href={`/trace/${b.code}`} className="underline">打开公开溯源页</Link>}{b.code && <a href={`/api/v1/wxacode?type=trace&key=${b.code}`} className="underline">下载小程序码</a>}</span>}
      />
      {b.status === "active" && b.code && (
        <Notice tone="green" className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <span>已确权：<b className="font-mono">{b.code}</b>。溯源页和二维码已生效，可以印到包装上；之后每次使用都要登记。</span>
          <span className="flex flex-wrap gap-2">
            <Link href={`/trace/${b.code}`} className="inline-flex min-h-11 items-center rounded-lg bg-brand-600 px-4 text-white no-underline">打开溯源页</Link>
            <a href={`/api/v1/public/trace/${b.code}/qrcode?format=png&download=1`} className="inline-flex min-h-11 items-center rounded-lg bg-card px-4 no-underline ring-1 ring-line">下载二维码</a>
            {inClusterScope(a, "operator", b.shares[0]?.unit.clusterId ?? "") && <Link href="/console/usages" className="inline-flex min-h-11 items-center rounded-lg bg-card px-4 no-underline ring-1 ring-line">登记使用</Link>}
          </span>
        </Notice>
      )}
      <section className="mb-6" aria-label="来源关系">
        <Provenance
          d={{
            sources: e.sources.map((s) => ({
              id: s.materialId,
              code: s.material.code,
              title: s.material.title,
              unitName: s.material.unit.name,
              typeLabel: label(MATERIAL_TYPES, s.material.type),
              levelLabel: label(LICENSE_LEVELS, s.material.licenseLevel),
              attribution: attributionText(s.material),
              isPublicSymbol: s.material.isPublicSymbol,
              href: `/console/materials/${s.material.id}`,
            })),
            element: { title: e.title, kind: e.kind, kindLabel: label(ELEMENT_KINDS, e.kind), previewFileId: preview?.id ?? null, color: b.shares[0]?.unit.themeColor ?? undefined, href: `/console/elements/${e.id}` },
            shares: b.shares.map((s) => ({ name: s.unit.name, slug: s.unit.slug, sharePercent: s.sharePercent, color: s.unit.themeColor })),
            code: b.code,
            statusLabel: label(BINDING_STATUS, b.status),
            applications: [
              ...(usageTotal ? [{ label: `已登记使用 ${usageTotal} 次` }] : []),
              ...revenueLinks.map((r) => ({ label: `${r.revenue.code} ${label(REVENUE_CATEGORIES, r.revenue.category)} · ${r.revenue.period}`, href: inClusterScope(a, "operator", r.revenue.clusterId) || inClusterScope(a, "town_reviewer", r.revenue.clusterId) ? `/console/revenues/${r.revenue.id}` : undefined })),
            ],
          }}
        />
      </section>
      {story?.split && (
        <section className="mb-6 rounded-2xl bg-card p-5 ring-1 ring-line" aria-label="这件作品的收益分配">
          <h2 className="font-display text-xl font-black">这件作品的收益怎么分</h2>
          <p className="mb-4 text-sm text-muted">{story.split.revenueCode} · {story.split.period} · {story.split.source === "settlement" ? "来自已公示结算单" : "按现行规则试算，尚未出单"}{story.split.isDemo ? " · 演示数据" : ""}</p>
          <SplitFlow split={story.split} code={b.code!} title={e.title} />
        </section>
      )}
      {b.status === "disabled" && <Notice tone="red" className="mb-4">已于 {formatDate(b.disabledAt)} 停用：{b.disabledReason}</Notice>}
      {b.status === "rejected" && <Notice tone="red" className="mb-4">已驳回：{b.rejectReason}</Notice>}
      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/v1/files/${preview.id}/thumb?size=preview`} alt={e.title} className="w-full rounded-lg border border-line object-contain" />
          ) : <Placeholder label="无设计图" className="rounded-lg" />}
          <p className="mt-3 whitespace-pre-line text-sm">{e.description}</p>
          {e.externalUrl && <a className="mt-2 inline-block underline" href={e.externalUrl} target="_blank" rel="noopener noreferrer">外链 ↗</a>}
          {d.files.length > 0 && <div className="mt-3"><FileList files={d.files} /></div>}
        </Card>
        <div className="space-y-4">
          <Card>
            <h2 className="mb-2 font-bold">来源素材</h2>
            <ul className="space-y-2">
              {e.sources.map((s) => (
                <li key={s.materialId} className="rounded-lg bg-paper p-2">
                  <div className="flex flex-wrap items-center gap-1.5"><Link href={`/console/materials/${s.material.id}`} className="font-medium underline">{s.material.title}</Link><Badge>{s.material.unit.name}</Badge><Badge tone="green">{label(LICENSE_LEVELS, s.material.licenseLevel)}</Badge>{s.material.isPublicSymbol && <Badge tone="amber">公共符号</Badge>}</div>
                  <div className="text-sm text-muted">{s.material.code} · 署名：{attributionText(s.material)}</div>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm">元素预期用途：<b>{label(LICENSE_LEVELS, e.intendedLevel)}</b></p>
          </Card>
          <Card>
            <h2 className="mb-2 font-bold">单元份额</h2>
            <ul>{b.shares.map((s) => <li key={s.unitId}>{s.unit.name}：{formatBp(s.sharePercent)}</li>)}</ul>
            {b.shareAdjustReason && <p className="mt-1 text-sm text-muted">调整理由：{b.shareAdjustReason}</p>}
            {b.status !== "pending" && (
              <dl className="mt-3 grid grid-cols-[6rem_1fr] gap-1 text-sm">
                <dt className="text-muted">授权方式</dt><dd>{label(AUTH_METHODS, b.authMethod)}</dd>
                <dt className="text-muted">佐证</dt><dd>{b.evidenceNote ?? "—"}</dd>
                <dt className="text-muted">确权时间</dt><dd>{formatDateTime(b.confirmedAt)}</dd>
                <dt className="text-muted">内容摘要</dt><dd className="font-mono break-all">{b.contentHash}</dd>
              </dl>
            )}
            {d.evidence.length > 0 && <div className="mt-2"><FileList files={d.evidence} /></div>}
          </Card>
        </div>
      </div>

      {b.status === "pending" && isReviewer && (
        <ConfirmPanel
          id={b.id}
          shares={d.suggested.map((s) => ({ unitId: s.unitId, name: b.shares.find((x) => x.unitId === s.unitId)?.unit.name ?? s.unitId, sharePercent: s.sharePercent }))}
          duplicate={b.duplicateWarning ? ((b.duplicateInfoJson as { code: string; title: string; fileName: string }[] | null) ?? []) : []}
          isSelf={e.designerId === a.id}
        />
      )}
      {b.status === "active" && isReviewer && <DisablePanel id={b.id} />}

      <Card className="mt-4">
        <h2 className="mb-2 font-bold">最近使用记录（调用量）</h2>
        {b.usages.length === 0 ? <p className="text-muted">暂无</p> : (
          <ul className="space-y-1 text-sm">{b.usages.map((u) => <li key={u.id}>{formatDate(u.occurredAt)} · {label(USAGE_PURPOSES, u.purpose)} × {u.quantity} · {u.description}</li>)}</ul>
        )}
      </Card>
    </div>
  );
}
