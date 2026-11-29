import Link from "next/link";
import { pageActor } from "@/server/page-auth";
import { listMaterials } from "@/server/services/materials";
import { Empty, LinkButton, PageHeader, Pager } from "@/components/ui";
import { MaterialStatus } from "@/components/status";
import { MATERIAL_TYPES, label } from "@/lib/labels";
import { formatDate } from "@/lib/format";

export default async function MyMaterials({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const a = await pageActor("/me/materials");
  const page = parseInt((await searchParams).page ?? "1", 10) || 1;
  const r = await listMaterials(a, { mine: true }, page, 20);
  return (
    <main>
      <PageHeader title="我的素材" actions={<LinkButton href="/me/materials/new">提交素材</LinkButton>} />
      {r.items.length === 0 ? (
        <Empty>还没有素材，点右上角“提交素材”开始吧。</Empty>
      ) : (
        <ul className="space-y-3">
          {r.items.map((m) => (
            <li key={m.id}>
              <Link href={`/me/materials/${m.id}`} className="block rounded-xl border border-line bg-white p-4 no-underline hover:border-brand-500">
                <div className="flex flex-wrap items-center gap-2">
                  <MaterialStatus s={m.status} />
                  <span className="text-sm text-muted">{label(MATERIAL_TYPES, m.type)} · {m.unit.name} · {m.code ?? "未提交"}</span>
                </div>
                <div className="mt-1 text-lg font-bold">{m.title || "（未填写标题）"}</div>
                {m.lastReviewReason && <div className="mt-1 text-sm text-[#a3362b]">审核意见：{m.lastReviewReason}</div>}
                <div className="mt-1 text-sm text-muted">更新于 {formatDate(m.updatedAt)}</div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pager page={r.page} pageSize={r.pageSize} total={r.total} href={(p) => `/me/materials?page=${p}`} />
    </main>
  );
}
