// AC-20 ~ AC-26：结算引擎单元测试（SRS 9.4）
import { describe, expect, it } from "vitest";
import { allocate } from "@/server/settlement/allocate";
import { runSettlement, type EngineBinding, type EngineInput, type EngineParams } from "@/server/settlement/engine";

const yuan = (y: number) => Math.round(y * 100);
const params: EngineParams = { id: "p1", collectiveBp: 4000, contributorBp: 3000, operatorBp: 3000, fundBp: 1000 };

function singleBinding(id: string, code: string, unitId: string, userId: string): EngineBinding {
  return {
    id,
    code,
    unitShares: [{ unitId, bp: 10000 }],
    materials: [{ id: `m-${id}`, code: null, isPublicSymbol: false, contributors: [{ id: `c-${id}`, userId, communityUnitId: null, bp: 10000 }] }],
  };
}

function sumBy<T>(arr: T[], f: (x: T) => boolean, v: (x: T) => number) {
  return arr.filter(f).reduce((s, x) => s + v(x), 0);
}

describe("allocate（BR-507 最大余额法）", () => {
  it("各份之和严格等于整体", () => {
    expect(allocate(10001, [1, 1])).toEqual([5001, 5000]);
    expect(allocate(10000, [1, 1, 1])).toEqual([3334, 3333, 3333]);
    expect(allocate(100, [4000, 3000, 3000])).toEqual([40, 30, 30]);
    const r = allocate(1, [4000, 3000, 3000]);
    expect(r).toEqual([1, 0, 0]);
  });
  it("零权重项不分到余数", () => {
    expect(allocate(5, [0, 1])).toEqual([0, 5]);
  });
});

describe("结算引擎", () => {
  it("AC-20 支撑材料表 7-10 示例", () => {
    const input: EngineInput = {
      params,
      revenues: [
        { id: "r1", code: "R-0001", amountCents: yuan(100000), hasEvidence: true, bindings: [{ bindingId: "b5", weight: null }, { bindingId: "b6", weight: null }] },
      ],
      costs: [{ id: "c1", amountCents: yuan(20000), revenueId: "r1", hasEvidence: true }],
      usages: [],
      bindings: [singleBinding("b5", "BD-005", "louxia", "u1"), singleBinding("b6", "BD-006", "louxia", "u2")],
    };
    const out = runSettlement(input);
    const louxia = out.totals.perUnit.find((u) => u.unitId === "louxia")!;
    expect(louxia.collectiveCents).toBe(yuan(32000));
    expect(louxia.fundCents).toBe(yuan(3200));
    expect(louxia.netCents).toBe(yuan(28800));
    expect(sumBy(out.lines, (l) => l.userId === "u1", (l) => l.amountCents)).toBe(yuan(12000));
    expect(sumBy(out.lines, (l) => l.userId === "u2", (l) => l.amountCents)).toBe(yuan(12000));
    expect(out.totals.contributorCents).toBe(yuan(24000));
    expect(out.totals.contributorCount).toBe(2);
    expect(out.totals.operatorCents).toBe(yuan(24000));
    expect(out.totals.distributableCents).toBe(yuan(80000));
    expect(out.totals.collectiveCents + out.totals.contributorCents + out.totals.operatorCents).toBe(yuan(80000));
    expect(out.revenues[0].weightSource).toBe("equal");
  });

  it("AC-21 跨单元", () => {
    const b: EngineBinding = {
      id: "bx",
      code: "BD-010",
      unitShares: [
        { unitId: "huyang", bp: 5000 },
        { unitId: "dapo", bp: 5000 },
      ],
      materials: [
        { id: "m1", code: "M-1", isPublicSymbol: false, contributors: [{ id: "c1", userId: "jia", communityUnitId: null, bp: 10000 }] },
        { id: "m2", code: "M-2", isPublicSymbol: false, contributors: [{ id: "c2", userId: "yi", communityUnitId: null, bp: 10000 }] },
      ],
    };
    const out = runSettlement({
      params,
      revenues: [{ id: "r1", code: "R-1", amountCents: yuan(1000), hasEvidence: true, bindings: [{ bindingId: "bx", weight: null }] }],
      costs: [],
      usages: [],
      bindings: [b],
    });
    const unit = (id: string) => out.totals.perUnit.find((u) => u.unitId === id)!;
    expect(unit("huyang").collectiveCents).toBe(yuan(200));
    expect(unit("huyang").fundCents).toBe(yuan(20));
    expect(unit("dapo").collectiveCents).toBe(yuan(200));
    expect(unit("dapo").fundCents).toBe(yuan(20));
    expect(sumBy(out.lines, (l) => l.userId === "jia", (l) => l.amountCents)).toBe(yuan(150));
    expect(sumBy(out.lines, (l) => l.userId === "yi", (l) => l.amountCents)).toBe(yuan(150));
    expect(out.totals.operatorCents).toBe(yuan(300));
  });

  it("AC-22 公共文化符号", () => {
    const b: EngineBinding = {
      id: "bp",
      code: "BD-011",
      unitShares: [{ unitId: "jingtoucun", bp: 10000 }],
      materials: [{ id: "m1", code: "M-1", isPublicSymbol: true, contributors: [{ id: "c1", userId: null, communityUnitId: "jingtoucun", bp: 10000 }] }],
    };
    const out = runSettlement({
      params,
      revenues: [{ id: "r1", code: "R-1", amountCents: yuan(1000), hasEvidence: true, bindings: [{ bindingId: "bp", weight: null }] }],
      costs: [],
      usages: [],
      bindings: [b],
    });
    const u = out.totals.perUnit.find((x) => x.unitId === "jingtoucun")!;
    expect(u.collectiveCents).toBe(yuan(700));
    expect(u.fundCents).toBe(yuan(70));
    expect(out.lines.filter((l) => l.payeeType === "contributor")).toHaveLength(0);
    expect(out.totals.operatorCents).toBe(yuan(300));
  });

  it("AC-23 按调用量拆分", () => {
    const out = runSettlement({
      params,
      revenues: [{ id: "r1", code: "R-1", amountCents: yuan(400), hasEvidence: true, bindings: [{ bindingId: "b1", weight: null }, { bindingId: "b2", weight: null }] }],
      costs: [],
      usages: [
        { revenueId: "r1", bindingId: "b1", quantity: 1 },
        { revenueId: "r1", bindingId: "b1", quantity: 2 },
        { revenueId: "r1", bindingId: "b2", quantity: 1 },
      ],
      bindings: [singleBinding("b1", "BD-001", "louxia", "u1"), singleBinding("b2", "BD-002", "louxia", "u2")],
    });
    const r = out.revenues[0];
    expect(r.weightSource).toBe("usage");
    expect(r.bindingAmounts.find((x) => x.bindingCode === "BD-001")!.amountCents).toBe(yuan(300));
    expect(r.bindingAmounts.find((x) => x.bindingCode === "BD-002")!.amountCents).toBe(yuan(100));
    expect(sumBy(out.lines, (l) => l.bindingId === "b1" && l.payeeType !== "fund", (l) => l.amountCents)).toBe(yuan(300));
  });

  it("AC-24 公共成本分摊", () => {
    const out = runSettlement({
      params,
      revenues: [
        { id: "r1", code: "R-1", amountCents: yuan(600), hasEvidence: true, bindings: [{ bindingId: "b1", weight: null }] },
        { id: "r2", code: "R-2", amountCents: yuan(400), hasEvidence: true, bindings: [{ bindingId: "b1", weight: null }] },
      ],
      costs: [{ id: "c1", amountCents: yuan(100), revenueId: null, hasEvidence: true }],
      usages: [],
      bindings: [singleBinding("b1", "BD-001", "louxia", "u1")],
    });
    expect(out.revenues.find((r) => r.revenueId === "r1")!.distributableCents).toBe(yuan(540));
    expect(out.revenues.find((r) => r.revenueId === "r2")!.distributableCents).toBe(yuan(360));
  });

  it("AC-25 亏损", () => {
    const out = runSettlement({
      params,
      revenues: [{ id: "r1", code: "R-1", amountCents: yuan(1000), hasEvidence: true, bindings: [{ bindingId: "b1", weight: null }] }],
      costs: [{ id: "c1", amountCents: yuan(1500), revenueId: "r1", hasEvidence: true }],
      usages: [],
      bindings: [singleBinding("b1", "BD-001", "louxia", "u1")],
    });
    expect(out.lines).toHaveLength(0);
    expect(out.revenues[0].lossCents).toBe(yuan(500));
    expect(out.warnings.join()).toContain("本笔亏损 500.00 元");
  });

  it("AC-26 取整：100.01 两条等权绑定，结果为整数分且总和不变、可重复", () => {
    const input: EngineInput = {
      params,
      revenues: [{ id: "r1", code: "R-1", amountCents: 10001, hasEvidence: true, bindings: [{ bindingId: "b1", weight: null }, { bindingId: "b2", weight: null }] }],
      costs: [],
      usages: [],
      bindings: [singleBinding("b1", "BD-001", "louxia", "u1"), singleBinding("b2", "BD-002", "qingzhu", "u2")],
    };
    const a = runSettlement(input);
    const b = runSettlement(structuredClone(input));
    expect(a).toEqual(b);
    for (const l of a.lines) expect(Number.isInteger(l.amountCents)).toBe(true);
    const sum = sumBy(a.lines, (l) => l.payeeType !== "fund", (l) => l.amountCents);
    expect(sum).toBe(10001);
    expect(a.revenues[0].bindingAmounts.map((x) => x.amountCents)).toEqual([5001, 5000]);
    // 基金行之和 = 各集体行基金之和，且实得 + 基金 = 集体
    for (const u of a.totals.perUnit) expect(u.netCents + u.fundCents).toBe(u.collectiveCents);
  });

  it("BR-604 无凭证的收益与成本不参与结算", () => {
    const out = runSettlement({
      params,
      revenues: [{ id: "r1", code: "R-1", amountCents: yuan(100), hasEvidence: false, bindings: [{ bindingId: "b1", weight: null }] }],
      costs: [{ id: "c1", amountCents: yuan(10), revenueId: null, hasEvidence: false }],
      usages: [],
      bindings: [singleBinding("b1", "BD-001", "louxia", "u1")],
    });
    expect(out.lines).toHaveLength(0);
    expect(out.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it("手填权重优先于调用量", () => {
    const out = runSettlement({
      params,
      revenues: [{ id: "r1", code: "R-1", amountCents: yuan(100), hasEvidence: true, bindings: [{ bindingId: "b1", weight: 1 }, { bindingId: "b2", weight: 3 }] }],
      costs: [],
      usages: [{ revenueId: "r1", bindingId: "b1", quantity: 10 }],
      bindings: [singleBinding("b1", "BD-001", "louxia", "u1"), singleBinding("b2", "BD-002", "louxia", "u2")],
    });
    expect(out.revenues[0].weightSource).toBe("manual");
    expect(out.revenues[0].bindingAmounts.map((x) => x.amountCents)).toEqual([2500, 7500]);
  });

  it("参数不合法时拒绝计算", () => {
    expect(() =>
      runSettlement({ params: { ...params, fundBp: 500 }, revenues: [], costs: [], usages: [], bindings: [] }),
    ).toThrow();
  });
});
