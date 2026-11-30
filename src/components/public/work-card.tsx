import Link from "next/link";
import { Badge } from "@/components/ui";
import { WorkCover } from "@/components/brand/work-cover";
import { ELEMENT_KINDS, label } from "@/lib/labels";
import { formatDate } from "@/lib/format";

export interface WorkItem {
  code: string;
  status: string;
  title: string;
  kind: string;
  confirmedAt: Date | null;
  disabledAt?: Date | null;
  units: { name: string; slug: string; sharePercent: number }[];
  previewFileId: string | null;
  color?: string;
}

export function WorkCard({ w }: { w: WorkItem }) {
  return (
    <Link href={`/trace/${w.code}`} className="group block overflow-hidden rounded-2xl bg-card no-underline ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-lg hover:ring-ink">
      {w.previewFileId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/v1/files/${w.previewFileId}/thumb`} alt={w.title} className="aspect-[4/3] w-full object-cover" loading="lazy" />
      ) : (
        <WorkCover title={w.title} kind={w.kind} code={w.code} color={w.color} />
      )}
      <div className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-bold text-seal">{w.code}</span>
          <Badge tone="gray">{label(ELEMENT_KINDS, w.kind)}</Badge>
          {w.status === "disabled" && <Badge tone="red">已停用</Badge>}
        </div>
        <div className="font-display mt-1.5 line-clamp-2 text-lg leading-snug font-bold">{w.title}</div>
        <div className="mt-2 flex items-baseline justify-between gap-2 text-sm">
          <span>
            来自 <b className="text-base text-brand-700">{w.units.map((u) => u.name).join("、")}</b>
            {w.units.length > 1 && "（跨村共有）"}
          </span>
          <span className="tabular text-muted">{formatDate(w.confirmedAt)}</span>
        </div>
      </div>
    </Link>
  );
}
