import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { getTrace } from "@/server/services/public";
import { Badge, Placeholder } from "@/components/ui";
import { HashText } from "@/components/public/hash-text";
import { AUTH_METHODS, ELEMENT_KINDS, LEGAL_NOTICE, LICENSE_LEVELS, MATERIAL_TYPES, label } from "@/lib/labels";
import { formatBp, formatDate, formatDateTime } from "@/lib/format";
import { appBaseUrl } from "@/server/url";

// 溯源页服务端渲染并缓存（NFR-03）；绑定状态变化时主动刷新（revalidatePath）
export const revalidate = 300;
export const dynamicParams = true;
export async function generateStaticParams() {
  return [];
}

type P = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTrace((await params).code);
  if (!t) return { title: "确权编号不存在" };
  const title = `${t.code} ${t.title}`;
  const description = `所属：${t.units.map((u) => u.name).join("、")}。设计确权记录，用于标注文化符号的来源与归属。`;
  const image = t.previews[0] ? `${appBaseUrl()}/api/v1/files/${t.previews[0]}/thumb?size=preview` : `${appBaseUrl()}/api/v1/public/trace/${t.code}/qrcode?format=png`;
  return {
    title,
    description,
    openGraph: { title, description, images: [image], type: "article" },
    alternates: { canonical: `/trace/${t.code}` },
  };
}

export default async function TracePage({ params }: P) {
  const raw = decodeURIComponent((await params).code);
  const t = await getTrace(raw);
  if (!t) notFound();
  if (raw !== t.code) permanentRedirect(`/trace/${t.code}`);
  const primary = t.units[0];
  const qr = `/api/v1/public/trace/${t.code}/qrcode`;
  const attributions = [...new Set(t.sources.map((s) => s.attribution))];

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      {t.status === "disabled" && (
        <div className="mb-4 rounded-xl border-2 border-[#a3362b] bg-[#fdecea] p-4 text-[#8f2a20]" role="alert">
          <div className="text-xl font-bold">此确权记录已停用</div>
          <div className="mt-1">停用日期：{formatDate(t.disabledAt)}{t.disabledReason ? `；原因：${t.disabledReason}` : ""}。编号与溯源记录永久保留，但该元素不再登记新的使用。</div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <span>设计确权记录</span>
        {t.isLegacy && <Badge tone="blue">历史条目</Badge>}
        {t.isCrossUnit && <Badge tone="amber">跨村共有</Badge>}
      </div>
      <h1 className="mt-1 text-3xl font-bold sm:text-4xl">
        <span className="font-mono text-brand-700">{t.code}</span>
        <span className="mt-1 block text-2xl sm:text-3xl">{t.title}</span>
      </h1>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div>
          {t.previews.length ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/v1/files/${t.previews[0]}/thumb?size=preview`} alt={`${t.title} 设计图`} className="w-full rounded-xl border border-line bg-white object-contain" />
          ) : (
            <Placeholder label={`${t.code} · 设计图待补`} className="rounded-xl border border-line" />
          )}
          {t.previews.length > 1 && (
            <div className="mt-2 grid grid-cols-4 gap-2">
              {t.previews.slice(1, 5).map((p) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={p} src={`/api/v1/files/${p}/thumb`} alt="设计图" className="aspect-square w-full rounded-lg object-cover" />
              ))}
            </div>
          )}
          {t.externalUrl && (
            <a href={t.externalUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-brand-600 px-4 text-white no-underline">
              打开{label(ELEMENT_KINDS, t.kind)} ↗
            </a>
          )}
          {t.description && <p className="mt-3 text-muted">{t.description}</p>}
        </div>

        <div className="space-y-4">
          {/* 可信：突出“所属村落”和“署名” */}
          <section className="rounded-xl border-2 border-brand-600 bg-white p-5" aria-label="归属">
            <div className="text-sm text-muted">所属村落</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              {t.units.map((u) => (
                <Link key={u.slug} href={`/units/${u.slug}`} className="text-3xl font-bold text-brand-700 underline decoration-2 underline-offset-4">
                  {u.name}
                  {t.isCrossUnit && <span className="ml-1 text-lg font-medium text-muted">（{formatBp(u.sharePercent)}）</span>}
                </Link>
              ))}
            </div>
            <div className="mt-1 text-sm text-muted">{primary?.clusterName}</div>
            <div className="mt-4 text-sm text-muted">署名</div>
            <div className="mt-1 text-xl font-bold">{attributions.join("；")}</div>
          </section>

          <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 rounded-xl border border-line bg-white p-5">
            <dt className="text-muted">元素类型</dt>
            <dd>{label(ELEMENT_KINDS, t.kind)}</dd>
            <dt className="text-muted">授权方式</dt>
            <dd>{label(AUTH_METHODS, t.authMethod)}</dd>
            {t.evidenceNote && (<><dt className="text-muted">佐证</dt><dd className="text-sm">{t.evidenceNote}</dd></>)}
            <dt className="text-muted">确权时间</dt>
            <dd className="tabular">{t.isLegacy ? formatDate(t.confirmedAt) : formatDateTime(t.confirmedAt)}</dd>
            <dt className="text-muted">内容摘要值</dt>
            <dd><HashText hash={t.contentHash ?? ""} /><div className="text-xs text-muted">SHA-256{t.isLegacy ? "（历史条目：按“编号＋名称＋外链”计算）" : "（元素全部文件摘要）"}</div></dd>
          </dl>

          <section className="rounded-xl border border-line bg-white p-5" aria-label="二维码">
            <div className="flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${qr}?format=svg`} alt={`${t.code} 溯源二维码`} width={128} height={128} className="h-32 w-32 shrink-0" />
              <div className="min-w-0">
                <div className="font-medium">溯源二维码</div>
                <p className="text-sm text-muted">可印在包装、展板和产品上，扫码直达本页。</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a href={`${qr}?format=png&download=1`} className="inline-flex min-h-11 items-center rounded-lg border border-line px-3 no-underline hover:bg-brand-50" download>下载 PNG</a>
                  <a href={`${qr}?format=svg&download=1`} className="inline-flex min-h-11 items-center rounded-lg border border-line px-3 no-underline hover:bg-brand-50" download>下载 SVG</a>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      <section className="mt-8">
        <h2 className="text-xl font-bold">来源素材</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {t.sources.map((s, i) => (
            <div key={i} className="rounded-xl border border-line bg-white p-4">
              <div className="flex flex-wrap gap-1.5">
                <Badge>{label(MATERIAL_TYPES, s.type)}</Badge>
                <Badge tone="green">{label(LICENSE_LEVELS, s.licenseLevel)}</Badge>
                <Badge tone={s.license === "CC_BY_SA" ? "amber" : "gray"}>{s.license === "CC_BY_SA" ? "CC BY-SA 4.0" : "授权使用"}</Badge>
              </div>
              <div className="mt-2 font-bold">{s.title}</div>
              <div className="mt-1 text-sm text-muted">所属：{s.unitName}　{s.code ? `素材编号：${s.code}` : ""}</div>
              <div className="text-sm">署名：{s.attribution}</div>
            </div>
          ))}
        </div>
      </section>

      <p className="mt-8 rounded-xl border border-line bg-white p-4 font-medium">{LEGAL_NOTICE}</p>
    </main>
  );
}
