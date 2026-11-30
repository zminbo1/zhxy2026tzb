import Link from "next/link";
import { WorkCover } from "@/components/brand/work-cover";
import { Seal } from "@/components/brand/seal";
import { formatBp } from "@/lib/format";

export interface ProvenanceData {
  sources: { id: string; code: string | null; title: string; unitName: string; typeLabel: string; levelLabel: string; attribution: string; isPublicSymbol: boolean; href?: string }[];
  element: { title: string; kind: string; kindLabel: string; previewFileId: string | null; color?: string; href?: string };
  shares: { name: string; slug: string; sharePercent: number; color?: string | null }[];
  code: string | null;
  statusLabel: string;
  applications: { label: string; href?: string }[];
}

/**
 * 来源关系图：素材（左） → 设计元素（中） → 归属村落与份额（右） → 编号与应用（最右）。
 * 所属村落来自来源素材，图上直接看得出“为什么是这个村”。
 */
export function Provenance({ d }: { d: ProvenanceData }) {
  return (
    <div className="grid items-stretch gap-3 lg:grid-cols-[1.2fr_auto_1fr_auto_1fr_auto_1fr]">
      <Col title={`来源素材（${d.sources.length}）`}>
        <ul className="space-y-2">
          {d.sources.map((s) => (
            <li key={s.id} className="rounded-xl bg-paper p-3 ring-1 ring-line">
              {s.href ? <Link href={s.href} className="font-medium underline-offset-4 hover:underline">{s.title}</Link> : <span className="font-medium">{s.title}</span>}
              <div className="mt-0.5 text-sm text-muted">{s.code ?? "草稿"} · {s.typeLabel} · {s.levelLabel}{s.isPublicSymbol ? " · 公共符号" : ""}</div>
              <div className="text-sm">
                <b className="text-brand-700">{s.unitName}</b> · {s.attribution}
              </div>
            </li>
          ))}
        </ul>
      </Col>
      <Arrow label="转译" />
      <Col title="设计元素">
        <div className="overflow-hidden rounded-xl ring-1 ring-line">
          {d.element.previewFileId ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/v1/files/${d.element.previewFileId}/thumb`} alt={d.element.title} className="aspect-[4/3] w-full object-cover" />
          ) : (
            <WorkCover title={d.element.title} kind={d.element.kind} color={d.element.color} label={false} />
          )}
        </div>
        <div className="font-display mt-2 text-lg leading-snug font-black">{d.element.href ? <Link href={d.element.href}>{d.element.title}</Link> : d.element.title}</div>
        <div className="text-sm text-muted">{d.element.kindLabel}</div>
      </Col>
      <Arrow label="绑定" />
      <Col title="归属村落（由素材决定）">
        <ul className="space-y-2">
          {d.shares.map((s) => (
            <li key={s.slug}>
              <div className="flex items-baseline justify-between">
                <span className="font-display text-xl font-black" style={{ color: s.color ?? undefined }}>{s.name}</span>
                <span className="tabular font-bold">{formatBp(s.sharePercent)}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-paper-2">
                <div className="h-full rounded-full" style={{ width: `${s.sharePercent / 100}%`, background: s.color ?? "var(--color-brand-600)" }} />
              </div>
            </li>
          ))}
        </ul>
      </Col>
      <Arrow label={d.code ? "确权" : "待确认"} />
      <Col title={d.code ? "确权编号与应用" : d.statusLabel}>
        {d.code ? (
          <>
            <div className="flex items-center gap-3">
              <Seal code={d.code} size={64} />
              <Link href={`/trace/${d.code}`} className="text-sm underline">打开公开溯源页</Link>
            </div>
            <ul className="mt-3 space-y-1 text-sm">
              {d.applications.length ? d.applications.map((x) => <li key={x.label}>{x.href ? <Link href={x.href} className="underline">{x.label}</Link> : x.label}</li>) : <li className="text-muted">还没有登记使用或收益</li>}
            </ul>
          </>
        ) : (
          <p className="text-muted">镇级审核员确认后，在同一事务中生成编号、内容摘要和溯源二维码。</p>
        )}
      </Col>
    </div>
  );
}

function Col({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl bg-card p-4 ring-1 ring-line">
      <div className="mb-2 text-xs tracking-widest text-muted">{title}</div>
      {children}
    </div>
  );
}

function Arrow({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center text-muted lg:flex-col" aria-hidden>
      <span className="text-xs">{label}</span>
      <span className="font-display text-2xl text-seal lg:rotate-0">
        <span className="lg:hidden">↓</span>
        <span className="hidden lg:inline">→</span>
      </span>
    </div>
  );
}
