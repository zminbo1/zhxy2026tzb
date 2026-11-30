import Link from "next/link";
import type { Story } from "@/server/services/story";
import { AUTH_METHODS, ELEMENT_KINDS, LICENSE_LEVEL_SHORT, MATERIAL_TYPES, label } from "@/lib/labels";
import { formatBp, formatDate, formatMoney } from "@/lib/format";
import { Seal } from "@/components/brand/seal";
import { WorkCover } from "@/components/brand/work-cover";

const yuan = (c: number) => formatMoney(c).replace(".00", "");

/**
 * 一件作品的五站：素材 → 设计 → 确权 → 应用 → 回流。
 * 桌面横排（投屏一屏看完），手机竖排时间线。所有文字来自公开数据，不含个人金额对应的姓名。
 */
export function StoryChain({ story, cover = true }: { story: Story; cover?: boolean }) {
  const t = story.trace;
  const s = story.split;
  const unitText = t.units.map((u) => (t.isCrossUnit ? `${u.name} ${formatBp(u.sharePercent)}` : u.name)).join("、");
  const main = t.sources[0];
  const app = story.applications[0];

  const steps: { k: string; verb: string; who: string; body: React.ReactNode }[] = [
    {
      k: "素材",
      verb: "村民交上来",
      who: main ? main.attribution : "—",
      body: (
        <>
          <p className="font-display text-xl leading-snug font-bold">{main?.title ?? "—"}</p>
          <p className="mt-2 text-sm text-muted">
            {main ? `${label(MATERIAL_TYPES, main.type)} · ${main.unitName} · ${LICENSE_LEVEL_SHORT[main.licenseLevel] ?? main.licenseLevel}` : ""}
            {t.sources.length > 1 ? ` · 另有 ${t.sources.length - 1} 份` : ""}
          </p>
          <p className="mt-1 text-sm text-muted">村级初审 → 镇级终审，入库后来源、类型、所属村锁定</p>
        </>
      ),
    },
    {
      k: "设计",
      verb: "转译成设计元素",
      who: "设计团队",
      body: (
        <>
          {cover && (
            <div className="mb-3 overflow-hidden rounded-lg ring-1 ring-line">
              {t.previews[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/v1/files/${t.previews[0]}/thumb`} alt={t.title} className="aspect-[4/3] w-full object-cover" />
              ) : (
                <WorkCover title={t.title} kind={t.kind} color={t.units[0]?.themeColor ?? undefined} />
              )}
            </div>
          )}
          <p className="font-display text-xl leading-snug font-bold">{t.title}</p>
          <p className="mt-1 text-sm text-muted">{label(ELEMENT_KINDS, t.kind)}</p>
        </>
      ),
    },
    {
      k: "确权",
      verb: "盖上来源之印",
      who: unitText,
      body: (
        <>
          <div className="flex items-center gap-3">
            <Seal code={t.code} size={76} />
            <div className="min-w-0">
              <p className="font-display text-2xl font-black text-seal">{t.units.map((u) => u.name).join("、")}</p>
              <p className="text-sm text-muted">{t.isCrossUnit ? "跨村共有" : "归属 100%"}</p>
            </div>
          </div>
          <p className="mt-2 text-sm text-muted">{`授权依据 · ${label(AUTH_METHODS, t.authMethod)} · ${formatDate(t.confirmedAt)}`}</p>
          <p className="mt-1 font-mono text-xs break-all text-muted">SHA-256 {t.contentHash?.slice(0, 16)}…</p>
        </>
      ),
    },
    {
      k: "应用",
      verb: "用到了产品上",
      who: app ? app.categoryLabel : story.usage.total ? "已登记使用" : "等待应用",
      body: app ? (
        <>
          <p className="font-display text-xl leading-snug font-bold">{app.description.replace(/（演示数据[^）]*）/, "")}</p>
          <p className="mt-1 text-sm text-muted">
            {app.revenueCode} · {app.period}
            {story.applications.length > 1 ? ` · 共 ${story.applications.length} 笔` : ""}
            {/演示/.test(app.description) && <span className="ml-2 rounded-sm bg-seal px-1 text-xs text-white">演示</span>}
          </p>
          {story.usage.total > 0 && <p className="mt-1 text-sm text-muted">已登记使用 {story.usage.total} 次：{story.usage.byPurpose.map((u) => `${u.label}×${u.quantity}`).join("、")}</p>}
        </>
      ) : (
        <p className="text-muted">{story.usage.total > 0 ? `已登记使用 ${story.usage.total} 次：${story.usage.byPurpose.map((u) => `${u.label}×${u.quantity}`).join("、")}` : "还没有登记收益。每次使用都要登记，按季度结算。"}</p>
      ),
    },
    {
      k: "回流",
      verb: "收益回到村里",
      who: s ? (s.source === "settlement" ? `${s.period} 已公示` : `${s.period} 试算 · 未出单`) : "按季度结算",
      body: s ? (
        <>
          <p className="font-display tabular text-3xl font-black text-brand-600">{yuan(s.collectiveCents)}</p>
          <p className="text-sm">
            归 {s.units.map((u) => u.name).join("、")}集体（其中文化基金 {yuan(s.fundCents)}）
          </p>
          <p className="font-display tabular mt-2 text-2xl font-black text-seal">{yuan(s.contributorCents)}</p>
          <p className="text-sm">归贡献村民（{s.contributorHeads} 位）</p>
          {s.isDemo && <p className="mt-2 inline-block rounded-sm bg-seal px-1.5 text-xs text-white">演示数据</p>}
        </>
      ) : (
        <p className="text-muted">
          {story.params ? `规则：村集体 ${formatBp(story.params.collectiveBp)}（含文化基金 ${formatBp(story.params.fundBp)}）、贡献村民 ${formatBp(story.params.contributorBp)}、运营主体 ${formatBp(story.params.operatorBp)}` : "按季度结算并公示"}
        </p>
      ),
    },
  ];

  return (
    <ol className="relative grid gap-6 lg:grid-cols-5 lg:gap-5">
      <div aria-hidden className="absolute top-7 right-[10%] left-[10%] hidden h-0.5 bg-[linear-gradient(90deg,var(--color-brand-300),var(--color-seal),var(--color-gold))] lg:block" />
      <div aria-hidden className="absolute top-2 bottom-2 left-7 w-0.5 bg-line lg:hidden" />
      {steps.map((st, i) => (
        <li key={st.k} className="reveal relative flex flex-col pl-20 lg:pl-0" style={{ ["--d" as string]: `${i * 140}ms` }}>
          <div className={`absolute top-0 left-0 flex h-14 w-14 items-center justify-center rounded-full text-xl font-black text-white shadow-md ring-4 ring-paper lg:relative lg:mx-auto ${i === 2 ? "bg-seal" : i === 4 ? "bg-gold" : "bg-brand-600"} font-display`}>
            {st.k.slice(0, 1)}
          </div>
          <div className="lg:mt-4 lg:text-center">
            <div className="text-sm tracking-widest text-muted">
              {i + 1} · {st.k}
            </div>
            <div className="font-display text-lg font-bold">{st.verb}</div>
            <div className="text-sm font-medium text-brand-700">{st.who}</div>
          </div>
          <div className="mt-3 flex-1 rounded-xl bg-card p-4 text-left ring-1 ring-line">{st.body}</div>
        </li>
      ))}
    </ol>
  );
}

export function NoticeLink({ story }: { story: Story }) {
  if (!story.noticeId) return null;
  return (
    <Link href="/notices" className="underline">
      查看公示栏
    </Link>
  );
}
