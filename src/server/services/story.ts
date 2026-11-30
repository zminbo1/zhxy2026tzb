/**
 * 「一件作品的来龙去脉」：把公开溯源信息、应用（使用登记 / 关联收益）和收益分配串成一条可讲述的链。
 *
 * - 只读：分配金额优先取已公示结算单（issued / confirmed / paid）的分配行；该期还没有公示的结算单时，
 *   用同一个结算引擎按当前数据“试算”（不写库），并标明“试算，未出单”。
 * - 公开范围：只返回村集体、文化基金、运营主体和“贡献村民合计 + 人数”，不返回任何个人姓名对应的金额、不返回手机号。
 *   署名沿用溯源页已经公开的署名文字（BR-102）。
 * - 演示数据：收益说明里带“演示”字样（种子脚本写入）或 DEMO_MODE=true 时，isDemo = true，页面必须明确标识。
 */
import { prisma } from "../db";
import { runSettlement, type RevenueResult } from "../settlement/engine";
import { buildEngineInput, paramsForPeriod, PUBLIC_STATUSES } from "./settlements";
import { getTrace } from "./public";
import { REVENUE_CATEGORIES, USAGE_PURPOSES } from "@/lib/labels";

export const FEATURED_CODE = () => (process.env.FEATURED_TRACE_CODE ?? "BD-005").toUpperCase();

export interface StorySplit {
  /** settlement：来自已公示结算单；preview：按现行规则试算（未出单） */
  source: "settlement" | "preview";
  settlementStatus: string | null;
  period: string;
  clusterName: string;
  revenueCode: string;
  revenueCategory: string;
  revenueDescription: string;
  isDemo: boolean;
  /** 整笔收益：I、C、D */
  incomeCents: number;
  costCents: number;
  distributableCents: number;
  /** 这笔收益关联了哪些作品，本作品按什么方式分到多少 */
  weightSource: "manual" | "usage" | "equal";
  weight: number;
  weightTotal: number;
  peers: { code: string; title: string; amountCents: number }[];
  bindingCents: number;
  params: { collectiveBp: number; contributorBp: number; operatorBp: number; fundBp: number };
  collectiveCents: number;
  fundCents: number;
  collectiveNetCents: number;
  units: { name: string; slug: string; collectiveCents: number; fundCents: number; netCents: number }[];
  contributorCents: number;
  contributorHeads: number;
  operatorCents: number;
}

export interface Story {
  trace: NonNullable<Awaited<ReturnType<typeof getTrace>>>;
  applications: { revenueCode: string; category: string; categoryLabel: string; description: string; period: string }[];
  usage: { total: number; byPurpose: { purpose: string; label: string; quantity: number }[] };
  params: { collectiveBp: number; contributorBp: number; operatorBp: number; fundBp: number; publicityDays: number } | null;
  split: StorySplit | null;
  /** 公开结算单（若有）的 id，用于“查看公示”链接 */
  noticeId: string | null;
}

const isDemoText = (s: string) => /演示/.test(s);

export async function getStory(codeRaw: string): Promise<Story | null> {
  const trace = await getTrace(codeRaw);
  if (!trace) return null;
  const binding = await prisma.binding.findUnique({
    where: { code: trace.code },
    include: {
      element: true,
      shares: { include: { unit: { include: { cluster: true } } } },
      usages: { select: { purpose: true, quantity: true } },
      revenues: { include: { revenue: true } },
    },
  });
  if (!binding) return null;

  const revenues = binding.revenues.map((r) => r.revenue).filter((r) => !r.deletedAt).sort((a, b) => (a.period < b.period ? 1 : a.period > b.period ? -1 : b.occurredAt.getTime() - a.occurredAt.getTime()));
  const applications = revenues.map((r) => ({
    revenueCode: r.code,
    category: r.category,
    categoryLabel: REVENUE_CATEGORIES[r.category] ?? r.category,
    description: r.description,
    period: r.period,
  }));
  const byPurpose = new Map<string, number>();
  for (const u of binding.usages) byPurpose.set(u.purpose, (byPurpose.get(u.purpose) ?? 0) + u.quantity);
  const usage = {
    total: [...byPurpose.values()].reduce((a, b) => a + b, 0),
    byPurpose: [...byPurpose.entries()].map(([purpose, quantity]) => ({ purpose, label: USAGE_PURPOSES[purpose] ?? purpose, quantity })),
  };

  const clusterId = binding.shares[0]?.unit.clusterId;
  const clusterName = binding.shares[0]?.unit.cluster.name ?? "";
  const unitById = new Map(binding.shares.map((s) => [s.unitId, s.unit]));

  // 现行分配参数（按今天所在季度第一天生效的版本）
  let params: Story["params"] = null;
  if (clusterId) {
    const p = await prisma.distributionParams.findFirst({ where: { clusterId, effectiveFrom: { lte: new Date() } }, orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }] });
    if (p) params = { collectiveBp: p.collectivePct, contributorBp: p.contributorPct, operatorBp: p.operatorPct, fundBp: p.fundPct, publicityDays: p.publicityDays };
  }

  let split: StorySplit | null = null;
  let noticeId: string | null = null;
  const rev = revenues[0];
  if (rev && clusterId) {
    const settlement = await prisma.settlement.findFirst({
      where: { clusterId: rev.clusterId, period: rev.period, status: { in: PUBLIC_STATUSES } },
      orderBy: { version: "desc" },
    });
    type L = { payeeType: string; unitId: string | null; userId: string | null; amountCents: number };
    let lines: L[] = [];
    let revenueRow: RevenueResult | null = null;
    let usedParams: StorySplit["params"] | null = null;

    if (settlement) {
      noticeId = settlement.id;
      const tj = settlement.totalsJson as unknown as { revenues: RevenueResult[]; params: StorySplit["params"] };
      revenueRow = tj.revenues.find((r) => r.revenueId === rev.id) ?? null;
      usedParams = tj.params;
      lines = await prisma.settlementLine.findMany({ where: { settlementId: settlement.id, revenueId: rev.id, bindingId: binding.id }, select: { payeeType: true, unitId: true, userId: true, amountCents: true } });
    } else {
      const p = await paramsForPeriod(prisma, rev.clusterId, rev.period);
      if (p) {
        try {
          const out = runSettlement(await buildEngineInput(prisma, rev.clusterId, rev.period, p));
          revenueRow = out.revenues.find((r) => r.revenueId === rev.id) ?? null;
          lines = out.lines.filter((l) => l.revenueId === rev.id && l.bindingId === binding.id);
          usedParams = { collectiveBp: p.collectivePct, contributorBp: p.contributorPct, operatorBp: p.operatorPct, fundBp: p.fundPct };
        } catch {
          revenueRow = null; // 数据不完整（例如缺少份额）时不展示试算
        }
      }
    }

    const mine = revenueRow?.bindingAmounts.find((b) => b.bindingId === binding.id);
    if (revenueRow && usedParams && mine) {
      const peerBindings = await prisma.binding.findMany({ where: { id: { in: revenueRow.bindingAmounts.map((b) => b.bindingId) } }, include: { element: { select: { title: true } } } });
      const unitIds = [...new Set(lines.filter((l) => l.unitId).map((l) => l.unitId!))];
      const extraUnits = await prisma.unit.findMany({ where: { id: { in: unitIds.filter((id) => !unitById.has(id)) } } });
      for (const u of extraUnits) unitById.set(u.id, { ...u, cluster: binding.shares[0].unit.cluster });
      const units = unitIds.map((id) => {
        const collective = lines.filter((l) => l.payeeType === "collective" && l.unitId === id).reduce((s, l) => s + l.amountCents, 0);
        const fund = lines.filter((l) => l.payeeType === "fund" && l.unitId === id).reduce((s, l) => s + l.amountCents, 0);
        const u = unitById.get(id);
        return { name: u?.name ?? "—", slug: u?.slug ?? "", collectiveCents: collective, fundCents: fund, netCents: collective - fund };
      });
      const sum = (t: string) => lines.filter((l) => l.payeeType === t).reduce((s, l) => s + l.amountCents, 0);
      split = {
        source: settlement ? "settlement" : "preview",
        settlementStatus: settlement?.status ?? null,
        period: rev.period,
        clusterName,
        revenueCode: rev.code,
        revenueCategory: REVENUE_CATEGORIES[rev.category] ?? rev.category,
        revenueDescription: rev.description,
        isDemo: isDemoText(rev.description) || process.env.DEMO_MODE === "true",
        incomeCents: revenueRow.incomeCents,
        costCents: revenueRow.costCents,
        distributableCents: revenueRow.distributableCents,
        weightSource: revenueRow.weightSource ?? "equal",
        weight: mine.weight,
        weightTotal: mine.weightTotal,
        peers: revenueRow.bindingAmounts.map((b) => ({ code: b.bindingCode, title: peerBindings.find((x) => x.id === b.bindingId)?.element.title ?? "", amountCents: b.amountCents })),
        bindingCents: mine.amountCents,
        params: { collectiveBp: usedParams.collectiveBp, contributorBp: usedParams.contributorBp, operatorBp: usedParams.operatorBp, fundBp: usedParams.fundBp },
        collectiveCents: sum("collective"),
        fundCents: sum("fund"),
        collectiveNetCents: sum("collective") - sum("fund"),
        units,
        contributorCents: sum("contributor"),
        contributorHeads: new Set(lines.filter((l) => l.payeeType === "contributor").map((l) => l.userId ?? "")).size,
        operatorCents: sum("operator"),
      };
    }
  }

  return { trace, applications, usage, params, split, noticeId };
}

/** 结算单出单 / 作废 / 确认后，刷新相关作品的溯源页缓存（“试算”与“已公示”的标注随之更新） */
export async function revalidateSettlementTraces(settlementId: string) {
  const lines = await prisma.settlementLine.findMany({ where: { settlementId }, select: { binding: { select: { code: true } } }, distinct: ["bindingId"] });
  const { revalidateTrace } = await import("./bindings");
  for (const l of lines) await revalidateTrace(l.binding?.code);
  try {
    const { revalidatePath } = await import("next/cache");
    revalidatePath("/notices");
  } catch {
    // 非 Next 运行环境忽略
  }
}
