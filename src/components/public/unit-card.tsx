import Link from "next/link";
import { Badge } from "@/components/ui";
import { DEV_LEVELS, UNIT_TYPES, label } from "@/lib/labels";

export function UnitCard({ u }: { u: { slug: string; name: string; type: string; intro: string; devLevel: string; functionTags: string[]; themeColor: string | null; coverFileId?: string | null; bindingCount?: number } }) {
  const color = u.themeColor ?? "#1f5b43";
  return (
    <Link href={`/units/${u.slug}`} className="group block overflow-hidden rounded-2xl bg-card no-underline ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-lg hover:ring-ink">
      {u.coverFileId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/v1/files/${u.coverFileId}/thumb?size=preview`} alt={u.name} className="h-28 w-full object-cover" />
      ) : (
        <div className="relative flex h-28 items-end overflow-hidden p-4 text-white" style={{ background: `linear-gradient(135deg, ${color}, ${color}cc)` }}>
          <svg viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden className="absolute inset-x-0 bottom-0 h-10 w-full opacity-25">
            <path d="M0 40 C 40 20, 70 34, 100 24 C 130 14, 160 30, 200 18 L200 60 L0 60 Z" fill="#fff" />
          </svg>
          <span className="font-display relative text-3xl font-black">{u.name}</span>
          {!!u.bindingCount && <span className="absolute top-3 right-3 rounded-sm bg-seal px-1.5 text-xs font-bold">确权 {u.bindingCount}</span>}
        </div>
      )}
      <div className="p-4">
        {u.coverFileId && <div className="font-display text-xl font-black">{u.name}</div>}
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={u.devLevel === "priority" ? "green" : "gray"}>{label(DEV_LEVELS, u.devLevel)}</Badge>
          {u.type !== "village" && <Badge tone="blue">{label(UNIT_TYPES, u.type)}</Badge>}
          {u.functionTags.map((t) => (
            <Badge key={t} tone="amber">{t}</Badge>
          ))}
        </div>
        <p className="mt-2 line-clamp-3 text-sm text-muted">{u.intro}</p>
        {u.bindingCount !== undefined && <p className="mt-1 text-sm">已确权设计元素 {u.bindingCount} 项</p>}
      </div>
    </Link>
  );
}
