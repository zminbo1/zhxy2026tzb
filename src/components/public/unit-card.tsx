import Link from "next/link";
import { Badge } from "@/components/ui";
import { DEV_LEVELS, UNIT_TYPES, label } from "@/lib/labels";

export function UnitCard({ u }: { u: { slug: string; name: string; type: string; intro: string; devLevel: string; functionTags: string[]; themeColor: string | null; coverFileId?: string | null; bindingCount?: number } }) {
  const color = u.themeColor ?? "#2f6553";
  return (
    <Link href={`/units/${u.slug}`} className="block overflow-hidden rounded-xl border border-line bg-white no-underline hover:border-brand-500">
      {u.coverFileId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/v1/files/${u.coverFileId}/thumb?size=preview`} alt={u.name} className="h-24 w-full object-cover" />
      ) : (
        <div className="flex h-24 items-end p-3 text-white" style={{ background: `linear-gradient(135deg, ${color}, ${color}cc)` }}>
          <span className="text-xl font-bold">{u.name}</span>
        </div>
      )}
      <div className="p-3">
        {u.coverFileId && <div className="text-lg font-bold">{u.name}</div>}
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
