import Link from "next/link";
import { pageActor } from "@/server/page-auth";
import { myEarnings } from "@/server/services/settlements";
import { Card, Empty, PageHeader } from "@/components/ui";
import { SettlementStatus } from "@/components/status";
import { Formula } from "@/components/formula";
import { ObjectionForm } from "@/components/objection-form";
import { formatDate, formatMoney } from "@/lib/format";

export default async function Earnings() {
  const a = await pageActor("/me/earnings");
  const d = await myEarnings(a);
  return (
    <main>
      <PageHeader title="我的收益" desc="按季度显示应得、已付和未付金额；展开可以看到对应的确权编号和算式。钱由运营主体和村集体线下支付。" />
      {d.groups.length === 0 && <Empty>暂无收益记录。素材被设计成确权元素并产生收益后，会在季度结算时出现在这里。</Empty>}
      <div className="space-y-4">
        {d.groups.map((g) => (
          <Card key={g.settlement.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">{g.period} <span className="text-sm font-normal text-muted">v{g.settlement.version}</span></h2>
              <SettlementStatus s={g.settlement.status} />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <div><div className="text-sm text-muted">应得</div><div className="tabular text-xl font-bold">{formatMoney(g.dueCents)}</div></div>
              <div><div className="text-sm text-muted">已付</div><div className="tabular text-xl font-bold">{formatMoney(g.paidCents)}</div></div>
              <div><div className="text-sm text-muted">未付</div><div className="tabular text-xl font-bold">{formatMoney(g.dueCents - g.paidCents)}</div></div>
            </div>
            {g.settlement.status === "issued" && <p className="mt-2 text-sm text-[#7a4a00]">公示中，截止 {formatDate(g.settlement.publicityEndsAt)}。如有疑问可对下面的条目提出异议。</p>}
            <details className="mt-3">
              <summary className="min-h-11 cursor-pointer py-2 font-medium text-brand-700">展开明细（{g.lines.length} 条）</summary>
              <ul className="mt-2 space-y-3">
                {g.lines.map((l) => (
                  <li key={l.id} className="rounded-lg border border-line p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <Link href={`/trace/${l.binding?.code}`} className="font-mono font-bold underline">{l.binding?.code}</Link> {l.binding?.element.title}
                        <div className="text-sm text-muted">累计调用量 {d.usage[l.bindingId!] ?? 0} · {l.paidAt ? `已付（${formatDate(l.paidAt)}）` : "未付"}</div>
                      </div>
                      <div className="tabular text-lg font-bold">{formatMoney(l.amountCents)}</div>
                    </div>
                    <Formula calc={l.calcDetailJson} />
                    {g.settlement.status === "issued" && <div className="mt-2"><ObjectionForm settlementId={g.settlement.id} lineId={l.id} /></div>}
                  </li>
                ))}
              </ul>
            </details>
          </Card>
        ))}
      </div>
      {d.objections.length > 0 && (
        <Card className="mt-6">
          <h2 className="text-lg font-bold">我提出的异议</h2>
          <ul className="mt-2 space-y-2">
            {d.objections.map((o) => (
              <li key={o.id} className="rounded-lg bg-paper p-3">
                <div className="text-sm text-muted">{formatDate(o.createdAt)} · {o.status === "open" ? "待处理" : "已回复"}</div>
                <div>{o.content}</div>
                {o.response && <div className="mt-1 text-brand-700">回复：{o.response}</div>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </main>
  );
}
