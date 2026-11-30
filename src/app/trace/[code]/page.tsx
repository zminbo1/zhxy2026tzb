import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { getTrace } from "@/server/services/public";
import { getStory } from "@/server/services/story";
import { Badge } from "@/components/ui";
import { HashText } from "@/components/public/hash-text";
import { Seal } from "@/components/brand/seal";
import { WorkCover } from "@/components/brand/work-cover";
import { StoryChain } from "@/components/story/story-chain";
import { SplitFlow } from "@/components/story/split-flow";
import { AUTH_METHODS, ELEMENT_KINDS, LEGAL_NOTICE, LICENSE_LEVELS, MATERIAL_TYPES, SETTLEMENT_STATUS, label } from "@/lib/labels";
import { formatBp, formatDate, formatDateTime, formatMoney } from "@/lib/format";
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
  const description = `来自${t.units.map((u) => u.name).join("、")}。设计确权记录，用于标注文化符号的来源与归属。`;
  const image = t.previews[0] ? `${appBaseUrl()}/api/v1/files/${t.previews[0]}/thumb?size=preview` : `${appBaseUrl()}/api/v1/public/trace/${t.code}/qrcode?format=png`;
  return {
    title,
    description,
    openGraph: { title, description, images: [image], type: "article" },
    alternates: { canonical: `/trace/${t.code}` },
  };
}

const yuan = (c: number) => formatMoney(c).replace(".00", "");

export default async function TracePage({ params }: P) {
  const raw = decodeURIComponent((await params).code);
  const story = await getStory(raw);
  if (!story) notFound();
  const t = story.trace;
  if (raw !== t.code) permanentRedirect(`/trace/${t.code}`);
  const qr = `/api/v1/public/trace/${t.code}/qrcode`;
  const attributions = [...new Set(t.sources.map((s) => s.attribution))];
  const s = story.split;
  const p = story.params;

  return (
    <main className="pb-6">
      {t.status === "disabled" && (
        <div className="wrap pt-4">
          <div className="rounded-2xl border-2 border-seal bg-seal-50 p-4 text-[#8f2a20]" role="alert">
            <div className="text-xl font-bold">此确权记录已停用</div>
            <div className="mt-1">停用日期：{formatDate(t.disabledAt)}{t.disabledReason ? `；原因：${t.disabledReason}` : ""}。编号与溯源记录永久保留，但该元素不再登记新的使用。</div>
          </div>
        </div>
      )}

      {/* ① 是什么、从哪来：手机首屏就要回答 */}
      <section className="wrap grid gap-6 pt-5 sm:pt-8 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
        <div className="order-2 lg:order-1">
          <div className="overflow-hidden rounded-2xl ring-1 ring-line">
            {t.previews.length ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/v1/files/${t.previews[0]}/thumb?size=preview`} alt={`${t.title} 设计图`} className="w-full bg-card object-contain" />
            ) : (
              <WorkCover title={t.title} kind={t.kind} color={t.units[0]?.themeColor ?? undefined} />
            )}
          </div>
          {t.previews.length > 1 && (
            <div className="mt-2 grid grid-cols-4 gap-2">
              {t.previews.slice(1, 5).map((pv) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={pv} src={`/api/v1/files/${pv}/thumb`} alt="设计图" className="aspect-square w-full rounded-lg object-cover" />
              ))}
            </div>
          )}
          {t.externalUrl && (
            <a href={t.externalUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-12 items-center rounded-full bg-brand-600 px-5 text-white no-underline">
              打开{label(ELEMENT_KINDS, t.kind)} ↗
            </a>
          )}
          {t.description && <p className="mt-3 text-muted">{t.description}</p>}
        </div>

        <div className="order-1 min-w-0 lg:order-2">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <span>设计确权记录</span>
            {t.isLegacy && <Badge tone="blue">历史条目</Badge>}
            {t.isCrossUnit && <Badge tone="amber">跨村共有</Badge>}
            <Badge tone="gray">{label(ELEMENT_KINDS, t.kind)}</Badge>
          </div>
          <div className="mt-2 flex items-start gap-4">
            <h1 className="min-w-0 flex-1">
              <span className="block font-mono text-xl font-bold text-seal sm:text-2xl">{t.code}</span>
              <span className="font-display mt-1 block text-[clamp(1.9rem,4vw,3.25rem)] leading-tight font-black">{t.title}</span>
            </h1>
            <Seal code={t.code} size={84} animate className="mt-1 hidden sm:block" />
          </div>

          {/* 最重要的一句话：来自哪个村、谁贡献 */}
          <section className="mt-5 rounded-2xl bg-card p-5 ring-2 ring-brand-600 sm:p-6" aria-label="归属">
            <div className="text-muted">这件作品来自</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              {t.units.map((u) => (
                <Link key={u.slug} href={`/units/${u.slug}`} className="font-display text-[2.6rem] leading-tight font-black text-brand-700 underline decoration-seal decoration-4 underline-offset-8">
                  {u.name}
                  {t.isCrossUnit && <span className="ml-1 text-xl font-medium text-muted">（{formatBp(u.sharePercent)}）</span>}
                </Link>
              ))}
            </div>
            <div className="mt-1 text-sm text-muted">{t.units[0]?.clusterName} · 烟岭河联村品牌</div>
            <div className="mt-4 text-muted">素材贡献（署名）</div>
            <div className="mt-0.5 text-xl font-bold">{attributions.join("；")}</div>
            {s && (
              <a href="#money" className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-paper px-4 py-3 no-underline ring-1 ring-line hover:ring-ink">
                <span>
                  收益回村：<b className="tabular text-brand-700">{yuan(s.collectiveCents)}</b> 归村集体 · <b className="tabular text-seal">{yuan(s.contributorCents)}</b> 归贡献村民
                  {s.isDemo && <span className="ml-1.5 rounded-sm bg-seal px-1 text-xs text-white">演示</span>}
                </span>
                <span aria-hidden>↓</span>
              </a>
            )}
          </section>

          <dl className="mt-4 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2.5 rounded-2xl bg-card p-5 ring-1 ring-line">
            <dt className="text-muted">授权方式</dt>
            <dd>{label(AUTH_METHODS, t.authMethod)}</dd>
            {t.evidenceNote && (<><dt className="text-muted">佐证</dt><dd className="text-sm">{t.evidenceNote}</dd></>)}
            <dt className="text-muted">确权时间</dt>
            <dd className="tabular">{t.isLegacy ? formatDate(t.confirmedAt) : formatDateTime(t.confirmedAt)}</dd>
            <dt className="text-muted">内容摘要值</dt>
            <dd><HashText hash={t.contentHash ?? ""} /><div className="text-xs text-muted">SHA-256{t.isLegacy ? "（历史条目：按“编号＋名称＋外链”计算）" : "（元素全部文件摘要）"}，文件一改，摘要就变</div></dd>
          </dl>
        </div>
      </section>

      {/* 手机端吸顶跳转条 */}
      <nav className="sticky top-[60px] z-20 mt-6 border-y border-line bg-paper/95 backdrop-blur lg:hidden" aria-label="本页导航">
        <div className="wrap grid grid-cols-3 text-center">
          <a href="#chain" className="py-3 font-medium no-underline">① 来龙去脉</a>
          <a href="#money" className="py-3 font-medium no-underline">② 钱怎么分</a>
          <a href="#sources" className="py-3 font-medium no-underline">③ 来源素材</a>
        </div>
      </nav>

      {/* ② 来龙去脉 */}
      <section id="chain" className="wrap scroll-mt-32 pt-10 lg:pt-14">
        <h2 className="font-display text-[clamp(1.6rem,2.6vw,2.4rem)] font-black">从一份素材到一件作品</h2>
        <p className="mt-1 text-muted">每一站都有记录：谁交的、谁审的、谁设计的、谁确认的、用在了哪里。</p>
        <div className="mt-6">
          <StoryChain story={story} cover={false} />
        </div>
      </section>

      {/* ③ 钱怎么分 */}
      <section id="money" className="wrap scroll-mt-32 pt-12 lg:pt-16">
        <h2 className="font-display text-[clamp(1.6rem,2.6vw,2.4rem)] font-black">收益怎么回到村里</h2>
        {s ? (
          <>
            <p className="mt-1 text-muted">
              {s.revenueDescription.replace(/（演示数据[^）]*）/, "")} · {s.revenueCode} · {s.period}
              {s.source === "settlement" ? ` · 已公示（${label(SETTLEMENT_STATUS, s.settlementStatus)}）` : " · 按现行规则试算，尚未出单"}
              {s.isDemo && <span className="ml-2 rounded-sm bg-seal px-1.5 py-0.5 text-sm text-white">演示数据</span>}
            </p>
            <div className="mt-6">
              <SplitFlow split={s} code={t.code} title={t.title} />
            </div>
          </>
        ) : (
          <div className="mt-4 rounded-2xl bg-card p-6 ring-1 ring-line">
            <p>这件作品还没有登记收益。一旦被用在产品、线路或课程上产生收益，按季度结算：</p>
            {p && (
              <p className="font-display mt-3 text-2xl font-black">
                村集体 <span className="text-brand-600">{formatBp(p.collectiveBp)}</span>（其中文化基金 {formatBp(p.fundBp)}）· 贡献村民 <span className="text-seal">{formatBp(p.contributorBp)}</span> · 运营主体 {formatBp(p.operatorBp)}
              </p>
            )}
            <p className="mt-2 text-sm text-muted">结算单公示 {p?.publicityDays ?? 7} 天，可提异议；公示栏只公布各村汇总，不公布个人姓名和金额。</p>
          </div>
        )}
      </section>

      {/* ④ 来源素材 + 二维码 */}
      <section id="sources" className="wrap grid scroll-mt-32 gap-6 pt-12 lg:grid-cols-[1.6fr_1fr] lg:pt-16">
        <div>
          <h2 className="font-display text-[clamp(1.6rem,2.6vw,2.4rem)] font-black">来源素材</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {t.sources.map((src, i) => (
              <div key={i} className="rounded-2xl bg-card p-5 ring-1 ring-line">
                <div className="flex flex-wrap gap-1.5">
                  <Badge>{label(MATERIAL_TYPES, src.type)}</Badge>
                  <Badge tone="green">{label(LICENSE_LEVELS, src.licenseLevel)}</Badge>
                  <Badge tone={src.license === "CC_BY_SA" ? "amber" : "gray"}>{src.license === "CC_BY_SA" ? "CC BY-SA 4.0" : "授权使用"}</Badge>
                </div>
                <div className="font-display mt-2 text-lg font-bold">{src.title}</div>
                <div className="mt-1 text-sm text-muted">所属：{src.unitName}　{src.code ? `素材编号：${src.code}` : ""}</div>
                <div className="text-sm">署名：{src.attribution}</div>
              </div>
            ))}
          </div>
        </div>
        <section className="rounded-2xl bg-card p-5 ring-1 ring-line" aria-label="二维码">
          <h2 className="font-display text-xl font-black">溯源二维码</h2>
          <div className="mt-3 flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${qr}?format=svg`} alt={`${t.code} 溯源二维码`} width={136} height={136} className="h-34 w-34 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm text-muted">印在包装、展板和产品上，扫码直达本页。地址永久不变。</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <a href={`${qr}?format=png&download=1`} className="inline-flex min-h-11 items-center rounded-lg px-3 no-underline ring-1 ring-line hover:ring-ink" download>下载 PNG</a>
                <a href={`${qr}?format=svg&download=1`} className="inline-flex min-h-11 items-center rounded-lg px-3 no-underline ring-1 ring-line hover:ring-ink" download>下载 SVG</a>
              </div>
            </div>
          </div>
        </section>
      </section>

      <p className="wrap mt-10">
        <span className="block rounded-2xl bg-paper-2 p-4 font-medium">{LEGAL_NOTICE}</span>
      </p>
    </main>
  );
}
