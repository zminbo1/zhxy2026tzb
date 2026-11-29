import Link from "next/link";
import { getDefaultCluster, homeStats, listPublicNotices, listPublicUnits, listPublicWorks } from "@/server/services/public";
import { TraceSearch } from "@/components/public/trace-search";
import { WorkCard } from "@/components/public/work-card";
import { UnitCard } from "@/components/public/unit-card";
import { Card, Empty, LinkButton } from "@/components/ui";
import { formatDate, formatMoney } from "@/lib/format";
import { SETTLEMENT_STATUS, label } from "@/lib/labels";

export const dynamic = "force-dynamic";

const steps = [
  ["同源归集", "村民提交素材并签授权，两级审核后入库"],
  ["分类锚定", "按资源禀赋 × 开发进度给每村定位"],
  ["设计确权", "素材—元素—村落唯一绑定，生成确权编号"],
  ["联村品牌", "母品牌统一、子品牌差异，登记每次使用"],
  ["价值反哺", "按绑定标记季度结算，公示后回流村集体与村民"],
];

export default async function Home() {
  const cluster = await getDefaultCluster();
  if (!cluster) return <main className="mx-auto max-w-6xl px-4 py-10"><Empty>尚未导入片区数据，请运行种子脚本。</Empty></main>;
  const [units, works, notices, stats] = await Promise.all([
    listPublicUnits(cluster.id),
    listPublicWorks({ status: "active", take: 6 }),
    listPublicNotices(1),
    homeStats(cluster.id),
  ]);
  const latest = notices[0];
  return (
    <main>
      <section className="border-b border-line bg-gradient-to-b from-brand-50 to-paper">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:py-14 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div className="min-w-0">
            <p className="text-brand-700">{cluster.name} · 联村母品牌</p>
            <h1 className="mt-1 text-3xl font-bold sm:text-4xl">「{cluster.motherBrandName}」同源不同村，共建一个品牌</h1>
            <p className="mt-4 text-lg text-muted">{cluster.intro}</p>
            <div className="mt-6">
              <TraceSearch big />
              <p className="mt-2 text-sm text-muted">扫描产品上的二维码，或输入确权编号，查看设计元素来自哪个村、由谁贡献、授权到什么级别。</p>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div><div className="tabular text-3xl font-bold text-brand-700">{stats.units}</div><div className="text-sm text-muted">村落 / 单元</div></div>
              <div><div className="tabular text-3xl font-bold text-brand-700">{stats.materials}</div><div className="text-sm text-muted">入库文化素材</div></div>
              <div><div className="tabular text-3xl font-bold text-brand-700">{stats.bindings}</div><div className="text-sm text-muted">已确权设计元素</div></div>
            </div>
            {works[0] && (
              <Link href={`/trace/${works[0].code}`} className="mt-5 block rounded-xl border border-brand-100 bg-brand-50 p-4 no-underline hover:border-brand-500">
                <div className="text-sm text-muted">最新确权</div>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                  <span className="font-mono text-xl font-bold text-brand-700">{works[0].code}</span>
                  <span className="font-medium">{works[0].title}</span>
                </div>
                <div className="mt-1 text-sm">所属村落：<b>{works[0].units.map((u) => u.name).join("、")}</b></div>
              </Link>
            )}
            <p className="mt-4 text-sm text-muted">设计确权编号用于标注文化符号的来源与归属，不是版权或商标登记。</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-8">
        <h2 className="text-xl font-bold">五阶联村品牌闭环</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-5">
          {steps.map(([t, d], i) => (
            <li key={t} className="rounded-xl border border-line bg-white p-3">
              <div className="text-sm text-brand-700">第 {i + 1} 阶</div>
              <div className="font-bold">{t}</div>
              <div className="mt-1 text-sm text-muted">{d}</div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-4">
        <div className="flex items-end justify-between">
          <h2 className="text-xl font-bold">十村子品牌</h2>
          <Link href="/units" className="text-brand-700 underline">全部单元</Link>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {units.map((u) => (
            <UnitCard key={u.id} u={{ ...u, bindingCount: u._count.bindingShares }} />
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-8">
        <div className="flex items-end justify-between">
          <h2 className="text-xl font-bold">最新确权成果</h2>
          <Link href="/works" className="text-brand-700 underline">全部成果</Link>
        </div>
        {works.length ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {works.map((w) => <WorkCard key={w.code} w={w} />)}
          </div>
        ) : (
          <div className="mt-4"><Empty>暂无确权成果</Empty></div>
        )}
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-4">
        <h2 className="text-xl font-bold">最近一期公示</h2>
        {latest ? (
          <Card className="mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-lg font-bold">{latest.clusterName} {latest.period} 收益结算（v{latest.version}）· {label(SETTLEMENT_STATUS, latest.status)}</div>
              <LinkButton variant="secondary" href="/notices">查看公示</LinkButton>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <div><div className="text-sm text-muted">可分配收益</div><div className="tabular text-xl font-bold">{formatMoney(latest.distributableCents)}</div></div>
              <div><div className="text-sm text-muted">村集体合计</div><div className="tabular text-xl font-bold">{formatMoney(latest.perUnit.reduce((s, u) => s + u.collectiveCents, 0))}</div></div>
              <div><div className="text-sm text-muted">贡献村民（{latest.contributorCount} 人）</div><div className="tabular text-xl font-bold">{formatMoney(latest.contributorCents)}</div></div>
              <div><div className="text-sm text-muted">公示截止</div><div className="tabular text-xl font-bold">{formatDate(latest.publicityEndsAt)}</div></div>
            </div>
          </Card>
        ) : (
          <div className="mt-4"><Empty>暂无公示</Empty></div>
        )}
      </section>
    </main>
  );
}
