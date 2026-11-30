import { randomUUID } from "node:crypto";
import type { Prisma, SettlementStatus } from "@prisma/client";
import { z } from "zod";
import { prisma, tx, type Db } from "../db";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import {
  clusterFilter,
  clusterScope,
  hasRole,
  inClusterScope,
  requireActor,
  requireClusterRole,
  requireRole,
  villageAdminUnits,
  type Actor,
} from "../auth/actor";
import { audit } from "../audit";
import { notify } from "../notify";
import { runSettlement, type EngineBinding, type EngineInput, type EngineTotals, type RevenueResult } from "../settlement/engine";
import { attachFiles } from "./files";
import { assertTextOk } from "../miniprogram/content-check";
import { isValidPeriod, parseShanghaiDate, periodRange } from "@/lib/format";
import { PAY_METHODS } from "@/lib/labels";

export interface SettlementTotalsJson {
  totals: EngineTotals;
  revenues: RevenueResult[];
  warnings: string[];
  params: { id: string; collectiveBp: number; contributorBp: number; operatorBp: number; fundBp: number; publicityDays: number };
}

export const PUBLIC_STATUSES: SettlementStatus[] = ["issued", "confirmed", "paid"];

/** FR-609：生成结算单时使用该季度第一天生效的参数版本 */
export async function paramsForPeriod(db: Db, clusterId: string, period: string) {
  const { start } = periodRange(period);
  return db.distributionParams.findFirst({
    where: { clusterId, effectiveFrom: { lte: start } },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
  });
}

/** 从数据库组装引擎输入（引擎本身是纯函数） */
export async function buildEngineInput(db: Db, clusterId: string, period: string, params: { id: string; collectivePct: number; contributorPct: number; operatorPct: number; fundPct: number }) {
  const revenues = await db.revenue.findMany({ where: { clusterId, period, deletedAt: null }, include: { bindings: true } });
  const costs = await db.cost.findMany({ where: { clusterId, period, deletedAt: null } });
  const revenueIds = revenues.map((r) => r.id);
  const usages = await db.usageRecord.findMany({ where: { revenueId: { in: revenueIds } } });
  const bindingIds = [...new Set(revenues.flatMap((r) => r.bindings.map((b) => b.bindingId)))];
  const bindings = await db.binding.findMany({
    where: { id: { in: bindingIds } },
    include: { shares: true, element: { include: { sources: { include: { material: { include: { contributors: true } } } } } } },
  });
  const input: EngineInput = {
    params: { id: params.id, collectiveBp: params.collectivePct, contributorBp: params.contributorPct, operatorBp: params.operatorPct, fundBp: params.fundPct },
    revenues: revenues.map((r) => ({
      id: r.id,
      code: r.code,
      amountCents: r.amountCents,
      hasEvidence: r.evidenceFileIds.length > 0,
      bindings: r.bindings.map((b) => ({ bindingId: b.bindingId, weight: b.weight, weightReason: b.weightReason })),
    })),
    costs: costs.map((c) => ({ id: c.id, amountCents: c.amountCents, revenueId: c.revenueId, hasEvidence: c.evidenceFileIds.length > 0 })),
    usages: usages.map((u) => ({ revenueId: u.revenueId!, bindingId: u.bindingId, quantity: u.quantity })),
    bindings: bindings.map(
      (b): EngineBinding => ({
        id: b.id,
        code: b.code ?? b.id,
        unitShares: b.shares.map((s) => ({ unitId: s.unitId, bp: s.sharePercent })),
        materials: b.element.sources.map((s) => ({
          id: s.material.id,
          code: s.material.code,
          isPublicSymbol: s.material.isPublicSymbol,
          contributors: s.material.contributors.map((c) => ({ id: c.id, userId: c.userId, communityUnitId: c.communityUnitId, bp: c.sharePercent })),
        })),
      }),
    ),
  };
  return input;
}

export const generateSchema = z.object({
  clusterId: z.string().min(1),
  period: z.string().refine(isValidPeriod, "结算期格式应为 2026Q4"),
});

/** FR-603：生成 draft；draft 可重复生成并覆盖旧 draft */
export async function generateSettlement(a: Actor | null, input: z.input<typeof generateSchema>) {
  const d = generateSchema.parse(input);
  const actor = requireClusterRole(a, "operator", d.clusterId);
  return tx(
    async (t) => {
      await t.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`settlement:${d.clusterId}:${d.period}`}))`;
      const live = await t.settlement.findFirst({ where: { clusterId: d.clusterId, period: d.period, status: { not: "void" } } });
      if (live && live.status !== "draft") {
        throw conflict("SETTLEMENT_EXISTS", `该期已有${live.status === "issued" ? "公示中" : "已确认"}的结算单 v${live.version}，如需重新计算请先作废`);
      }
      const params = await paramsForPeriod(t, d.clusterId, d.period);
      if (!params) throw badRequest("NO_PARAMS", "该季度第一天没有生效的分配参数");
      const input = await buildEngineInput(t, d.clusterId, d.period, params);
      const out = runSettlement(input);
      const totalsJson: SettlementTotalsJson = {
        totals: out.totals,
        revenues: out.revenues,
        warnings: out.warnings,
        params: { id: params.id, collectiveBp: params.collectivePct, contributorBp: params.contributorPct, operatorBp: params.operatorPct, fundBp: params.fundPct, publicityDays: params.publicityDays },
      };
      let settlement;
      if (live) {
        await t.settlementLine.deleteMany({ where: { settlementId: live.id } });
        settlement = await t.settlement.update({
          where: { id: live.id },
          data: { paramsId: params.id, generatedById: actor.id, generatedAt: new Date(), totalsJson: totalsJson as unknown as Prisma.InputJsonValue },
        });
      } else {
        const max = await t.settlement.aggregate({ where: { clusterId: d.clusterId, period: d.period }, _max: { version: true } });
        settlement = await t.settlement.create({
          data: {
            clusterId: d.clusterId,
            period: d.period,
            version: (max._max.version ?? 0) + 1,
            paramsId: params.id,
            status: "draft",
            generatedById: actor.id,
            totalsJson: totalsJson as unknown as Prisma.InputJsonValue,
          },
        });
      }
      const idByKey = new Map(out.lines.map((l) => [l.key, randomUUID()]));
      if (out.lines.length) {
        await t.settlementLine.createMany({
          data: out.lines.map((l) => ({
            id: idByKey.get(l.key)!,
            settlementId: settlement.id,
            revenueId: l.revenueId,
            bindingId: l.bindingId,
            payeeType: l.payeeType,
            unitId: l.unitId,
            userId: l.userId,
            parentLineId: l.parentKey ? idByKey.get(l.parentKey)! : null,
            amountCents: l.amountCents,
            calcDetailJson: { ...l.calc, source: l.source } as unknown as Prisma.InputJsonValue,
            sortOrder: l.sortOrder,
          })),
        });
      }
      await audit(t, {
        actorId: actor.id,
        action: live ? "settlement.regenerate" : "settlement.generate",
        entityType: "Settlement",
        entityId: settlement.id,
        after: { period: d.period, version: settlement.version, totals: out.totals, warnings: out.warnings },
        ip: actor.ip,
      });
      return settlement;
    },
    { timeout: 60000 },
  );
}

async function loadForAction(t: Db, id: string) {
  await t.$executeRaw`SELECT 1 FROM "Settlement" WHERE id = ${id} FOR UPDATE`;
  const s = await t.settlement.findUnique({ where: { id }, include: { lines: true, params: true } });
  if (!s) throw notFound("结算单不存在");
  return s;
}

async function stakeholders(t: Db, lines: { userId: string | null; unitId: string | null }[]) {
  const unitIds = [...new Set(lines.map((l) => l.unitId).filter(Boolean))] as string[];
  const admins = await t.roleAssignment.findMany({ where: { role: "village_admin", unitId: { in: unitIds } } });
  return [...lines.map((l) => l.userId), ...admins.map((r) => r.userId)];
}

/** FR-604：出单 → 公示，金额锁定 */
export async function issueSettlement(a: Actor | null, id: string) {
  const actor = requireRole(a, "operator");
  return tx(async (t) => {
    const s = await loadForAction(t, id);
    if (!inClusterScope(actor, "operator", s.clusterId)) throw forbidden();
    if (s.status !== "draft") throw conflict("STATE_CONFLICT", "只有草稿可以出单");
    const now = new Date();
    const publicityEndsAt = new Date(now.getTime() + s.params.publicityDays * 24 * 3600 * 1000);
    const updated = await t.settlement.update({ where: { id }, data: { status: "issued", issuedAt: now, publicityEndsAt } });
    await audit(t, { actorId: actor.id, action: "settlement.issue", entityType: "Settlement", entityId: id, before: { status: "draft" }, after: { status: "issued", publicityEndsAt }, ip: actor.ip });
    await notify(t, await stakeholders(t, s.lines), {
      type: "settlement.issued",
      title: `${s.period} 收益结算单已出单公示`,
      body: `公示期至 ${publicityEndsAt.toISOString().slice(0, 10)}，如有异议请在公示期内提出`,
      link: "/me/earnings",
    });
    return updated;
  });
}

/** BR-603：issued 后金额变化只能作废当前版本，再生成 version + 1 */
export async function voidSettlement(a: Actor | null, id: string, input: { reason?: string }) {
  const actor = requireRole(a, "operator");
  const reason = input?.reason?.trim();
  if (!reason) throw badRequest("REASON_REQUIRED", "作废原因必填");
  return tx(async (t) => {
    const s = await loadForAction(t, id);
    if (!inClusterScope(actor, "operator", s.clusterId)) throw forbidden();
    if (s.status !== "issued" && s.status !== "draft") throw conflict("STATE_CONFLICT", "已确认的结算单不允许作废");
    const updated = await t.settlement.update({ where: { id }, data: { status: "void", voidReason: reason, voidedAt: new Date() } });
    await t.objection.updateMany({ where: { settlementId: id, status: "open" }, data: { status: "resolved", response: `结算单已作废：${reason}`, resolvedById: actor.id, resolvedAt: new Date() } });
    await audit(t, { actorId: actor.id, action: "settlement.void", entityType: "Settlement", entityId: id, before: { status: s.status }, after: { status: "void", reason }, ip: actor.ip });
    if (s.status === "issued") {
      await notify(t, await stakeholders(t, s.lines), { type: "settlement.void", title: `${s.period} 结算单 v${s.version} 已作废`, body: `原因：${reason}`, link: "/me/earnings" });
    }
    return updated;
  });
}

/** FR-606 / BR-602：公示期满且无 open 异议时，镇级审核员确认；确认时自动写入基金台账 */
export async function confirmSettlement(a: Actor | null, id: string, now = new Date()) {
  const actor = requireRole(a, "town_reviewer");
  return tx(async (t) => {
    const s = await loadForAction(t, id);
    if (!inClusterScope(actor, "town_reviewer", s.clusterId)) throw forbidden();
    if (s.status !== "issued") throw conflict("STATE_CONFLICT", "只有公示中的结算单可以确认");
    const open = await t.objection.count({ where: { settlementId: id, status: "open" } });
    if (open > 0) throw conflict("OPEN_OBJECTIONS", `还有 ${open} 条异议未处理，不能确认`);
    if (!s.publicityEndsAt || now <= s.publicityEndsAt) throw conflict("PUBLICITY_NOT_ENDED", "公示期未满，不能确认");
    // fund 行在确认时自动记为已划拨
    const fundLines = s.lines.filter((l) => l.payeeType === "fund");
    await t.settlementLine.updateMany({
      where: { settlementId: id, payeeType: "fund" },
      data: { paidAt: now, payMethod: "fund_transfer", paidRecordedById: actor.id },
    });
    const perUnit = new Map<string, number>();
    for (const l of fundLines) perUnit.set(l.unitId!, (perUnit.get(l.unitId!) ?? 0) + l.amountCents);
    for (const [unitId, amountCents] of perUnit) {
      await t.fundLedger.create({ data: { unitId, settlementId: id, direction: "in", amountCents, note: `${s.period} 结算 v${s.version} 文化基金提取`, recordedById: actor.id } });
    }
    const nonFundUnpaid = s.lines.filter((l) => l.payeeType !== "fund" && !l.paidAt).length;
    const status = nonFundUnpaid === 0 ? "paid" : "confirmed";
    const updated = await t.settlement.update({ where: { id }, data: { status, confirmedAt: now, confirmedById: actor.id, paidAt: status === "paid" ? now : null } });
    await audit(t, { actorId: actor.id, action: "settlement.confirm", entityType: "Settlement", entityId: id, before: { status: "issued" }, after: { status, fund: Object.fromEntries(perUnit) }, ip: actor.ip });
    await notify(t, await stakeholders(t, s.lines), { type: "settlement.confirmed", title: `${s.period} 结算单已确认`, body: "等待线下付款", link: "/me/earnings" });
    return updated;
  });
}

// ───────── FR-605 异议 ─────────

export const objectionSchema = z
  .object({
    lineId: z.string().nullable().optional(),
    content: z.string().trim().max(500, "异议内容不超过 500 字").default(""),
    /** 小程序 FR-MP-603：可改为录音一段 */
    audioFileId: z.string().nullable().optional(),
  })
  .refine((d) => d.content.length > 0 || !!d.audioFileId, { message: "请填写异议内容", path: ["content"] });

export async function raiseObjection(a: Actor | null, settlementId: string, input: z.input<typeof objectionSchema>) {
  const actor = requireActor(a);
  const d = objectionSchema.parse(input);
  if (d.content) await assertTextOk({ userId: actor.id, text: d.content, targetType: "objection", targetId: settlementId, scene: 2 });
  return tx(async (t) => {
    const s = await t.settlement.findUnique({ where: { id: settlementId }, include: { lines: { include: { user: true } } } });
    if (!s) throw notFound("结算单不存在");
    if (s.status !== "issued") throw conflict("STATE_CONFLICT", "只能对公示中的结算单提出异议");
    const myUnits = villageAdminUnits(actor);
    if (d.lineId) {
      const line = s.lines.find((l) => l.id === d.lineId);
      if (!line) throw badRequest("LINE_NOT_FOUND", "分配行不存在");
      const own = line.userId === actor.id;
      const unitLine = (line.unitId && myUnits.includes(line.unitId)) || (line.user?.unitId && myUnits.includes(line.user.unitId));
      if (!own && !unitLine) throw forbidden("只能对本人或本村的分配行提出异议");
    } else {
      const involved = s.lines.some((l) => l.userId === actor.id || (l.unitId && myUnits.includes(l.unitId)));
      if (!involved) throw forbidden("只有涉及本人或本村的结算单可以提出异议");
    }
    const o = await t.objection.create({ data: { settlementId, lineId: d.lineId ?? null, raisedById: actor.id, content: d.content || "（录音异议）", audioFileId: d.audioFileId ?? null } });
    if (d.audioFileId) await attachFiles(t, actor, [d.audioFileId], { ownerType: "objection", ownerId: o.id, purpose: "audio" });
    await audit(t, { actorId: actor.id, action: "objection.raise", entityType: "Objection", entityId: o.id, after: d, ip: actor.ip });
    const ops = await t.roleAssignment.findMany({ where: { role: "operator", OR: [{ clusterId: s.clusterId }, { clusterId: null }] } });
    await notify(t, ops.map((r) => r.userId), { type: "objection.raised", title: `${s.period} 结算单收到新异议`, body: (d.content || "（录音异议）").slice(0, 60), link: `/console/settlements/${s.id}` });
    return o;
  });
}

export async function resolveObjection(a: Actor | null, id: string, input: { response?: string }) {
  const actor = requireRole(a, "operator");
  const response = input?.response?.trim();
  if (!response) throw badRequest("REASON_REQUIRED", "请填写回复内容");
  if (response.length > 1000) throw badRequest("TOO_LONG", "回复不超过 1000 字");
  return tx(async (t) => {
    const o = await t.objection.findUnique({ where: { id }, include: { settlement: true } });
    if (!o) throw notFound("异议不存在");
    if (!inClusterScope(actor, "operator", o.settlement.clusterId)) throw forbidden();
    if (o.status !== "open") throw conflict("STATE_CONFLICT", "该异议已处理");
    const updated = await t.objection.update({ where: { id }, data: { status: "resolved", response, resolvedById: actor.id, resolvedAt: new Date() } });
    await audit(t, { actorId: actor.id, action: "objection.resolve", entityType: "Objection", entityId: id, after: { response }, ip: actor.ip });
    await notify(t, [o.raisedById], { type: "objection.resolved", title: "您的异议已回复", body: response.slice(0, 80), link: "/me/earnings" });
    return updated;
  });
}

export async function listObjections(a: Actor | null, f: { status?: string; settlementId?: string } = {}) {
  const actor = requireActor(a);
  const where: Prisma.ObjectionWhereInput = { status: f.status, settlementId: f.settlementId };
  if (!hasRole(actor, "operator", "town_reviewer", "admin")) where.raisedById = actor.id;
  else if (!hasRole(actor, "admin")) {
    const cf = clusterFilter(actor, hasRole(actor, "operator") ? "operator" : "town_reviewer");
    if (cf) where.settlement = { clusterId: cf };
  }
  const items = await prisma.objection.findMany({ where, include: { settlement: { include: { cluster: true } } }, orderBy: { createdAt: "desc" }, take: 200 });
  const users = await prisma.user.findMany({ where: { id: { in: items.map((o) => o.raisedById) } }, select: { id: true, realName: true } });
  return items.map((o) => ({ ...o, raiserName: users.find((u) => u.id === o.raisedById)?.realName ?? "" }));
}

// ───────── FR-607 付款登记 ─────────

export const paymentSchema = z.object({
  lineIds: z.array(z.string()).min(1, "请选择分配行"),
  paidAt: z.string().refine((s) => !!parseShanghaiDate(s), "日期格式应为 YYYY-MM-DD"),
  method: z.string().refine((m) => m in PAY_METHODS, "付款方式不合法"),
  evidenceFileId: z.string().nullable().optional(),
});

export async function registerPayments(a: Actor | null, input: z.input<typeof paymentSchema>) {
  const actor = requireRole(a, "operator");
  const d = paymentSchema.parse(input);
  return tx(async (t) => {
    const lines = await t.settlementLine.findMany({ where: { id: { in: d.lineIds } }, include: { settlement: true } });
    if (lines.length !== new Set(d.lineIds).size) throw badRequest("LINE_NOT_FOUND", "部分分配行不存在");
    const sids = [...new Set(lines.map((l) => l.settlementId))];
    for (const l of lines) {
      if (!inClusterScope(actor, "operator", l.settlement.clusterId)) throw forbidden();
      if (l.settlement.status !== "confirmed") throw conflict("STATE_CONFLICT", "只能对已确认的结算单登记付款");
      if (l.payeeType === "fund") throw badRequest("FUND_LINE", "基金行在确认时已自动划拨，无需登记付款");
      if (l.paidAt) throw conflict("ALREADY_PAID", "部分分配行已登记过付款");
    }
    if (d.evidenceFileId) await attachFiles(t, actor, [d.evidenceFileId], { ownerType: "payment", ownerId: sids[0], purpose: "evidence" });
    const paidAt = parseShanghaiDate(d.paidAt)!;
    await t.settlementLine.updateMany({
      where: { id: { in: d.lineIds } },
      data: { paidAt, payMethod: d.method, payEvidenceFileId: d.evidenceFileId ?? null, paidRecordedById: actor.id },
    });
    for (const sid of sids) {
      const unpaid = await t.settlementLine.count({ where: { settlementId: sid, paidAt: null } });
      if (unpaid === 0) {
        await t.settlement.update({ where: { id: sid }, data: { status: "paid", paidAt: new Date() } });
        await audit(t, { actorId: actor.id, action: "settlement.paid", entityType: "Settlement", entityId: sid, after: { status: "paid" }, ip: actor.ip });
      }
    }
    await audit(t, { actorId: actor.id, action: "payment.register", entityType: "SettlementLine", entityId: d.lineIds.join(","), after: d, ip: actor.ip });
    await notify(t, lines.map((l) => l.userId), { type: "payment.registered", title: "收益已登记付款", body: `付款日期 ${d.paidAt}`, link: "/me/earnings" });
    return { count: lines.length };
  });
}

// ───────── 查询（BR-901 个人行可见范围） ─────────

export function canSeeAllLines(actor: Actor, clusterId: string) {
  return hasRole(actor, "admin") || inClusterScope(actor, "operator", clusterId) || inClusterScope(actor, "town_reviewer", clusterId);
}

export async function listSettlements(a: Actor | null, f: { clusterId?: string; status?: string } = {}) {
  const actor = requireActor(a);
  const where: Prisma.SettlementWhereInput = { clusterId: f.clusterId, status: f.status as SettlementStatus | undefined };
  if (!hasRole(actor, "admin")) {
    if (hasRole(actor, "operator", "town_reviewer")) {
      const op = hasRole(actor, "operator") ? clusterScope(actor, "operator") : [];
      const rv = hasRole(actor, "town_reviewer") ? clusterScope(actor, "town_reviewer") : [];
      if (op !== "all" && rv !== "all") where.AND = [{ clusterId: { in: [...op, ...rv] } }];
      if (!hasRole(actor, "operator") && !f.status) where.status = { not: "draft" };
    } else {
      const myUnits = villageAdminUnits(actor);
      where.status = { in: [...PUBLIC_STATUSES, "void"] };
      where.lines = { some: { OR: [{ userId: actor.id }, ...(myUnits.length ? [{ unitId: { in: myUnits } }] : [])] } };
    }
  }
  return prisma.settlement.findMany({ where, include: { cluster: true, _count: { select: { objections: { where: { status: "open" } } } } }, orderBy: [{ period: "desc" }, { version: "desc" }] });
}

export async function getSettlement(a: Actor | null, id: string) {
  const actor = requireActor(a);
  const s = await prisma.settlement.findUnique({ where: { id }, include: { cluster: true, params: true } });
  if (!s) throw notFound("结算单不存在");
  const full = canSeeAllLines(actor, s.clusterId);
  if (s.status === "draft" && !(hasRole(actor, "admin") || inClusterScope(actor, "operator", s.clusterId) || inClusterScope(actor, "town_reviewer", s.clusterId))) throw notFound("结算单不存在");
  const myUnits = villageAdminUnits(actor);
  const lineWhere: Prisma.SettlementLineWhereInput = { settlementId: id };
  if (!full) {
    lineWhere.OR = [{ userId: actor.id }, ...(myUnits.length ? [{ unitId: { in: myUnits } }, { user: { unitId: { in: myUnits } } }] : [])];
  }
  const lines = await prisma.settlementLine.findMany({
    where: lineWhere,
    include: { unit: true, user: { select: { id: true, realName: true, alias: true, unitId: true } }, binding: { include: { element: true } } },
    orderBy: { sortOrder: "asc" },
  });
  if (!full && lines.length === 0) throw forbidden();
  const revenues = await prisma.revenue.findMany({ where: { id: { in: [...new Set(lines.map((l) => l.revenueId!).filter(Boolean))] } } });
  const objections = await prisma.objection.findMany({
    where: { settlementId: id, ...(full ? {} : { raisedById: actor.id }) },
    orderBy: { createdAt: "asc" },
  });
  const units = await prisma.unit.findMany({ where: { clusterId: s.clusterId } });
  const allUnits = await prisma.unit.findMany({ where: { id: { in: ((s.totalsJson as unknown as SettlementTotalsJson).totals?.perUnit ?? []).map((u) => u.unitId) } } });
  const unitNames = Object.fromEntries([...units, ...allUnits].map((u) => [u.id, u.name]));
  return { settlement: s, lines, revenues, objections, full, unitNames };
}

/** 我的收益（FR-702）：按季度显示应得、已付、未付 */
export async function myEarnings(a: Actor | null) {
  const actor = requireActor(a);
  const lines = await prisma.settlementLine.findMany({
    where: { userId: actor.id, payeeType: "contributor", settlement: { status: { in: PUBLIC_STATUSES } } },
    include: { settlement: true, binding: { include: { element: true } } },
    orderBy: [{ settlement: { period: "desc" } }, { sortOrder: "asc" }],
  });
  const revenues = await prisma.revenue.findMany({ where: { id: { in: [...new Set(lines.map((l) => l.revenueId!))] } } });
  const usageByBinding = await prisma.usageRecord.groupBy({ by: ["bindingId"], where: { bindingId: { in: [...new Set(lines.map((l) => l.bindingId!))] } }, _sum: { quantity: true } });
  const groups = new Map<string, { period: string; settlement: (typeof lines)[number]["settlement"]; dueCents: number; paidCents: number; lines: typeof lines }>();
  for (const l of lines) {
    const g = groups.get(l.settlementId) ?? { period: l.settlement.period, settlement: l.settlement, dueCents: 0, paidCents: 0, lines: [] as typeof lines };
    g.dueCents += l.amountCents;
    if (l.paidAt) g.paidCents += l.amountCents;
    g.lines.push(l);
    groups.set(l.settlementId, g);
  }
  const objections = await prisma.objection.findMany({ where: { raisedById: actor.id }, orderBy: { createdAt: "desc" } });
  return {
    groups: [...groups.values()],
    revenues: Object.fromEntries(revenues.map((r) => [r.id, r])),
    usage: Object.fromEntries(usageByBinding.map((u) => [u.bindingId, u._sum.quantity ?? 0])),
    objections,
  };
}

/** BR-601：每季度第一天提醒生成上季度结算单；超过 10 个工作日仍未出单显示逾期 */
export async function settlementReminders(a: Actor) {
  const { addWorkdays, periodOf, previousPeriod } = await import("@/lib/format");
  if (!hasRole(a, "operator")) return [];
  const cf = clusterFilter(a, "operator");
  const clusters = await prisma.cluster.findMany({ where: cf ? { id: cf } : {} });
  const now = new Date();
  const prev = previousPeriod(periodOf(now));
  const { start } = periodRange(periodOf(now));
  const due = addWorkdays(start, 10);
  const out: { clusterName: string; clusterId: string; period: string; overdue: boolean; dueAt: Date }[] = [];
  for (const c of clusters) {
    const hasRevenue = await prisma.revenue.count({ where: { clusterId: c.id, period: prev, deletedAt: null } });
    if (!hasRevenue) continue;
    const issued = await prisma.settlement.findFirst({ where: { clusterId: c.id, period: prev, status: { in: PUBLIC_STATUSES } } });
    if (issued) continue;
    out.push({ clusterName: c.name, clusterId: c.id, period: prev, overdue: now > due, dueAt: due });
  }
  return out;
}
