import Link from "next/link";
import { getActor } from "@/server/http";
import { prisma } from "@/server/db";
import { hasRole, inClusterScope, isVillageAdminOf } from "@/server/auth/actor";
import { settlementReminders } from "@/server/services/settlements";
import { taskPipeline } from "@/server/services/tasks";
import { FEATURED_CODE } from "@/server/services/story";
import { Notice } from "@/components/ui";
import { Seal } from "@/components/brand/seal";
import { formatDate } from "@/lib/format";

export default async function ConsoleHome() {
  const a = await getActor();
  if (!a) return null; // 未登录时由 layout 跳转登录页（layout 与 page 并行渲染）
  const [stages, reminders] = await Promise.all([taskPipeline(a), settlementReminders(a)]);
  const mine = stages.filter((s) => s.todo > 0 && s.nextHref);
  const tracker = await caseTracker(a);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-sm tracking-widest text-muted">任务流水线</div>
          <h1 className="font-display text-[2rem] leading-tight font-black">
            {mine.length ? (
              <>
                {a.realName}，你有 <span className="text-seal">{mine.reduce((x, s) => x + s.todo, 0)}</span> 件事要处理
              </>
            ) : (
              <>{a.realName}，手头没有待办</>
            )}
          </h1>
          <p className="mt-1 text-muted">一条素材从村里交上来，到收益分回村里，要经过下面六站。亮起的是轮到你的。</p>
        </div>
        {mine[0] && (
          <Link href={mine[0].nextHref!} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-seal px-6 text-lg font-bold text-white no-underline shadow-md hover:brightness-110">
            {mine[0].title}：{mine[0].verb} →
          </Link>
        )}
      </div>

      {reminders.map((r) => (
        <Notice key={r.clusterId} tone={r.overdue ? "red" : "amber"} className="mt-4">
          {r.overdue ? "【逾期】" : "【提醒】"}
          {r.clusterName} {r.period} 结算单尚未出单，应在 {formatDate(r.dueAt)} 前生成并出单（季度结束后 10 个工作日内）。
          <Link href="/console/settlements" className="ml-2 underline">去生成</Link>
        </Notice>
      ))}

      <ol className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-6" aria-label="任务流水线">
        {stages.map((s, i) => {
          const hot = s.todo > 0;
          return (
            <li key={s.key} className={`relative flex flex-col rounded-2xl p-4 ring-1 ${hot ? "bg-card shadow-md ring-2 ring-seal" : s.mine ? "bg-card ring-line" : "bg-paper-2/60 ring-line"}`}>
              {i < stages.length - 1 && <span aria-hidden className="absolute top-1/2 -right-3 z-10 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-paper text-muted ring-1 ring-line xl:flex">›</span>}
              <div className="flex items-center justify-between text-xs tracking-widest text-muted">
                <span>{i + 1} · {s.step}</span>
                {s.mine && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${hot ? "bg-seal text-white" : "bg-paper-2 text-ink-2"}`}>{hot ? "轮到你" : "你负责"}</span>}
              </div>
              <div className="font-display mt-2 text-lg leading-tight font-black">{s.title}</div>
              <div className={`font-display tabular mt-2 text-5xl font-black ${hot ? "text-seal" : "text-ink-2"}`}>{s.count}</div>
              <p className="mt-1 text-sm text-muted">{s.hint}</p>
              <div className="mt-auto flex flex-wrap gap-2 pt-3">
                {s.nextHref && s.mine && (
                  <Link href={s.nextHref} className={`inline-flex min-h-11 items-center rounded-lg px-3 font-medium no-underline ${hot ? "bg-ink text-paper hover:bg-brand-700" : "ring-1 ring-line hover:ring-ink"}`}>
                    {s.verb} →
                  </Link>
                )}
                <Link href={s.listHref} className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-muted underline-offset-4 hover:underline">
                  列表
                </Link>
              </div>
            </li>
          );
        })}
      </ol>

      {tracker && (
        <section className="mt-8 overflow-hidden rounded-2xl bg-ink text-paper" aria-labelledby="tracker-title">
          <div className="grid gap-6 p-6 lg:grid-cols-[auto_1fr] lg:items-center">
            <div className="flex items-center gap-4">
              <Seal code={tracker.code} size={84} />
              <div>
                <div className="text-sm tracking-widest text-[#bfb6a3]">答辩案例 · 一键走完全链路</div>
                <h2 id="tracker-title" className="font-display text-2xl font-black">{tracker.title}</h2>
                <div className="text-[#d9d0bd]">来自 {tracker.units}</div>
              </div>
            </div>
            <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
              {tracker.links.map((l, i) => (
                <li key={l.label}>
                  {l.href ? (
                    <Link href={l.href} className="flex h-full flex-col rounded-xl bg-[#2a2823] p-3 no-underline ring-1 ring-[#3a3833] hover:ring-[#e7a097]">
                      <span className="text-xs text-[#bfb6a3]">{i + 1} · {l.label}</span>
                      <span className="mt-0.5 font-medium">{l.value}</span>
                    </Link>
                  ) : (
                    <div className="flex h-full flex-col rounded-xl bg-[#2a2823]/50 p-3 ring-1 ring-[#3a3833]">
                      <span className="text-xs text-[#bfb6a3]">{i + 1} · {l.label}</span>
                      <span className="mt-0.5 text-[#bfb6a3]">{l.value}</span>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}
    </div>
  );
}

/** 代表作品（默认 BD-005）的全链路入口：按当前角色的查看权限决定哪些能点 */
async function caseTracker(a: NonNullable<Awaited<ReturnType<typeof getActor>>>) {
  const b = await prisma.binding.findUnique({
    where: { code: FEATURED_CODE() },
    include: {
      element: { include: { sources: { include: { material: { include: { unit: true } } } } } },
      shares: { include: { unit: true } },
      revenues: { include: { revenue: true } },
    },
  });
  if (!b) return null;
  const m = b.element.sources[0]?.material;
  const clusterId = b.shares[0]?.unit.clusterId ?? "";
  const unitIds = b.shares.map((s) => s.unitId);
  const town = inClusterScope(a, "town_reviewer", clusterId);
  const admin = hasRole(a, "admin");
  const village = unitIds.some((u) => isVillageAdminOf(a, u));
  const canMaterial = !!m && (admin || town || isVillageAdminOf(a, m.unitId) || hasRole(a, "designer", "operator"));
  const canBinding = admin || hasRole(a, "operator") || town || village || b.element.designerId === a.id;
  const canElement = admin || town || hasRole(a, "operator") || b.element.designerId === a.id;
  const rev = b.revenues.map((r) => r.revenue).find((r) => !r.deletedAt);
  const canRevenue = !!rev && (admin || inClusterScope(a, "operator", rev.clusterId) || inClusterScope(a, "town_reviewer", rev.clusterId));
  const settlement = rev ? await prisma.settlement.findFirst({ where: { clusterId: rev.clusterId, period: rev.period, status: { not: "void" } }, orderBy: { version: "desc" } }) : null;
  return {
    code: b.code!,
    title: b.element.title,
    units: b.shares.map((s) => s.unit.name).join("、"),
    links: [
      { label: "来源素材", value: m?.code ?? "—", href: canMaterial && m ? `/console/materials/${m.id}` : null },
      { label: "设计元素", value: b.element.title.slice(0, 10), href: canElement ? `/console/elements/${b.elementId}` : null },
      { label: "确权绑定", value: b.code!, href: canBinding ? `/console/bindings/${b.id}` : null },
      { label: "公开溯源", value: `扫码页 /trace/${b.code}`, href: `/trace/${b.code}` },
      { label: "收益登记", value: rev ? `${rev.code}${/演示/.test(rev.description) ? "（演示）" : ""}` : "尚未登记", href: canRevenue && rev ? `/console/revenues/${rev.id}` : null },
      { label: "季度结算", value: settlement ? `${settlement.period} v${settlement.version}` : rev ? `${rev.period} 待生成` : "—", href: settlement ? `/console/settlements/${settlement.id}` : "/console/settlements" },
    ],
  };
}
