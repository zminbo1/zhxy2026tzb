import Link from "next/link";
import { Badge, Placeholder } from "@/components/ui";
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
}

export function WorkCard({ w }: { w: WorkItem }) {
  return (
    <Link href={`/trace/${w.code}`} className="group block overflow-hidden rounded-xl border border-line bg-white no-underline hover:border-brand-500">
      {w.previewFileId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/v1/files/${w.previewFileId}/thumb`} alt={w.title} className="aspect-[4/3] w-full object-cover" loading="lazy" />
      ) : (
        <Placeholder label={w.code} />
      )}
      <div className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-bold text-brand-700">{w.code}</span>
          <Badge tone="gray">{label(ELEMENT_KINDS, w.kind)}</Badge>
          {w.status === "disabled" && <Badge tone="red">已停用</Badge>}
        </div>
        <div className="mt-1 line-clamp-2 font-medium group-hover:text-brand-700">{w.title}</div>
        <div className="mt-1 text-sm text-muted">
          所属：{w.units.map((u) => u.name).join("、")}
          {w.units.length > 1 && "（跨村共有）"} · {formatDate(w.confirmedAt)}
        </div>
      </div>
    </Link>
  );
}
