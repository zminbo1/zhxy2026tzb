import Link from "next/link";
import { getDefaultCluster, homeStats, listPublicNotices, listPublicUnits, listPublicWorks } from "@/server/services/public";
import { FEATURED_CODE, getStory } from "@/server/services/story";
import { TraceSearch } from "@/components/public/trace-search";
import { WorkCard } from "@/components/public/work-card";
import { Empty } from "@/components/ui";
import { Seal } from "@/components/brand/seal";
import { ShootMascot } from "@/components/brand/mascot";
import { RiverMap } from "@/components/brand/river-map";
import { StoryChain } from "@/components/story/story-chain";
import { SplitFlow } from "@/components/story/split-flow";
import { formatDate, formatMoney } from "@/lib/format";
import { SETTLEMENT_STATUS, label } from "@/lib/labels";

export const dynamic = "force-dynamic";

const yuan = (c: number) => formatMoney(c).replace(".00", "");

export default async function Home() {
  const cluster = await getDefaultCluster();
  if (!cluster) return <main className="wrap py-10"><Empty>尚未导入片区数据，请运行种子脚本。</Empty></main>;
  const [units, works, notices, stats, story] = await Promise.all([
    listPublicUnits(cluster.id),
    listPublicWorks({ status: "active", take: 8 }),
    listPublicNotices(1),
    homeStats(cluster.id),
    getStory(FEATURED_CODE()),
  ]);
  const latest = notices[0];
  const villages = units.filter((u) => u.type === "village").map((u) => ({ slug: u.slug, name: u.name, themeColor: u.themeColor, bindingCount: u._count.bindingShares }));
  const t = story?.trace;
  const home = t?.units[0];
  const s = story?.split;
  const qr = t ? `/api/v1/public/trace/${t.code}/qrcode?format=svg` : null;

  return (
    <main>
      {/* ───────── 第一屏：一句话 + 一件作品 + 一个码 + 一条河 ───────── */}
      <section className="relative overflow-hidden">
        <MountainInk />
        <div className="wrap relative grid items-center gap-10 pt-8 pb-0 lg:grid-cols-[1.25fr_1fr] lg:pt-10 xl:gap-16">
          <div className="min-w-0 animate-rise">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[1.05rem] text-muted">
              <span className="font-medium text-brand-700">{cluster.name} · 烟岭河十村</span>
              <span aria-hidden>／</span>
              <span>联村品牌设计确权平台</span>
            </p>
            <h1 className="font-display mt-4 text-[clamp(2.5rem,4.6vw,5.6rem)] leading-[1.1] font-black tracking-tight">
              村民的<span className="relative inline-block text-seal">一颗笋<Underline /></span>，
              <br />
              成了十村的品牌，
              <br />
              <span className="text-brand-600">钱回到村里。</span>
            </h1>
            <ol className="mt-8 grid max-w-3xl grid-cols-2 gap-2 sm:grid-cols-4" aria-label="平台做什么">
              {[
                ["交素材", "村民拍照、录音、讲故事"],
                ["设计确权", "素材—元素—村落唯一绑定"],
                ["扫码溯源", "一码查到来自哪个村、谁"],
                ["按季分账", "收益算式公开，回村回人"],
              ].map(([a, b], i) => (
                <li key={a} className="rounded-xl bg-card/80 px-4 py-3 ring-1 ring-line">
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-lg font-black text-seal">{i + 1}</span>
                    <span className="font-display text-xl font-bold">{a}</span>
                  </div>
                  <div className="mt-0.5 text-sm leading-snug text-muted">{b}</div>
                </li>
              ))}
            </ol>
            <dl className="mt-7 flex flex-wrap gap-x-10 gap-y-3">
              {[
                [String(stats.units), "个村落 / 单元"],
                [String(stats.materials), "份入库文化素材"],
                [String(stats.bindings), "件已确权设计元素"],
              ].map(([v, l]) => (
                <div key={l}>
                  <dt className="sr-only">{l}</dt>
                  <dd className="flex items-baseline gap-2">
                    <span className="font-display tabular text-5xl font-black">{v}</span>
                    <span className="text-muted">{l}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {t && qr && (
            <div className="relative mx-auto w-full max-w-[560px] animate-rise [animation-delay:150ms]">
              <div className="relative rounded-[2rem] bg-[linear-gradient(165deg,#e9dfc8,#dccfb0)] p-6 shadow-[0_30px_60px_-30px_rgba(60,40,10,0.45)] ring-1 ring-[#cbbd9a]">
                {/* 礼盒：包装上印着确权码 */}
                <div className="relative flex items-end gap-4">
                  <ShootMascot wave className="h-[190px] w-[152px] shrink-0 drop-shadow-sm sm:h-[300px] sm:w-[240px] xl:h-[340px] xl:w-[272px]" />
                  <div className="mb-4 min-w-0 pr-2">
                    <div className="text-sm text-[#6b5a3a]">代表作品</div>
                    <div className="font-display text-xl leading-tight font-black text-balance sm:text-[1.65rem]">{t.title}</div>
                    <div className="mt-2 text-[1.05rem]">
                      来自 <b className="font-display text-2xl text-seal">{t.units.map((u) => u.name).join("、")}</b>
                    </div>
                    <div className="mt-1 text-sm text-[#6b5a3a]">{t.sources[0]?.attribution}</div>
                  </div>
                  <Seal code={t.code} size={96} animate className="absolute -top-3 right-0 hidden [animation-delay:700ms] sm:block" />
                </div>
                <p className="absolute top-5 left-6 rounded-sm bg-card/80 px-1.5 text-xs text-muted">示意插画 · 正式 IP 设计图待补</p>
                {/* 扫码卡：现场评委用手机扫 */}
                <Link href={`/trace/${t.code}`} className="mt-2 flex flex-col items-center gap-4 rounded-2xl bg-card p-4 no-underline shadow-lg ring-1 ring-line sm:flex-row sm:gap-5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qr} alt={`${t.code} 溯源二维码`} width={200} height={200} className="h-[200px] w-[200px] shrink-0 sm:h-[168px] sm:w-[168px] xl:h-[200px] xl:w-[200px]" />
                  <div className="min-w-0">
                    <div className="font-display text-[1.75rem] leading-tight font-black">
                      扫一扫
                      <br />
                      看它从哪来
                    </div>
                    <p className="mt-2 text-muted">包装上印的就是这个码。手机扫码，直达溯源页：来自哪个村、谁贡献、收益怎么分。</p>
                    <p className="mt-2 font-mono text-lg font-bold text-seal">{t.code}</p>
                  </div>
                </Link>
              </div>
            </div>
          )}
        </div>
        <div className="wrap relative -mt-2 hidden sm:block">
          <RiverMap units={villages} highlight={home?.slug} className="h-auto w-full" />
        </div>
      </section>

      {/* ───────── 第二屏：一件作品的来龙去脉 ───────── */}
      {story && t && (
        <section className="border-y border-line bg-card/60 py-16" aria-labelledby="chain-title">
          <div className="wrap">
            <SectionHead
              no={`壹 · ${t.code} ${t.title}`}
              id="chain-title"
              title="一件作品的来龙去脉"
              desc="从村民交的一份素材，到联村品牌的设计元素，再到印在礼盒上、产生收益——每一站都有记录，扫码都能查到。"
              action={<Link href={`/trace/${t.code}`} className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-paper no-underline hover:bg-brand-700">打开完整溯源页 →</Link>}
            />
            <div className="mt-10">
              <StoryChain story={story} />
            </div>
          </div>
        </section>
      )}

      {/* ───────── 第三屏：这笔钱怎么分（深色） ───────── */}
      {story && t && s && (
        <section className="bg-ink py-16 text-[#f3ecdc]" aria-labelledby="split-title">
          <div className="wrap">
            <SectionHead
              dark
              no="贰"
              id="split-title"
              title={<>一笔 {yuan(s.incomeCents)} 的授权，怎么分回村里？</>}
              desc={
                <>
                  {s.revenueDescription.replace(/（演示数据[^）]*）/, "")} · {s.clusterName} {s.period}
                  {s.source === "settlement" ? ` · 来自已公示结算单（${label(SETTLEMENT_STATUS, s.settlementStatus)}）` : " · 按现行规则试算，尚未出单"}
                  {s.isDemo && <span className="ml-2 rounded-sm bg-seal px-1.5 py-0.5 text-sm text-white">演示数据</span>}
                </>
              }
            />
            <div className="mt-10">
              <SplitFlow split={s} code={t.code} title={t.title} dark />
            </div>
          </div>
        </section>
      )}

      {/* ───────── 第四屏：十村与作品墙 ───────── */}
      <section className="py-16" aria-labelledby="works-title">
        <div className="wrap">
          <SectionHead
            no="叁"
            id="works-title"
            title="十村同源，各有其名"
            desc="同属烟岭河流域、同承客家文脉、同产丝苗米与麻竹笋。每一件确权作品都写清归哪个村。"
            action={<Link href="/works" className="inline-flex min-h-11 items-center rounded-full px-5 no-underline ring-1 ring-ink hover:bg-paper-2">全部设计成果</Link>}
          />
          {works.length ? (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {works.map((w) => (
                <WorkCard key={w.code} w={{ ...w, color: units.find((u) => u.slug === w.units[0]?.slug)?.themeColor ?? undefined }} />
              ))}
            </div>
          ) : (
            <div className="mt-6"><Empty>暂无确权成果</Empty></div>
          )}
        </div>
      </section>

      {/* ───────── 第五屏：三个承诺 + 公示 + 怎么参与 ───────── */}
      <section className="pb-6" aria-labelledby="promise-title">
        <div className="wrap grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="min-w-0 rounded-3xl bg-brand-700 p-6 text-white sm:p-10">
            <h2 id="promise-title" className="font-display text-3xl font-black">平台的三个承诺</h2>
            <ul className="mt-6 space-y-5">
              {[
                ["每件作品说得清归哪个村", "所属村落由来源素材决定，设计师不能手填；跨村共有按份额写明。"],
                ["每一分钱都有算式", "收益 − 成本 → 按作品拆 → 三方分配 → 文化基金，每条分配行保存算式，公示期可提异议。"],
                ["溯源地址永久不变", "编号永不重用；停用后溯源页保留并醒目提示；印在产品上的码长期有效。"],
              ].map(([a, b], i) => (
                <li key={a} className="flex gap-4">
                  <span className="font-display flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-seal text-lg font-black">{i + 1}</span>
                  <div>
                    <div className="font-display text-xl font-bold">{a}</div>
                    <div className="mt-1 text-[#cfe2d5]">{b}</div>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm text-[#cfe2d5]">设计确权编号用于标注文化符号的来源与归属，不是著作权或商标登记。</p>
          </div>
          <div className="grid min-w-0 gap-6">
            <div className="min-w-0 rounded-3xl bg-card p-6 ring-1 ring-line sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-black">收益公示</h2>
                <Link href="/notices" className="underline">公示栏</Link>
              </div>
              {latest ? (
                <div className="mt-4">
                  <div className="text-muted">{latest.clusterName} {latest.period} v{latest.version} · {label(SETTLEMENT_STATUS, latest.status)} · 公示截止 {formatDate(latest.publicityEndsAt)}</div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <MiniStat label="可分配" value={yuan(latest.distributableCents)} />
                    <MiniStat label="村集体合计" value={yuan(latest.perUnit.reduce((x, u) => x + u.collectiveCents, 0))} tone="text-brand-600" />
                    <MiniStat label={`贡献村民 ${latest.contributorCount} 人`} value={yuan(latest.contributorCents)} tone="text-seal" />
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-muted">本季度结算单出单后，在这里公示各村汇总（不公布个人姓名和金额）。</p>
              )}
            </div>
            <div className="min-w-0 rounded-3xl bg-card p-6 ring-1 ring-line sm:p-8">
              <h2 className="font-display text-2xl font-black">查一件作品</h2>
              <p className="mt-1 text-muted">扫产品上的二维码，或输入确权编号。</p>
              <div className="mt-4"><TraceSearch big /></div>
              <div className="mt-5 grid grid-cols-1 gap-2 text-center text-sm sm:grid-cols-3">
                <Link href="/me/materials/new" className="rounded-xl bg-paper px-2 py-3 no-underline ring-1 ring-line hover:ring-ink"><b className="block text-base">我是村民</b>交一份素材</Link>
                <Link href="/console" className="rounded-xl bg-paper px-2 py-3 no-underline ring-1 ring-line hover:ring-ink"><b className="block text-base">村 / 镇干部</b>审核与确认</Link>
                <Link href="/console" className="rounded-xl bg-paper px-2 py-3 no-underline ring-1 ring-line hover:ring-ink"><b className="block text-base">设计与运营</b>绑定与结算</Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function SectionHead({ no, title, desc, action, id, dark = false }: { no: string; title: React.ReactNode; desc?: React.ReactNode; action?: React.ReactNode; id: string; dark?: boolean }) {
  return (
    <div className="reveal flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-4xl">
        <div className={`font-display text-lg font-black ${dark ? "text-[#e7a097]" : "text-seal"}`}>{no}</div>
        <h2 id={id} className="font-display mt-1 text-[clamp(1.9rem,3.2vw,3.25rem)] leading-tight font-black">{title}</h2>
        {desc && <p className={`mt-3 text-lg ${dark ? "text-[#cfc6b3]" : "text-muted"}`}>{desc}</p>}
      </div>
      {action}
    </div>
  );
}

function MiniStat({ label: l, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-paper p-3">
      <div className="text-sm text-muted">{l}</div>
      <div className={`font-display tabular text-2xl font-black ${tone}`}>{value}</div>
    </div>
  );
}

/** 朱笔下划线 */
function Underline() {
  return (
    <svg viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden className="absolute -bottom-2 left-0 h-4 w-full">
      <path d="M4 14 C 50 4, 120 6, 196 10" stroke="#b8322a" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.8" />
    </svg>
  );
}

/** 背景远山（水墨淡线） */
function MountainInk() {
  return (
    <svg viewBox="0 0 1600 600" preserveAspectRatio="xMidYMax slice" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full">
      <path d="M0 430 C 140 360, 220 380, 330 330 C 430 285, 520 320, 640 300 C 780 276, 860 340, 1000 320 C 1140 300, 1220 250, 1360 270 C 1460 284, 1540 260, 1600 250 L1600 600 L0 600 Z" fill="#1f5b43" opacity="0.06" />
      <path d="M0 500 C 180 450, 300 470, 450 430 C 600 392, 720 440, 880 420 C 1040 400, 1160 450, 1300 420 C 1420 396, 1520 420, 1600 410 L1600 600 L0 600 Z" fill="#1f5b43" opacity="0.07" />
    </svg>
  );
}
