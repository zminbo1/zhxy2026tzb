import Link from "next/link";
import { notFound } from "next/navigation";
import { getActor } from "@/server/http";
import { prisma } from "@/server/db";
import { hasRole, inClusterScope, villageAdminUnits } from "@/server/auth/actor";
import { getSettlement, type SettlementTotalsJson } from "@/server/services/settlements";
import { AppError } from "@/server/errors";
import { Badge, Card, Notice, PageHeader, Table, Td, Th } from "@/components/ui";
import { SettlementStatus } from "@/components/status";
import { ObjectionForm } from "@/components/objection-form";
import { formatBp, formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { REVENUE_CATEGORIES, label } from "@/lib/labels";
import { Actions, LinesPanel, ResolveForm, type LineView } from "./client";
import { SettlementFlows, type FlowItem } from "@/components/story/settlement-flows";
import { SETTLEMENT_STATUS } from "@/lib/labels";

export default async function SettlementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = (await getActor())!;
  let d;
  try {
    d = await getSettlement(a, id);
  } catch (e) {
    if (e instanceof AppError && (e.status === 403 || e.status === 404)) notFound();
    throw e;
  }
  const s = d.settlement;
  const tj = s.totalsJson as unknown as SettlementTotalsJson;
  const t = tj.totals;
  const isOperator = inClusterScope(a, "operator", s.clusterId);
  const isReviewer = inClusterScope(a, "town_reviewer", s.clusterId);
  const openObjections = await prisma.objection.count({ where: { settlementId: id, status: "open" } });
  const raisers = await prisma.user.findMany({ where: { id: { in: d.objections.map((o) => o.raisedById) } }, select: { id: true, realName: true } });
  const revenueRows = await prisma.revenue.findMany({ where: { id: { in: tj.revenues.map((r) => r.revenueId) } } });
  const myUnits = villageAdminUnits(a);

  const lines: LineView[] = d.lines.map((l) => ({
    id: l.id,
    payeeType: l.payeeType,
    payee: l.payeeType === "contributor" ? (l.user?.realName || "贡献人档案") : l.payeeType === "operator" ? "运营主体" : `${l.unit?.name ?? ""}${l.payeeType === "fund" ? " 文化基金" : " 村集体"}`,
    bindingCode: l.binding?.code ?? "",
    elementTitle: l.binding?.element.title ?? "",
    revenueCode: d.revenues.find((r) => r.id === l.revenueId)?.code ?? "",
    amountCents: l.amountCents,
    paidAt: l.paidAt?.toISOString() ?? null,
    payMethod: l.payMethod,
    calc: l.calcDetailJson,
    canObject: s.status === "issued" && (l.userId === a.id || (!!l.unitId && myUnits.includes(l.unitId)) || (!!l.user?.unitId && myUnits.includes(l.user.unitId))),
  }));

  // 第一层：按收款方汇总
  const contributors = new Map<string, { name: string; cents: number }>();
  for (const l of d.lines.filter((x) => x.payeeType === "contributor")) {
    const k = l.userId ?? "none";
    const c = contributors.get(k) ?? { name: l.user?.realName || "贡献人档案", cents: 0 };
    c.cents += l.amountCents;
    contributors.set(k, c);
  }

  // 每一笔“收益 × 作品”拼成一个分配放大镜（与公开页同一组件，金额全部来自已保存的分配行）
  const flows: FlowItem[] = [];
  if (d.full) {
    for (const r of tj.revenues) {
      const row = revenueRows.find((x) => x.id === r.revenueId);
      for (const ba of r.bindingAmounts) {
        const ls = d.lines.filter((l) => l.revenueId === r.revenueId && l.bindingId === ba.bindingId);
        if (!ls.length) continue;
        const sum = (t: string) => ls.filter((l) => l.payeeType === t).reduce((x, l) => x + l.amountCents, 0);
        const unitIds = [...new Set(ls.filter((l) => l.unitId).map((l) => l.unitId!))];
        const b0 = ls[0].binding;
        flows.push({
          key: `${r.revenueId}:${ba.bindingId}`,
          code: ba.bindingCode,
          title: b0?.element.title ?? "",
          split: {
            source: "settlement",
            settlementStatus: s.status,
            period: s.period,
            clusterName: s.cluster.name,
            revenueCode: r.code,
            revenueCategory: row ? label(REVENUE_CATEGORIES, row.category) : "",
            revenueDescription: row?.description ?? "",
            isDemo: /演示/.test(row?.description ?? ""),
            incomeCents: r.incomeCents,
            costCents: r.costCents,
            distributableCents: r.distributableCents,
            weightSource: r.weightSource ?? "equal",
            weight: ba.weight,
            weightTotal: ba.weightTotal,
            peers: r.bindingAmounts.map((x) => ({ code: x.bindingCode, title: "", amountCents: x.amountCents })),
            bindingCents: ba.amountCents,
            params: { collectiveBp: tj.params.collectiveBp, contributorBp: tj.params.contributorBp, operatorBp: tj.params.operatorBp, fundBp: tj.params.fundBp },
            collectiveCents: sum("collective"),
            fundCents: sum("fund"),
            collectiveNetCents: sum("collective") - sum("fund"),
            units: unitIds.map((u) => {
              const c = ls.filter((l) => l.payeeType === "collective" && l.unitId === u).reduce((x, l) => x + l.amountCents, 0);
              const f = ls.filter((l) => l.payeeType === "fund" && l.unitId === u).reduce((x, l) => x + l.amountCents, 0);
              return { name: d.unitNames[u] ?? "", slug: "", collectiveCents: c, fundCents: f, netCents: c - f };
            }),
            contributorCents: sum("contributor"),
            contributorHeads: new Set(ls.filter((l) => l.payeeType === "contributor").map((l) => l.userId ?? "")).size,
            operatorCents: sum("operator"),
          },
        });
      }
    }
  }

  return (
    <div className="max-w-[1400px]">
      <PageHeader
        title={`${s.cluster.name} ${s.period} 结算单 v${s.version}`}
        desc={<span className="inline-flex flex-wrap items-center gap-2"><SettlementStatus s={s.status} /><span>生成 {formatDateTime(s.generatedAt)}</span>{s.issuedAt && <span>出单 {formatDate(s.issuedAt)}</span>}{s.publicityEndsAt && <span>公示截止 {formatDateTime(s.publicityEndsAt)}</span>}{s.confirmedAt && <span>确认 {formatDate(s.confirmedAt)}</span>}</span>}
      />
      {s.status === "void" && <Notice tone="red" className="mb-4">已作废：{s.voidReason}</Notice>}
      <Actions
        id={s.id}
        status={s.status}
        isOperator={isOperator}
        isReviewer={isReviewer}
        canExport={d.full}
        clusterId={s.clusterId}
        period={s.period}
        openObjections={openObjections}
        publicityEnded={!!s.publicityEndsAt && s.publicityEndsAt < new Date()}
      />
      <p className="mb-4 text-sm text-muted">分配参数：村集体 {formatBp(tj.params.collectiveBp)} / 贡献村民 {formatBp(tj.params.contributorBp)} / 运营主体 {formatBp(tj.params.operatorBp)}；文化基金 {formatBp(tj.params.fundBp)}（从村集体份额中提取）；公示 {tj.params.publicityDays} 天。</p>
      {tj.warnings.length > 0 && (
        <Notice tone="amber" className="mb-4"><div className="font-bold">提示</div><ul className="list-disc pl-5">{tj.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></Notice>
      )}

      {d.full && (
        <>
          {t.distributableCents > 0 && (
            <div className="mb-6" aria-label="可分配收益去向">
              <div className="mb-1 flex justify-between text-sm text-muted"><span>可分配 {formatMoney(t.distributableCents)} 的去向</span><span>{label(SETTLEMENT_STATUS, s.status)}</span></div>
              <div className="flex h-12 overflow-hidden rounded-xl text-white">
                {([
                  ["村集体实得", t.collectiveNetCents, "bg-flow-collective"],
                  ["文化基金", t.fundCents, "bg-flow-fund"],
                  ["贡献村民", t.contributorCents, "bg-flow-contributor"],
                  ["运营主体", t.operatorCents, "bg-flow-operator"],
                ] as [string, number, string][]).filter(([, v]) => v > 0).map(([l, v, c]) => (
                  <div key={l} className={`flex min-w-0 sm:min-w-[6.5rem] flex-col justify-center px-3 leading-tight ${c}`} style={{ flexGrow: v, flexBasis: 0 }}>
                    <span className="truncate text-sm opacity-90">{l}</span>
                    <span className="tabular truncate font-bold">{formatMoney(v)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {flows.length > 0 && (
            <section className="mb-8 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6" aria-label="分配放大镜">
              <h2 className="font-display text-xl font-black">逐件作品看算式</h2>
              <p className="mb-4 text-sm text-muted">选一件作品，从“这笔收益”一路放大到“村集体到账”；点任意一段看算式。和公开溯源页用的是同一套组件、同一批分配行。</p>
              <SettlementFlows items={flows} />
            </section>
          )}
          <h2 className="mb-2 text-lg font-bold">一、按收款方汇总</h2>
          <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Card><div className="text-sm text-muted">可分配收益</div><div className="tabular text-xl font-bold">{formatMoney(t.distributableCents)}</div><div className="text-xs text-muted">收入 {formatMoney(t.incomeCents)} − 成本 {formatMoney(t.costCents)}</div></Card>
            <Card><div className="text-sm text-muted">村集体分配额</div><div className="tabular text-xl font-bold">{formatMoney(t.collectiveCents)}</div><div className="text-xs text-muted">其中基金 {formatMoney(t.fundCents)} · 实得 {formatMoney(t.collectiveNetCents)}</div></Card>
            <Card><div className="text-sm text-muted">贡献村民（{t.contributorCount} 人）</div><div className="tabular text-xl font-bold">{formatMoney(t.contributorCents)}</div></Card>
            <Card><div className="text-sm text-muted">运营主体</div><div className="tabular text-xl font-bold">{formatMoney(t.operatorCents)}</div></Card>
          </div>
          <div className="mb-6 grid gap-4 lg:grid-cols-2">
            <Table>
              <thead><tr><Th>村集体</Th><Th className="text-right">分配额</Th><Th className="text-right">其中基金</Th><Th className="text-right">实得</Th></tr></thead>
              <tbody>{t.perUnit.map((u) => <tr key={u.unitId}><Td>{d.unitNames[u.unitId] ?? u.unitId}</Td><Td className="tabular text-right">{formatMoney(u.collectiveCents)}</Td><Td className="tabular text-right">{formatMoney(u.fundCents)}</Td><Td className="tabular text-right">{formatMoney(u.netCents)}</Td></tr>)}</tbody>
            </Table>
            <Table>
              <thead><tr><Th>贡献村民</Th><Th className="text-right">应得</Th></tr></thead>
              <tbody>{[...contributors.values()].map((c, i) => <tr key={i}><Td>{c.name}</Td><Td className="tabular text-right">{formatMoney(c.cents)}</Td></tr>)}</tbody>
            </Table>
          </div>

          <h2 className="mb-2 text-lg font-bold">二、按收益和确权记录展开</h2>
          <div className="mb-6 space-y-3">
            {tj.revenues.map((r) => {
              const row = revenueRows.find((x) => x.id === r.revenueId);
              return (
                <Card key={r.revenueId}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold">{r.code}</span>
                    {row && <Badge>{label(REVENUE_CATEGORIES, row.category)}</Badge>}
                    <span className="text-sm text-muted">{row?.description}</span>
                    {r.excludedReason && <Badge tone="red">{r.excludedReason}</Badge>}
                    {r.lossCents > 0 && <Badge tone="red">本笔亏损 {formatMoney(r.lossCents, false)} 元</Badge>}
                  </div>
                  <div className="tabular mt-2 text-sm">
                    I = {formatMoney(r.incomeCents)}；C = 直接成本 {formatMoney(r.directCostCents)} + 公共成本分摊 {formatMoney(r.publicCostCents)} = {formatMoney(r.costCents)}；D = {formatMoney(r.distributableCents)}
                    {r.weightSource && <>；拆分方式：{r.weightSource === "manual" ? "手填权重" : r.weightSource === "usage" ? "按调用量" : "均分"}</>}
                  </div>
                  {r.bindingAmounts.length > 0 && (
                    <ul className="mt-1 text-sm">{r.bindingAmounts.map((b) => <li key={b.bindingId}><span className="font-mono">{b.bindingCode}</span> 权重 {b.weight}/{b.weightTotal} → {formatMoney(b.amountCents)}</li>)}</ul>
                  )}
                </Card>
              );
            })}
          </div>
        </>
      )}

      <h2 className="mb-2 text-lg font-bold">{d.full ? "三、分配行与算式" : "与您相关的分配行"}</h2>
      <LinesPanel lines={lines} canPay={isOperator && s.status === "confirmed"} settlementId={s.id} />

      {!d.full && s.status === "issued" && myUnits.length > 0 && (
        <div className="mt-3"><ObjectionForm settlementId={s.id} label="对本结算单提出异议（不针对具体行）" /></div>
      )}

      <h2 className="mt-6 mb-2 text-lg font-bold">异议（{d.objections.length}）</h2>
      {d.objections.length === 0 ? <p className="text-muted">暂无异议</p> : (
        <ul className="space-y-2">
          {d.objections.map((o) => (
            <li key={o.id} className="rounded-xl border border-line bg-card p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                <Badge tone={o.status === "open" ? "amber" : "green"}>{o.status === "open" ? "待处理" : "已处理"}</Badge>
                <span>{raisers.find((u) => u.id === o.raisedById)?.realName}</span>
                <span>{formatDateTime(o.createdAt)}</span>
                {o.lineId && <span>针对分配行 {lines.find((l) => l.id === o.lineId)?.payee ?? ""}</span>}
              </div>
              <p className="mt-1">{o.content}</p>
              {o.response && <p className="mt-1 text-brand-700">回复：{o.response}</p>}
              {o.status === "open" && isOperator && <ResolveForm id={o.id} />}
            </li>
          ))}
        </ul>
      )}
      {hasRole(a, "village_admin") && !d.full && <p className="mt-6 text-sm text-muted"><Link href="/notices" className="underline">查看公开公示</Link></p>}
    </div>
  );
}
