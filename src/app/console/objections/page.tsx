import Link from "next/link";
import { getActor } from "@/server/http";
import { hasRole } from "@/server/auth/actor";
import { listObjections } from "@/server/services/settlements";
import { Badge, Empty, LinkButton, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { ResolveForm } from "../settlements/[id]/client";
import { signFileUrl } from "@/server/storage";

export default async function Objections({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const a = (await getActor())!;
  const status = (await searchParams).status ?? "open";
  const items = await listObjections(a, { status: status === "all" ? undefined : status });
  return (
    <div className="max-w-4xl">
      <PageHeader title="异议处理" desc="回复并关闭异议；如需改金额，只能作废当前结算单版本并重新生成。"
        actions={<><LinkButton variant={status === "open" ? "primary" : "secondary"} href="/console/objections?status=open">待处理</LinkButton><LinkButton variant={status === "all" ? "primary" : "secondary"} href="/console/objections?status=all">全部</LinkButton></>} />
      {items.length === 0 ? <Empty>没有异议</Empty> : (
        <ul className="space-y-3">
          {items.map((o) => (
            <li key={o.id} className="rounded-xl border border-line bg-white p-4">
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                <Badge tone={o.status === "open" ? "amber" : "green"}>{o.status === "open" ? "待处理" : "已处理"}</Badge>
                <Link href={`/console/settlements/${o.settlementId}`} className="underline">{o.settlement.cluster.name} {o.settlement.period} v{o.settlement.version}</Link>
                <span>{o.raiserName}</span><span>{formatDateTime(o.createdAt)}</span>
              </div>
              <p className="mt-1">{o.content}</p>
              {o.audioFileId && (
                // 小程序提交的录音异议（FR-MP-603）
                <audio controls preload="none" className="mt-2 w-full" src={`${signFileUrl(o.audioFileId, "original", 3600)}&inline=1`} />
              )}
              {o.response && <p className="mt-1 text-brand-700">回复：{o.response}</p>}
              {o.status === "open" && hasRole(a, "operator") && <ResolveForm id={o.id} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
