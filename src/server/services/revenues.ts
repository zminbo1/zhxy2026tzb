import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma, tx, type Db } from "../db";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { clusterFilter, inClusterScope, requireClusterRole, requireRole, type Actor } from "../auth/actor";
import { audit } from "../audit";
import { nextRevenueCode } from "../codes";
import { attachFiles } from "./files";
import { COST_CATEGORIES, REVENUE_CATEGORIES, USAGE_PURPOSES } from "@/lib/labels";
import { parseShanghaiDate, parseYuanToCents, periodOf } from "@/lib/format";

const MAX_CENTS = 2_000_000_000; // 单笔不超过 2,000 万元

const dateField = z.string().refine((s) => !!parseShanghaiDate(s), "日期格式应为 YYYY-MM-DD");
const amountField = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const c = parseYuanToCents(v);
  if (c === null || c <= 0 || c > MAX_CENTS) {
    ctx.addIssue({ code: "custom", message: "金额须为大于 0 的数字，最多两位小数" });
    return z.NEVER;
  }
  return c;
});

/** 某片区某季度是否已出单（issued / confirmed / paid）—— 出单后该期收益与成本锁定（AC-19） */
export async function lockedSettlement(db: Db, clusterId: string, period: string) {
  return db.settlement.findFirst({ where: { clusterId, period, status: { in: ["issued", "confirmed", "paid"] } } });
}

async function assertPeriodOpen(db: Db, clusterId: string, period: string) {
  const s = await lockedSettlement(db, clusterId, period);
  if (s) throw conflict("PERIOD_LOCKED", `${period} 结算单已出单（v${s.version}），金额已锁定；如需修改请先作废该版本`);
}

const endOfDay = (d: Date) => new Date(d.getTime() + 24 * 3600 * 1000);

// ───────── FR-501 使用登记 ─────────

export const usageSchema = z.object({
  bindingId: z.string().min(1),
  purpose: z.string().refine((p) => p in USAGE_PURPOSES, "用途不合法"),
  description: z.string().max(500).default(""),
  quantity: z.number().int("数量须为正整数").positive("数量须为正整数").max(1_000_000).default(1),
  occurredAt: dateField,
  revenueId: z.string().nullable().optional(),
});

async function bindingClusters(db: Db, bindingId: string) {
  const shares = await db.bindingUnitShare.findMany({ where: { bindingId }, include: { unit: true } });
  return [...new Set(shares.map((s) => s.unit.clusterId))];
}

export async function createUsage(a: Actor | null, input: z.input<typeof usageSchema>) {
  const actor = requireRole(a, "operator");
  const d = usageSchema.parse(input);
  return tx(async (t) => {
    const b = await t.binding.findUnique({ where: { id: d.bindingId } });
    if (!b) throw notFound("确权记录不存在");
    if (b.status !== "active") throw conflict("BINDING_NOT_ACTIVE", "该确权记录不是生效状态（已停用或未确认），不能登记使用");
    const cs = await bindingClusters(t, b.id);
    if (!cs.some((c) => inClusterScope(actor, "operator", c))) throw forbidden("该确权记录不在您负责的片区范围内");
    if (d.revenueId) {
      const r = await t.revenue.findUnique({ where: { id: d.revenueId }, include: { bindings: true } });
      if (!r || r.deletedAt) throw badRequest("REVENUE_NOT_FOUND", "关联的收益不存在");
      if (!r.bindings.some((x) => x.bindingId === b.id)) throw badRequest("REVENUE_BINDING_MISMATCH", "该收益未关联此确权记录");
      await assertPeriodOpen(t, r.clusterId, r.period);
    }
    const u = await t.usageRecord.create({
      data: {
        bindingId: b.id,
        purpose: d.purpose,
        description: d.description,
        quantity: d.quantity,
        occurredAt: parseShanghaiDate(d.occurredAt)!,
        revenueId: d.revenueId ?? null,
        recordedById: actor.id,
      },
    });
    await audit(t, { actorId: actor.id, action: "usage.create", entityType: "UsageRecord", entityId: u.id, after: d, ip: actor.ip });
    return u;
  });
}

export async function listUsages(a: Actor | null, f: { bindingId?: string; revenueId?: string } = {}, page = 1, pageSize = 20) {
  requireRole(a, "operator", "town_reviewer", "admin");
  const where: Prisma.UsageRecordWhereInput = { bindingId: f.bindingId, revenueId: f.revenueId };
  const [items, total] = await Promise.all([
    prisma.usageRecord.findMany({ where, include: { binding: { include: { element: true } }, revenue: true }, orderBy: { occurredAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.usageRecord.count({ where }),
  ]);
  return { items, total, page, pageSize };
}

// ───────── FR-601 收益 ─────────

export const revenueSchema = z.object({
  clusterId: z.string().min(1),
  category: z.string().refine((c) => c in REVENUE_CATEGORIES, "收益类别不合法"),
  amount: amountField,
  occurredAt: dateField,
  description: z.string().max(1000).default(""),
  evidenceFileIds: z.array(z.string()).min(1, "每笔收益至少附一个凭证文件").max(20),
  bindings: z
    .array(
      z.object({
        bindingId: z.string(),
        weight: z.number().int().positive("权重须为正整数").nullable().optional(),
        weightReason: z.string().max(200).nullable().optional(),
      }),
    )
    .min(1, "至少关联一条确权记录"),
});

async function validateRevenueBindings(db: Db, bindings: z.infer<typeof revenueSchema>["bindings"], occurredAt: Date) {
  const ids = bindings.map((b) => b.bindingId);
  if (new Set(ids).size !== ids.length) throw badRequest("DUPLICATE_BINDING", "同一确权记录不能重复关联");
  const filled = bindings.filter((b) => b.weight);
  if (filled.length && filled.length !== bindings.length) throw badRequest("WEIGHT_PARTIAL", "手填权重须对所有关联记录都填写，或全部留空");
  if (filled.length && filled.some((b) => !b.weightReason?.trim())) throw badRequest("REASON_REQUIRED", "手填权重须填写理由");
  const rows = await db.binding.findMany({ where: { id: { in: ids } } });
  if (rows.length !== ids.length) throw badRequest("BINDING_NOT_FOUND", "部分确权记录不存在");
  for (const b of rows) {
    // FR-601：关联的绑定在收益发生日必须是 active
    const activeOnDate =
      b.confirmedAt && b.confirmedAt < endOfDay(occurredAt) && (b.status === "active" || (b.status === "disabled" && b.disabledAt && b.disabledAt >= occurredAt));
    if (!activeOnDate) throw badRequest("BINDING_NOT_ACTIVE", `确权记录 ${b.code ?? b.id} 在收益发生日不是生效状态`);
  }
}

export async function createRevenue(a: Actor | null, input: z.input<typeof revenueSchema>) {
  const d = revenueSchema.parse(input);
  const actor = requireClusterRole(a, "operator", d.clusterId);
  const occurredAt = parseShanghaiDate(d.occurredAt)!;
  const period = periodOf(occurredAt);
  return tx(async (t) => {
    await assertPeriodOpen(t, d.clusterId, period);
    await validateRevenueBindings(t, d.bindings, occurredAt);
    const code = await nextRevenueCode(t);
    const r = await t.revenue.create({
      data: {
        code,
        clusterId: d.clusterId,
        period,
        category: d.category,
        amountCents: d.amount,
        occurredAt,
        description: d.description,
        evidenceFileIds: d.evidenceFileIds,
        recordedById: actor.id,
        bindings: { create: d.bindings.map((b) => ({ bindingId: b.bindingId, weight: b.weight ?? null, weightReason: b.weightReason ?? null })) },
      },
    });
    await attachFiles(t, actor, d.evidenceFileIds, { ownerType: "revenue", ownerId: r.id, purpose: "evidence" });
    await audit(t, { actorId: actor.id, action: "revenue.create", entityType: "Revenue", entityId: r.id, after: { ...d, period, code }, ip: actor.ip });
    return r;
  });
}

export async function updateRevenue(a: Actor | null, id: string, input: z.input<typeof revenueSchema>) {
  const d = revenueSchema.parse(input);
  const actor = requireClusterRole(a, "operator", d.clusterId);
  const occurredAt = parseShanghaiDate(d.occurredAt)!;
  const period = periodOf(occurredAt);
  return tx(async (t) => {
    const old = await t.revenue.findUnique({ where: { id }, include: { bindings: true } });
    if (!old || old.deletedAt) throw notFound("收益不存在");
    if (!inClusterScope(actor, "operator", old.clusterId)) throw forbidden();
    await assertPeriodOpen(t, old.clusterId, old.period);
    await assertPeriodOpen(t, d.clusterId, period);
    await validateRevenueBindings(t, d.bindings, occurredAt);
    await t.revenueBinding.deleteMany({ where: { revenueId: id } });
    const r = await t.revenue.update({
      where: { id },
      data: {
        clusterId: d.clusterId,
        period,
        category: d.category,
        amountCents: d.amount,
        occurredAt,
        description: d.description,
        evidenceFileIds: d.evidenceFileIds,
        bindings: { create: d.bindings.map((b) => ({ bindingId: b.bindingId, weight: b.weight ?? null, weightReason: b.weightReason ?? null })) },
      },
    });
    await attachFiles(t, actor, d.evidenceFileIds, { ownerType: "revenue", ownerId: r.id, purpose: "evidence" });
    await audit(t, { actorId: actor.id, action: "revenue.update", entityType: "Revenue", entityId: id, before: old, after: { ...d, period }, ip: actor.ip });
    return r;
  });
}

export async function deleteRevenue(a: Actor | null, id: string) {
  const actor = requireRole(a, "operator");
  return tx(async (t) => {
    const old = await t.revenue.findUnique({ where: { id } });
    if (!old || old.deletedAt) throw notFound("收益不存在");
    if (!inClusterScope(actor, "operator", old.clusterId)) throw forbidden();
    await assertPeriodOpen(t, old.clusterId, old.period);
    await t.revenue.update({ where: { id }, data: { deletedAt: new Date() } });
    await t.usageRecord.updateMany({ where: { revenueId: id }, data: { revenueId: null } });
    await t.cost.updateMany({ where: { revenueId: id, deletedAt: null }, data: { revenueId: null } });
    await audit(t, { actorId: actor.id, action: "revenue.delete", entityType: "Revenue", entityId: id, before: old, ip: actor.ip });
  });
}

export async function listRevenues(a: Actor | null, f: { clusterId?: string; period?: string } = {}, page = 1, pageSize = 20) {
  const actor = requireRole(a, "operator", "town_reviewer", "admin");
  const where: Prisma.RevenueWhereInput = {
    deletedAt: null,
    clusterId: f.clusterId ?? clusterFilter(actor, "operator"),
    period: f.period,
  };
  const [items, total] = await Promise.all([
    prisma.revenue.findMany({
      where,
      include: { bindings: { include: { binding: { include: { element: true } } } }, costs: { where: { deletedAt: null } }, cluster: true, _count: { select: { usages: true } } },
      orderBy: { occurredAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.revenue.count({ where }),
  ]);
  return { items, total, page, pageSize };
}

export async function getRevenue(a: Actor | null, id: string) {
  const actor = requireRole(a, "operator", "town_reviewer", "admin");
  const r = await prisma.revenue.findUnique({ where: { id }, include: { bindings: { include: { binding: { include: { element: true } } } }, cluster: true } });
  if (!r || r.deletedAt) throw notFound("收益不存在");
  if (!inClusterScope(actor, "operator", r.clusterId) && !inClusterScope(actor, "town_reviewer", r.clusterId) && !actor.roles.some((x) => x.role === "admin")) throw forbidden();
  const evidence = await prisma.file.findMany({ where: { id: { in: r.evidenceFileIds } } });
  return { revenue: r, evidence };
}

// ───────── FR-602 成本 ─────────

export const costSchema = z.object({
  clusterId: z.string().min(1),
  category: z.string().refine((c) => c in COST_CATEGORIES, "成本类别不合法"),
  amount: amountField,
  occurredAt: dateField,
  description: z.string().max(1000).default(""),
  revenueId: z.string().nullable().optional(),
  evidenceFileIds: z.array(z.string()).max(20).default([]),
});

async function validateCost(db: Db, d: z.infer<typeof costSchema>, period: string) {
  if (d.revenueId) {
    const r = await db.revenue.findUnique({ where: { id: d.revenueId } });
    if (!r || r.deletedAt) throw badRequest("REVENUE_NOT_FOUND", "关联的收益不存在");
    if (r.clusterId !== d.clusterId) throw badRequest("CLUSTER_MISMATCH", "成本与关联收益不属于同一片区");
    if (r.period !== period) throw badRequest("PERIOD_MISMATCH", "直接成本须与关联收益处于同一季度");
  }
}

export async function createCost(a: Actor | null, input: z.input<typeof costSchema>) {
  const d = costSchema.parse(input);
  const actor = requireClusterRole(a, "operator", d.clusterId);
  const occurredAt = parseShanghaiDate(d.occurredAt)!;
  const period = periodOf(occurredAt);
  return tx(async (t) => {
    await assertPeriodOpen(t, d.clusterId, period);
    await validateCost(t, d, period);
    const c = await t.cost.create({
      data: {
        clusterId: d.clusterId,
        period,
        category: d.category,
        amountCents: d.amount,
        occurredAt,
        description: d.description,
        revenueId: d.revenueId ?? null,
        evidenceFileIds: d.evidenceFileIds,
        recordedById: actor.id,
      },
    });
    await attachFiles(t, actor, d.evidenceFileIds, { ownerType: "cost", ownerId: c.id, purpose: "evidence" });
    await audit(t, { actorId: actor.id, action: "cost.create", entityType: "Cost", entityId: c.id, after: { ...d, period }, ip: actor.ip });
    return c;
  });
}

export async function updateCost(a: Actor | null, id: string, input: z.input<typeof costSchema>) {
  const d = costSchema.parse(input);
  const actor = requireClusterRole(a, "operator", d.clusterId);
  const occurredAt = parseShanghaiDate(d.occurredAt)!;
  const period = periodOf(occurredAt);
  return tx(async (t) => {
    const old = await t.cost.findUnique({ where: { id } });
    if (!old || old.deletedAt) throw notFound("成本不存在");
    if (!inClusterScope(actor, "operator", old.clusterId)) throw forbidden();
    await assertPeriodOpen(t, old.clusterId, old.period);
    await assertPeriodOpen(t, d.clusterId, period);
    await validateCost(t, d, period);
    const c = await t.cost.update({
      where: { id },
      data: { clusterId: d.clusterId, period, category: d.category, amountCents: d.amount, occurredAt, description: d.description, revenueId: d.revenueId ?? null, evidenceFileIds: d.evidenceFileIds },
    });
    await attachFiles(t, actor, d.evidenceFileIds, { ownerType: "cost", ownerId: c.id, purpose: "evidence" });
    await audit(t, { actorId: actor.id, action: "cost.update", entityType: "Cost", entityId: id, before: old, after: { ...d, period }, ip: actor.ip });
    return c;
  });
}

export async function deleteCost(a: Actor | null, id: string) {
  const actor = requireRole(a, "operator");
  return tx(async (t) => {
    const old = await t.cost.findUnique({ where: { id } });
    if (!old || old.deletedAt) throw notFound("成本不存在");
    if (!inClusterScope(actor, "operator", old.clusterId)) throw forbidden();
    await assertPeriodOpen(t, old.clusterId, old.period);
    await t.cost.update({ where: { id }, data: { deletedAt: new Date() } });
    await audit(t, { actorId: actor.id, action: "cost.delete", entityType: "Cost", entityId: id, before: old, ip: actor.ip });
  });
}

export async function listCosts(a: Actor | null, f: { clusterId?: string; period?: string } = {}, page = 1, pageSize = 20) {
  const actor = requireRole(a, "operator", "town_reviewer", "admin");
  const where: Prisma.CostWhereInput = { deletedAt: null, clusterId: f.clusterId ?? clusterFilter(actor, "operator"), period: f.period };
  const [items, total] = await Promise.all([
    prisma.cost.findMany({ where, include: { revenue: true, cluster: true }, orderBy: { occurredAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.cost.count({ where }),
  ]);
  return { items, total, page, pageSize };
}
