/**
 * 结算引擎（SRS 5.4，BR-501 ~ BR-508）
 *
 * 纯函数：不访问数据库，输入收益、成本、使用记录、绑定（含单元份额与来源素材贡献人）和分配参数，
 * 输出分配行及算式。全程整数“分”运算，每一次拆分都用最大余额法（BR-507）。
 */
import { allocate, allocateEqually } from "./allocate";

export const BP = 10000; // 万分比基数

export interface EngineParams {
  id: string;
  collectiveBp: number; // 村集体 pc
  contributorBp: number; // 贡献村民 pv
  operatorBp: number; // 运营主体 po
  fundBp: number; // 基金 f
}

export interface EngineContributor {
  id: string;
  userId: string | null;
  communityUnitId: string | null;
  bp: number;
}

export interface EngineMaterial {
  id: string;
  code: string | null;
  isPublicSymbol: boolean;
  contributors: EngineContributor[];
}

export interface EngineBinding {
  id: string;
  code: string;
  unitShares: { unitId: string; bp: number }[];
  materials: EngineMaterial[];
}

export interface EngineRevenue {
  id: string;
  code: string;
  amountCents: number;
  hasEvidence: boolean;
  bindings: { bindingId: string; weight: number | null; weightReason?: string | null }[];
}

export interface EngineCost {
  id: string;
  amountCents: number;
  revenueId: string | null;
  hasEvidence: boolean;
}

export interface EngineUsage {
  revenueId: string;
  bindingId: string;
  quantity: number;
}

export interface EngineInput {
  params: EngineParams;
  revenues: EngineRevenue[];
  costs: EngineCost[];
  usages: EngineUsage[];
  bindings: EngineBinding[];
}

export type LineSource = "collective" | "public_symbol" | "contributor" | "operator" | "fund";
export type PayeeType = "collective" | "contributor" | "operator" | "fund";

export interface CalcStep {
  label: string;
  base: number; // 被拆分的金额（分）
  ratio: string; // 比例说明
  result: number; // 结果（分）
}

export interface EngineLine {
  key: string;
  parentKey: string | null;
  revenueId: string;
  bindingId: string;
  payeeType: PayeeType;
  source: LineSource;
  unitId: string | null;
  userId: string | null;
  amountCents: number;
  sortOrder: number;
  calc: {
    revenueCode: string;
    bindingCode: string;
    I: number;
    C: number;
    Cdirect: number;
    Cpublic: number;
    D: number;
    weightSource: WeightSource;
    weight: string;
    A: number;
    paramsId: string;
    params: { collectiveBp: number; contributorBp: number; operatorBp: number; fundBp: number };
    steps: CalcStep[][]; // 合并行时有多组
  };
}

export type WeightSource = "manual" | "usage" | "equal";

export interface RevenueResult {
  revenueId: string;
  code: string;
  incomeCents: number;
  directCostCents: number;
  publicCostCents: number;
  costCents: number;
  distributableCents: number;
  lossCents: number; // > 0 表示亏损
  excludedReason: string | null;
  weightSource: WeightSource | null;
  bindingAmounts: { bindingId: string; bindingCode: string; weight: number; weightTotal: number; amountCents: number }[];
}

export interface UnitTotal {
  unitId: string;
  collectiveCents: number; // 村集体分配额（含基金）
  fundCents: number; // 其中基金
  netCents: number; // 实得
}

export interface EngineTotals {
  incomeCents: number;
  costCents: number;
  distributableCents: number;
  collectiveCents: number;
  fundCents: number;
  collectiveNetCents: number;
  contributorCents: number;
  contributorCount: number;
  operatorCents: number;
  lossCents: number;
  perUnit: UnitTotal[];
}

export interface EngineOutput {
  lines: EngineLine[];
  revenues: RevenueResult[];
  totals: EngineTotals;
  warnings: string[];
}

function cmp(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function pct(bp: number) {
  return `${(bp / 100).toFixed(2).replace(/\.?0+$/, "")}%`;
}

export function validateParams(p: EngineParams): string[] {
  const errs: string[] = [];
  for (const k of ["collectiveBp", "contributorBp", "operatorBp", "fundBp"] as const) {
    if (!Number.isInteger(p[k]) || p[k] < 0) errs.push(`${k} 必须是非负整数`);
  }
  if (p.collectiveBp + p.contributorBp + p.operatorBp !== BP) errs.push("村集体 + 贡献村民 + 运营主体 必须等于 100%");
  if (p.fundBp < 1000 || p.fundBp > BP) errs.push("基金比例必须介于 10% 与 100% 之间");
  return errs;
}

export function runSettlement(input: EngineInput): EngineOutput {
  const { params } = input;
  const paramErrs = validateParams(params);
  if (paramErrs.length) throw new Error(`分配参数不合法：${paramErrs.join("；")}`);

  const warnings: string[] = [];
  const bindingMap = new Map(input.bindings.map((b) => [b.id, b]));
  const revenues = [...input.revenues].sort((a, b) => cmp(a.id, b.id));

  // 1) 参与结算的收益（BR-604：无凭证不参与）
  const included: EngineRevenue[] = [];
  const results = new Map<string, RevenueResult>();
  for (const r of revenues) {
    const res: RevenueResult = {
      revenueId: r.id,
      code: r.code,
      incomeCents: r.amountCents,
      directCostCents: 0,
      publicCostCents: 0,
      costCents: 0,
      distributableCents: 0,
      lossCents: 0,
      excludedReason: null,
      weightSource: null,
      bindingAmounts: [],
    };
    results.set(r.id, res);
    if (!r.hasEvidence) {
      res.excludedReason = "缺少凭证，未参与结算";
      warnings.push(`收益 ${r.code} 缺少凭证，未参与本期结算`);
      continue;
    }
    if (r.bindings.length === 0) {
      res.excludedReason = "未关联确权记录，未参与结算";
      warnings.push(`收益 ${r.code} 未关联任何确权记录，未参与本期结算`);
      continue;
    }
    const missing = r.bindings.find((rb) => !bindingMap.has(rb.bindingId));
    if (missing) throw new Error(`收益 ${r.code} 关联的确权记录 ${missing.bindingId} 不存在`);
    included.push(r);
  }
  const includedIds = new Set(included.map((r) => r.id));

  // 2) 成本：直接成本 + 公共成本（BR-502）
  let publicCost = 0;
  for (const c of [...input.costs].sort((a, b) => cmp(a.id, b.id))) {
    if (!c.hasEvidence) {
      warnings.push(`成本 ${c.id} 缺少凭证，未参与本期结算`);
      continue;
    }
    if (c.revenueId) {
      const res = results.get(c.revenueId);
      if (!res) {
        warnings.push(`成本 ${c.id} 关联的收益不在本期，按当期公共成本处理`);
        publicCost += c.amountCents;
      } else if (!includedIds.has(c.revenueId)) {
        warnings.push(`成本 ${c.id} 关联的收益 ${res.code} 未参与结算，该成本一并排除`);
      } else {
        res.directCostCents += c.amountCents;
      }
    } else {
      publicCost += c.amountCents;
    }
  }
  if (publicCost > 0) {
    if (included.length === 0) {
      warnings.push(`当期公共成本 ${(publicCost / 100).toFixed(2)} 元没有可分摊的收益`);
    } else {
      const totalIncome = included.reduce((s, r) => s + r.amountCents, 0);
      const shares =
        totalIncome > 0 ? allocate(publicCost, included.map((r) => r.amountCents)) : allocateEqually(publicCost, included.length);
      included.forEach((r, i) => (results.get(r.id)!.publicCostCents = shares[i]));
    }
  }

  // 3) 逐笔收益分配
  const lineMap = new Map<string, EngineLine>();
  let seq = 0;
  const addComponent = (
    l: Omit<EngineLine, "key" | "sortOrder" | "calc" | "parentKey"> & { calc: Omit<EngineLine["calc"], "steps"> },
    steps: CalcStep[],
  ) => {
    if (l.amountCents === 0) return;
    const key = [l.revenueId, l.bindingId, l.payeeType, l.unitId ?? "", l.userId ?? "", l.source].join("|");
    const existing = lineMap.get(key);
    if (existing) {
      existing.amountCents += l.amountCents;
      existing.calc.steps.push(steps);
    } else {
      lineMap.set(key, { ...l, key, parentKey: null, sortOrder: seq++, calc: { ...l.calc, steps: [steps] } });
    }
  };

  for (const r of included) {
    const res = results.get(r.id)!;
    res.costCents = res.directCostCents + res.publicCostCents;
    const net = r.amountCents - res.costCents;
    if (net <= 0) {
      res.distributableCents = 0;
      res.lossCents = net < 0 ? -net : 0;
      if (net < 0) warnings.push(`收益 ${r.code} 本笔亏损 ${(-net / 100).toFixed(2)} 元，不产生分配行`);
      continue;
    }
    const D = net;
    res.distributableCents = D;

    // BR-503 绑定权重
    const rbs = [...r.bindings].sort((a, b) => cmp(a.bindingId, b.bindingId));
    let weights: number[];
    let source: WeightSource;
    if (rbs.every((b) => b.weight !== null && b.weight !== undefined && b.weight > 0)) {
      weights = rbs.map((b) => b.weight as number);
      source = "manual";
    } else {
      const usage = rbs.map((b) =>
        input.usages.filter((u) => u.revenueId === r.id && u.bindingId === b.bindingId).reduce((s, u) => s + u.quantity, 0),
      );
      if (usage.reduce((a, b) => a + b, 0) > 0) {
        weights = usage;
        source = "usage";
      } else {
        weights = rbs.map(() => 1);
        source = "equal";
      }
    }
    res.weightSource = source;
    const wTotal = weights.reduce((a, b) => a + b, 0);
    const amounts = allocate(D, weights);

    rbs.forEach((rb, bi) => {
      const b = bindingMap.get(rb.bindingId)!;
      const A = amounts[bi];
      res.bindingAmounts.push({ bindingId: b.id, bindingCode: b.code, weight: weights[bi], weightTotal: wTotal, amountCents: A });
      if (A === 0) return;
      const baseCalc = {
        revenueCode: r.code,
        bindingCode: b.code,
        I: r.amountCents,
        C: res.costCents,
        Cdirect: res.directCostCents,
        Cpublic: res.publicCostCents,
        D,
        weightSource: source,
        weight: `${weights[bi]}/${wTotal}`,
        A,
        paramsId: params.id,
        params: {
          collectiveBp: params.collectiveBp,
          contributorBp: params.contributorBp,
          operatorBp: params.operatorBp,
          fundBp: params.fundBp,
        },
      };
      const step0: CalcStep = {
        label: `绑定拆分（${source === "manual" ? "手填权重" : source === "usage" ? "按调用量" : "均分"}）`,
        base: D,
        ratio: `${weights[bi]}/${wTotal}`,
        result: A,
      };

      // BR-504 三方分配（顺序：村集体 > 贡献村民 > 运营主体）
      const [collective, pool, operator] = allocate(A, [params.collectiveBp, params.contributorBp, params.operatorBp]);

      // 村集体按单元份额（同类按 id 升序）
      const shares = [...b.unitShares].sort((x, y) => cmp(x.unitId, y.unitId));
      if (shares.length === 0) throw new Error(`确权记录 ${b.code} 没有单元份额`);
      const shareSum = shares.reduce((s, x) => s + x.bp, 0);
      if (shareSum !== BP) throw new Error(`确权记录 ${b.code} 单元份额合计不等于 100%`);
      const unitAmounts = allocate(collective, shares.map((s) => s.bp));
      shares.forEach((s, i) => {
        addComponent(
          { revenueId: r.id, bindingId: b.id, payeeType: "collective", source: "collective", unitId: s.unitId, userId: null, amountCents: unitAmounts[i], calc: baseCalc },
          [
            step0,
            { label: "三方分配 · 村集体", base: A, ratio: pct(params.collectiveBp), result: collective },
            { label: "单元份额", base: collective, ratio: pct(s.bp), result: unitAmounts[i] },
          ],
        );
      });

      // BR-505 贡献村民：先在 n 份素材间均分，再按贡献人占比
      const mats = [...b.materials].sort((x, y) => cmp(x.id, y.id));
      if (mats.length === 0) throw new Error(`确权记录 ${b.code} 没有来源素材`);
      const matAmounts = allocateEqually(pool, mats.length);
      mats.forEach((m, mi) => {
        const contribs = [...m.contributors].sort((x, y) => cmp(x.id, y.id));
        if (contribs.length === 0) throw new Error(`素材 ${m.code ?? m.id} 没有贡献人`);
        const sum = contribs.reduce((s, c) => s + c.bp, 0);
        if (sum !== BP) throw new Error(`素材 ${m.code ?? m.id} 贡献人占比合计不等于 100%`);
        const cAmounts = allocate(matAmounts[mi], contribs.map((c) => c.bp));
        contribs.forEach((c, ci) => {
          const steps: CalcStep[] = [
            step0,
            { label: "三方分配 · 贡献村民", base: A, ratio: pct(params.contributorBp), result: pool },
            { label: `来源素材均分（${m.code ?? "素材"}）`, base: pool, ratio: `1/${mats.length}`, result: matAmounts[mi] },
            {
              label: m.isPublicSymbol || c.communityUnitId ? "来源社区占比（公共文化符号并入村集体）" : "贡献人占比",
              base: matAmounts[mi],
              ratio: pct(c.bp),
              result: cAmounts[ci],
            },
          ];
          if (m.isPublicSymbol || c.communityUnitId) {
            if (!c.communityUnitId) throw new Error(`公共文化符号素材 ${m.code ?? m.id} 缺少来源社区`);
            addComponent(
              { revenueId: r.id, bindingId: b.id, payeeType: "collective", source: "public_symbol", unitId: c.communityUnitId, userId: null, amountCents: cAmounts[ci], calc: baseCalc },
              steps,
            );
          } else {
            addComponent(
              { revenueId: r.id, bindingId: b.id, payeeType: "contributor", source: "contributor", unitId: null, userId: c.userId, amountCents: cAmounts[ci], calc: baseCalc },
              steps,
            );
          }
        });
      });

      addComponent(
        { revenueId: r.id, bindingId: b.id, payeeType: "operator", source: "operator", unitId: null, userId: null, amountCents: operator, calc: baseCalc },
        [step0, { label: "三方分配 · 运营主体", base: A, ratio: pct(params.operatorBp), result: operator }],
      );
    });
  }

  // 4) BR-506 文化基金：每条村集体行拆出一条 fund 行（余数相同时优先实得）
  const baseLines = [...lineMap.values()];
  const fundLines: EngineLine[] = [];
  for (const l of baseLines) {
    if (l.payeeType !== "collective") continue;
    const [, fund] = allocate(l.amountCents, [BP - params.fundBp, params.fundBp]);
    if (fund === 0) continue;
    fundLines.push({
      ...l,
      key: `${l.key}|fund`,
      parentKey: l.key,
      payeeType: "fund",
      source: "fund",
      amountCents: fund,
      calc: {
        ...l.calc,
        steps: [[{ label: "文化基金提取", base: l.amountCents, ratio: pct(params.fundBp), result: fund }]],
      },
    });
  }

  const typeOrder: Record<LineSource, number> = { collective: 0, public_symbol: 1, fund: 2, contributor: 3, operator: 4 };
  const lines = [...baseLines, ...fundLines].sort((a, b) => {
    if (a.revenueId !== b.revenueId) return cmp(a.revenueId, b.revenueId);
    if (a.bindingId !== b.bindingId) return cmp(a.bindingId, b.bindingId);
    const ta = typeOrder[a.source];
    const tb = typeOrder[b.source];
    if (ta !== tb) return ta - tb;
    return cmp(`${a.unitId ?? ""}${a.userId ?? ""}`, `${b.unitId ?? ""}${b.userId ?? ""}`);
  });
  lines.forEach((l, i) => (l.sortOrder = i));

  // 5) 汇总
  const perUnit = new Map<string, UnitTotal>();
  const contributors = new Set<string>();
  const totals: EngineTotals = {
    incomeCents: 0,
    costCents: 0,
    distributableCents: 0,
    collectiveCents: 0,
    fundCents: 0,
    collectiveNetCents: 0,
    contributorCents: 0,
    contributorCount: 0,
    operatorCents: 0,
    lossCents: 0,
    perUnit: [],
  };
  for (const r of included) {
    const res = results.get(r.id)!;
    totals.incomeCents += res.incomeCents;
    totals.costCents += res.costCents;
    totals.distributableCents += res.distributableCents;
    totals.lossCents += res.lossCents;
  }
  for (const l of lines) {
    if (l.payeeType === "collective" || l.payeeType === "fund") {
      const u = perUnit.get(l.unitId!) ?? { unitId: l.unitId!, collectiveCents: 0, fundCents: 0, netCents: 0 };
      if (l.payeeType === "collective") u.collectiveCents += l.amountCents;
      else u.fundCents += l.amountCents;
      u.netCents = u.collectiveCents - u.fundCents;
      perUnit.set(l.unitId!, u);
    }
    if (l.payeeType === "collective") totals.collectiveCents += l.amountCents;
    if (l.payeeType === "fund") totals.fundCents += l.amountCents;
    if (l.payeeType === "contributor") {
      totals.contributorCents += l.amountCents;
      contributors.add(l.userId ?? "(无档案)");
    }
    if (l.payeeType === "operator") totals.operatorCents += l.amountCents;
  }
  totals.collectiveNetCents = totals.collectiveCents - totals.fundCents;
  totals.contributorCount = contributors.size;
  totals.perUnit = [...perUnit.values()].sort((a, b) => cmp(a.unitId, b.unitId));

  // 自检：三方之和必须严格等于可分配收益（差 0 分）
  const distributed = totals.collectiveCents + totals.contributorCents + totals.operatorCents;
  if (distributed !== totals.distributableCents) {
    throw new Error(`结算自检失败：分配合计 ${distributed} ≠ 可分配 ${totals.distributableCents}`);
  }

  return { lines, revenues: [...results.values()], totals, warnings };
}
