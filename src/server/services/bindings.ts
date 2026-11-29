import { createHash } from "node:crypto";
import type { LicenseLevel, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma, tx, type Db } from "../db";
import { AppError, badRequest, conflict, forbidden, notFound } from "../errors";
import { hasRole, inClusterScope, requireActor, requireRole, villageAdminUnits, clusterScope, type Actor } from "../auth/actor";
import { audit } from "../audit";
import { notify } from "../notify";
import { nextBindingCode } from "../codes";
import { attachFiles } from "./files";
import { allocateEqually } from "../settlement/allocate";
import { AUTH_METHODS, ELEMENT_KINDS } from "@/lib/labels";
import { reviewersOfCluster, safeUserSelect } from "./materials";

const LEVEL_RANK: Record<LicenseLevel, number> = { L1: 1, L2: 2, L3: 3 };

export const elementInclude = {
  sources: { include: { material: { include: { unit: true, contributors: { include: { user: { select: safeUserSelect }, communityUnit: true } } } } } },
  bindings: { include: { shares: { include: { unit: true } } }, orderBy: { createdAt: "desc" } },
} satisfies Prisma.ElementInclude;

// ───────── 设计元素 ─────────

export const elementSchema = z.object({
  title: z.string().trim().min(1, "元素名称必填").max(60),
  kind: z.string().refine((k) => k in ELEMENT_KINDS, "元素类型不合法"),
  description: z.string().max(2000).default(""),
  intendedLevel: z.enum(["L1", "L2", "L3"]),
  externalUrl: z
    .string()
    .trim()
    .url("外链格式不正确")
    .refine((u) => /^https?:\/\//.test(u), "外链必须是 http(s) 地址")
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  sourceMaterialIds: z.array(z.string()).min(1, "至少选择一份来源素材").max(50),
  previewFileIds: z.array(z.string()).max(20).default([]),
  sourceFileIds: z.array(z.string()).max(20).default([]),
});

export async function listElements(a: Actor | null, f: { mine?: boolean; status?: string } = {}) {
  const actor = requireActor(a);
  const where: Prisma.ElementWhereInput = {};
  if (f.mine || !hasRole(actor, "town_reviewer", "admin", "operator")) {
    requireRole(actor, "designer", "town_reviewer", "admin", "operator");
    where.designerId = actor.id;
  }
  if (f.status) where.status = f.status;
  return prisma.element.findMany({ where, include: elementInclude, orderBy: { updatedAt: "desc" }, take: 200 });
}

export async function getElement(a: Actor | null, id: string) {
  const actor = requireActor(a);
  const e = await prisma.element.findUnique({ where: { id }, include: elementInclude });
  if (!e) throw notFound("元素不存在");
  if (e.designerId !== actor.id && !hasRole(actor, "town_reviewer", "admin", "operator")) throw forbidden();
  const files = await prisma.file.findMany({ where: { ownerType: "element", ownerId: id }, orderBy: [{ purpose: "asc" }, { sortOrder: "asc" }] });
  return { element: e, files };
}

async function writeElementFiles(t: Db, actor: Actor, elementId: string, preview: string[], source: string[]) {
  const all = [...preview, ...source];
  await t.file.updateMany({ where: { ownerType: "element", ownerId: elementId, id: { notIn: all } }, data: { ownerType: null, ownerId: null } });
  await attachFiles(t, actor, preview, { ownerType: "element", ownerId: elementId, purpose: "preview" });
  await attachFiles(t, actor, source, { ownerType: "element", ownerId: elementId, purpose: "source" });
}

async function assertSourcesVisible(t: Db, ids: string[]) {
  const mats = await t.material.findMany({ where: { id: { in: ids } } });
  if (mats.length !== new Set(ids).size) throw badRequest("MATERIAL_NOT_FOUND", "部分来源素材不存在");
  const bad = mats.filter((m) => m.status !== "in_library");
  if (bad.length) throw badRequest("MATERIAL_NOT_IN_LIBRARY", "来源素材必须是已入库素材", bad.map((m) => m.code ?? m.title));
}

export async function createElement(a: Actor | null, input: z.input<typeof elementSchema>) {
  const actor = requireRole(a, "designer");
  const d = elementSchema.parse(input);
  return tx(async (t) => {
    await assertSourcesVisible(t, d.sourceMaterialIds);
    const e = await t.element.create({
      data: {
        title: d.title,
        kind: d.kind,
        description: d.description,
        intendedLevel: d.intendedLevel,
        externalUrl: d.externalUrl ?? null,
        designerId: actor.id,
        sources: { create: [...new Set(d.sourceMaterialIds)].map((materialId) => ({ materialId })) },
      },
    });
    await writeElementFiles(t, actor, e.id, d.previewFileIds, d.sourceFileIds);
    await audit(t, { actorId: actor.id, action: "element.create", entityType: "Element", entityId: e.id, after: d, ip: actor.ip });
    return e;
  });
}

export async function updateElement(a: Actor | null, id: string, input: z.input<typeof elementSchema>) {
  const actor = requireRole(a, "designer");
  const d = elementSchema.parse(input);
  return tx(async (t) => {
    const e = await t.element.findUnique({ where: { id } });
    if (!e) throw notFound("元素不存在");
    if (e.designerId !== actor.id) throw forbidden("只能编辑自己的元素");
    if (e.status !== "draft") throw conflict("STATE_CONFLICT", "元素已发起绑定或已确权，不能再编辑；如需变更请停用后新建");
    await assertSourcesVisible(t, d.sourceMaterialIds);
    await t.elementSource.deleteMany({ where: { elementId: id } });
    await t.elementSource.createMany({ data: [...new Set(d.sourceMaterialIds)].map((materialId) => ({ elementId: id, materialId })) });
    await writeElementFiles(t, actor, id, d.previewFileIds, d.sourceFileIds);
    const updated = await t.element.update({
      where: { id },
      data: { title: d.title, kind: d.kind, description: d.description, intendedLevel: d.intendedLevel, externalUrl: d.externalUrl ?? null },
    });
    await audit(t, { actorId: actor.id, action: "element.update", entityType: "Element", entityId: id, before: e, after: d, ip: actor.ip });
    return updated;
  });
}

// ───────── BR-301 校验 / BR-302 单元归属 / BR-304 内容摘要 ─────────

export interface ValidationIssue {
  code: string;
  message: string;
  materialCode?: string | null;
}

type ElementForCheck = Prisma.ElementGetPayload<{ include: typeof elementInclude }>;

export async function validateBinding(db: Db, e: ElementForCheck, excludeBindingId?: string) {
  const issues: ValidationIssue[] = [];
  if (e.sources.length === 0) issues.push({ code: "NO_SOURCE_MATERIAL", message: "至少需要一份来源素材" });
  for (const s of e.sources) {
    if (s.material.status !== "in_library") {
      issues.push({ code: "MATERIAL_NOT_IN_LIBRARY", message: `来源素材「${s.material.title}」尚未入库`, materialCode: s.material.code });
    }
    if (LEVEL_RANK[s.material.licenseLevel] < LEVEL_RANK[e.intendedLevel]) {
      issues.push({
        code: "LICENSE_LEVEL_INSUFFICIENT",
        message: `来源素材授权级别不足：「${s.material.title}」为 ${s.material.licenseLevel}，元素预期用途为 ${e.intendedLevel}`,
        materialCode: s.material.code,
      });
    }
  }
  const open = await db.binding.findFirst({
    where: { elementId: e.id, status: { in: ["pending", "active"] }, ...(excludeBindingId ? { id: { not: excludeBindingId } } : {}) },
  });
  if (open) issues.push({ code: "BINDING_EXISTS", message: "该元素已有待确认或生效的确权记录" });
  const previews = await db.file.count({ where: { ownerType: "element", ownerId: e.id, purpose: "preview" } });
  if (previews === 0 && !e.isLegacy) issues.push({ code: "PREVIEW_REQUIRED", message: "至少上传一张设计图用于预览" });

  // 疑似重复：任一文件摘要与另一个 active 元素的文件相同
  const myFiles = await db.file.findMany({ where: { ownerType: "element", ownerId: e.id } });
  const duplicates: { code: string | null; title: string; fileName: string }[] = [];
  if (myFiles.length) {
    const same = await db.file.findMany({
      where: { sha256: { in: myFiles.map((f) => f.sha256) }, ownerType: "element", ownerId: { not: e.id } },
    });
    if (same.length) {
      const activeBindings = await db.binding.findMany({
        where: { elementId: { in: same.map((f) => f.ownerId!) }, status: "active" },
        include: { element: true },
      });
      for (const b of activeBindings) {
        const f = same.find((x) => x.ownerId === b.elementId)!;
        duplicates.push({ code: b.code, title: b.element.title, fileName: f.originalName });
      }
    }
  }
  return { issues, duplicates };
}

export function throwIssues(issues: ValidationIssue[]): never {
  const primary = issues.find((i) => i.code === "LICENSE_LEVEL_INSUFFICIENT") ?? issues[0];
  const message = primary.code === "LICENSE_LEVEL_INSUFFICIENT" ? "来源素材授权级别不足" : primary.message;
  throw new AppError(400, primary.code, issues.length > 1 ? `${message}（共 ${issues.length} 项问题）` : message, issues);
}

/** BR-302：单元集合 = 所有来源素材的 unitId（公共符号取来源社区）去重；默认均分 */
export function computeUnitShares(e: ElementForCheck): { unitId: string; sharePercent: number }[] {
  const ids = new Set<string>();
  for (const s of e.sources) {
    if (s.material.isPublicSymbol) {
      const comm = s.material.contributors.map((c) => c.communityUnitId).filter(Boolean) as string[];
      (comm.length ? comm : [s.material.unitId]).forEach((u) => ids.add(u));
    } else {
      ids.add(s.material.unitId);
    }
  }
  const sorted = [...ids].sort();
  const parts = allocateEqually(10000, sorted.length);
  return sorted.map((unitId, i) => ({ unitId, sharePercent: parts[i] }));
}

/** BR-304：SHA-256（元素全部文件的 sha256 按字典序排列后用换行连接）；无文件的历史条目对“编号 + 名称 + 外链”取摘要 */
export function computeContentHash(fileHashes: string[], fallback: { code: string; title: string; externalUrl: string | null }) {
  if (fileHashes.length) {
    return createHash("sha256").update([...fileHashes].sort().join("\n")).digest("hex");
  }
  return createHash("sha256").update(`${fallback.code}${fallback.title}${fallback.externalUrl ?? ""}`).digest("hex");
}

// ───────── 发起 / 确认 / 驳回 / 停用 ─────────

export async function requestBinding(a: Actor | null, elementId: string) {
  const actor = requireRole(a, "designer");
  const result = await tx(async (t) => {
    await t.$executeRaw`SELECT 1 FROM "Element" WHERE id = ${elementId} FOR UPDATE`;
    const e = await t.element.findUnique({ where: { id: elementId }, include: elementInclude });
    if (!e) throw notFound("元素不存在");
    if (e.designerId !== actor.id) throw forbidden("只能为自己的元素发起绑定");
    if (e.status !== "draft") throw conflict("STATE_CONFLICT", "该元素当前不能发起绑定");
    const { issues, duplicates } = await validateBinding(t, e);
    if (issues.length) throwIssues(issues);
    const shares = computeUnitShares(e);
    const b = await t.binding.create({
      data: {
        elementId,
        isCrossUnit: shares.length > 1,
        status: "pending",
        requestedById: actor.id,
        duplicateWarning: duplicates.length > 0,
        duplicateInfoJson: duplicates.length ? duplicates : undefined,
        shares: { create: shares },
      },
      include: { shares: { include: { unit: true } } },
    });
    await t.element.update({ where: { id: elementId }, data: { status: "pending" } });
    await audit(t, { actorId: actor.id, action: "binding.request", entityType: "Binding", entityId: b.id, after: { elementId, shares, duplicates }, ip: actor.ip });
    const clusterIds = [...new Set(b.shares.map((s) => s.unit.clusterId))];
    for (const c of clusterIds) {
      const rs = await reviewersOfCluster(t, c);
      await notify(t, rs, { type: "binding.requested", title: `新的绑定申请：${e.title}`, link: `/console/bindings/${b.id}` });
    }
    return { binding: b, duplicates };
  });
  return result;
}

export const confirmSchema = z.object({
  shares: z.array(z.object({ unitId: z.string(), sharePercent: z.number().int().positive("份额必须为正数") })).optional(),
  shareAdjustReason: z.string().max(500).optional().nullable(),
  authMethod: z.string().refine((m) => m in AUTH_METHODS, "授权方式不合法"),
  evidenceNote: z.string().max(1000).optional().nullable(),
  evidenceFileIds: z.array(z.string()).max(20).optional().default([]),
  duplicateChecked: z.boolean().optional().default(false),
});

async function bindingClusterIds(db: Db, bindingId: string) {
  const shares = await db.bindingUnitShare.findMany({ where: { bindingId }, include: { unit: true } });
  return [...new Set(shares.map((s) => s.unit.clusterId))];
}

async function assertReviewerForBinding(db: Db, actor: Actor, bindingId: string) {
  requireRole(actor, "town_reviewer");
  const cs = await bindingClusterIds(db, bindingId);
  if (!cs.every((c) => inClusterScope(actor, "town_reviewer", c))) throw forbidden("该确权记录不在您负责的片区范围内");
}

export async function confirmBinding(a: Actor | null, id: string, input: z.input<typeof confirmSchema>) {
  const actor = requireActor(a);
  const d = confirmSchema.parse(input);
  const res = await tx(async (t) => {
    await t.$executeRaw`SELECT 1 FROM "Binding" WHERE id = ${id} FOR UPDATE`;
    const b = await t.binding.findUnique({ where: { id }, include: { shares: true } });
    if (!b) throw notFound("确权记录不存在");
    await assertReviewerForBinding(t, actor, id);
    if (b.status !== "pending") throw conflict("STATE_CONFLICT", "该确权记录不在待确认状态");
    const e = await t.element.findUniqueOrThrow({ where: { id: b.elementId }, include: elementInclude });
    if (e.designerId === actor.id) throw forbidden("不能确认自己发起的绑定");
    const { issues, duplicates } = await validateBinding(t, e, id);
    if (issues.length) throwIssues(issues);
    if ((b.duplicateWarning || duplicates.length) && !d.duplicateChecked) {
      throw badRequest("DUPLICATE_NOT_CHECKED", "存在疑似重复文件，请核对后勾选“已核对”再确认", duplicates);
    }
    // 份额：单元集合由系统决定，审核员只能调整比例（合计 100%，调整须填理由）
    const suggested = computeUnitShares(e);
    let shares = suggested;
    let adjusted = false;
    if (d.shares) {
      const want = new Set(suggested.map((s) => s.unitId));
      const got = new Set(d.shares.map((s) => s.unitId));
      if (want.size !== got.size || [...want].some((u) => !got.has(u))) {
        throw badRequest("SHARE_UNITS_INVALID", "单元集合由来源素材决定，不能增删单元");
      }
      const sum = d.shares.reduce((s, x) => s + x.sharePercent, 0);
      if (sum !== 10000) throw badRequest("SHARE_SUM_INVALID", "单元份额合计必须等于 100%");
      adjusted = d.shares.some((s) => suggested.find((x) => x.unitId === s.unitId)!.sharePercent !== s.sharePercent);
      if (adjusted && !d.shareAdjustReason?.trim()) throw badRequest("REASON_REQUIRED", "调整份额须填写理由");
      shares = d.shares.map((s) => ({ unitId: s.unitId, sharePercent: s.sharePercent }));
    }
    if (d.evidenceFileIds.length) await attachFiles(t, actor, d.evidenceFileIds, { ownerType: "binding_evidence", ownerId: id, purpose: "evidence" });

    const code = await nextBindingCode(t);
    const files = await t.file.findMany({ where: { ownerType: "element", ownerId: e.id } });
    const contentHash = computeContentHash(files.map((f) => f.sha256), { code, title: e.title, externalUrl: e.externalUrl });
    await t.bindingUnitShare.deleteMany({ where: { bindingId: id } });
    await t.bindingUnitShare.createMany({ data: shares.map((s) => ({ bindingId: id, ...s })) });
    const now = new Date();
    const updated = await t.binding.update({
      where: { id },
      data: {
        code,
        contentHash,
        status: "active",
        confirmedById: actor.id,
        confirmedAt: now,
        authMethod: d.authMethod,
        evidenceNote: d.evidenceNote ?? null,
        evidenceFileIds: d.evidenceFileIds,
        isCrossUnit: shares.length > 1,
        shareAdjustReason: adjusted ? d.shareAdjustReason : null,
      },
    });
    await t.element.update({ where: { id: e.id }, data: { status: "bound" } });
    await t.file.updateMany({ where: { ownerType: "element", ownerId: e.id, purpose: "preview" }, data: { isPublicPreview: true } });
    await t.reviewRecord.create({ data: { targetType: "binding", targetId: id, stage: "binding", decision: "approve", reviewerId: actor.id } });
    await audit(t, { actorId: actor.id, action: "binding.confirm", entityType: "Binding", entityId: id, before: { status: "pending", shares: b.shares }, after: { status: "active", code, contentHash, shares, authMethod: d.authMethod }, ip: actor.ip });
    if (adjusted) {
      await audit(t, { actorId: actor.id, action: "binding.adjust_shares", entityType: "Binding", entityId: id, before: suggested, after: { shares, reason: d.shareAdjustReason }, ip: actor.ip });
    }
    const contributorIds = e.sources.flatMap((s) => s.material.contributors.map((c) => c.userId));
    await notify(t, [e.designerId, ...contributorIds], {
      type: "binding.confirmed",
      title: `设计确权完成：${code}「${e.title}」`,
      body: "已生成确权编号与溯源二维码",
      link: `/trace/${code}`,
    });
    return updated;
  });
  await revalidateTrace(res.code);
  return res;
}

export const reasonSchema = z.object({ reason: z.string().trim().min(1, "原因必填").max(500) });

export async function rejectBinding(a: Actor | null, id: string, input: z.input<typeof reasonSchema>) {
  const actor = requireActor(a);
  const reasonParsed = reasonSchema.safeParse(input);
  if (!reasonParsed.success) throw badRequest("REASON_REQUIRED", "驳回原因必填");
  const { reason } = reasonParsed.data;
  return tx(async (t) => {
    await t.$executeRaw`SELECT 1 FROM "Binding" WHERE id = ${id} FOR UPDATE`;
    const b = await t.binding.findUnique({ where: { id }, include: { element: true } });
    if (!b) throw notFound("确权记录不存在");
    await assertReviewerForBinding(t, actor, id);
    if (b.status !== "pending") throw conflict("STATE_CONFLICT", "该确权记录不在待确认状态");
    const updated = await t.binding.update({ where: { id }, data: { status: "rejected", rejectReason: reason } });
    await t.element.update({ where: { id: b.elementId }, data: { status: "draft" } });
    await t.reviewRecord.create({ data: { targetType: "binding", targetId: id, stage: "binding", decision: "reject", reason, reviewerId: actor.id } });
    await audit(t, { actorId: actor.id, action: "binding.reject", entityType: "Binding", entityId: id, before: { status: "pending" }, after: { status: "rejected", reason }, ip: actor.ip });
    await notify(t, [b.element.designerId], { type: "binding.rejected", title: `绑定申请被驳回：${b.element.title}`, body: `原因：${reason}`, link: `/console/elements/${b.elementId}` });
    return updated;
  });
}

/** FR-405 / F4.7：确认后不能直接修改，只能停用；编号与溯源页保留 */
export async function disableBinding(a: Actor | null, id: string, input: z.input<typeof reasonSchema>) {
  const actor = requireActor(a);
  const parsed = reasonSchema.safeParse(input);
  if (!parsed.success) throw badRequest("REASON_REQUIRED", "停用原因必填");
  const { reason } = parsed.data;
  const res = await tx(async (t) => {
    await t.$executeRaw`SELECT 1 FROM "Binding" WHERE id = ${id} FOR UPDATE`;
    const b = await t.binding.findUnique({ where: { id }, include: { element: true } });
    if (!b) throw notFound("确权记录不存在");
    await assertReviewerForBinding(t, actor, id);
    if (b.status !== "active") throw conflict("STATE_CONFLICT", "只有生效中的确权记录可以停用");
    const updated = await t.binding.update({
      where: { id },
      data: { status: "disabled", disabledReason: reason, disabledAt: new Date(), disabledById: actor.id },
    });
    await t.element.update({ where: { id: b.elementId }, data: { status: "disabled" } });
    await t.reviewRecord.create({ data: { targetType: "binding", targetId: id, stage: "binding", decision: "disable", reason, reviewerId: actor.id } });
    await audit(t, { actorId: actor.id, action: "binding.disable", entityType: "Binding", entityId: id, before: { status: "active" }, after: { status: "disabled", reason }, ip: actor.ip });
    await notify(t, [b.element.designerId], { type: "binding.disabled", title: `确权记录已停用：${b.code}`, body: `原因：${reason}`, link: `/trace/${b.code}` });
    return updated;
  });
  await revalidateTrace(res.code);
  return res;
}

export async function revalidateTrace(code: string | null | undefined) {
  if (!code) return;
  try {
    const { revalidatePath } = await import("next/cache");
    revalidatePath(`/trace/${code}`);
    revalidatePath(`/trace/${code.toLowerCase()}`);
    revalidatePath("/works");
    revalidatePath("/");
  } catch {
    // 非 Next 运行环境（测试 / 种子脚本）忽略
  }
}

// ───────── 台账查询 ─────────

export const bindingListInclude = {
  element: true,
  shares: { include: { unit: true } },
  _count: { select: { usages: true } },
} satisfies Prisma.BindingInclude;

export async function listBindings(
  a: Actor | null,
  f: { status?: string; unitId?: string; mine?: boolean; q?: string } = {},
  page = 1,
  pageSize = 20,
) {
  const actor = requireActor(a);
  const and: Prisma.BindingWhereInput[] = [];
  if (f.mine || (!hasRole(actor, "town_reviewer", "admin", "operator", "village_admin") && hasRole(actor, "designer"))) {
    and.push({ element: { designerId: actor.id } });
  } else if (!hasRole(actor, "admin", "operator")) {
    const or: Prisma.BindingWhereInput[] = [];
    const rs = clusterScope(actor, "town_reviewer");
    if (rs === "all") or.push({});
    else if (rs.length) or.push({ shares: { some: { unit: { clusterId: { in: rs } } } } });
    const vu = villageAdminUnits(actor);
    if (vu.length) or.push({ shares: { some: { unitId: { in: vu } } } });
    if (hasRole(actor, "designer")) or.push({ element: { designerId: actor.id } });
    if (!or.length) throw forbidden();
    and.push({ OR: or });
  }
  if (f.status) and.push({ status: f.status as never });
  if (f.unitId) and.push({ shares: { some: { unitId: f.unitId } } });
  if (f.q) and.push({ OR: [{ code: { contains: f.q, mode: "insensitive" } }, { element: { title: { contains: f.q, mode: "insensitive" } } }] });
  const where = { AND: and };
  const [items, total] = await Promise.all([
    prisma.binding.findMany({ where, include: bindingListInclude, orderBy: [{ confirmedAt: "desc" }, { requestedAt: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.binding.count({ where }),
  ]);
  return { items, total, page, pageSize };
}

export async function getBindingDetail(a: Actor | null, id: string) {
  const actor = requireActor(a);
  const b = await prisma.binding.findUnique({ where: { id }, include: { ...bindingListInclude, usages: { orderBy: { occurredAt: "desc" }, take: 50 } } });
  if (!b) throw notFound("确权记录不存在");
  const unitIds = b.shares.map((s) => s.unitId);
  const allowed =
    hasRole(actor, "admin", "operator") ||
    b.element.designerId === actor.id ||
    b.shares.some((s) => inClusterScope(actor, "town_reviewer", s.unit.clusterId)) ||
    villageAdminUnits(actor).some((u) => unitIds.includes(u));
  if (!allowed) throw forbidden();
  const { element, files } = await getElementInternal(b.elementId);
  const evidence = b.evidenceFileIds.length ? await prisma.file.findMany({ where: { id: { in: b.evidenceFileIds } } }) : [];
  const reviews = await prisma.reviewRecord.findMany({ where: { targetType: "binding", targetId: id }, orderBy: { createdAt: "asc" } });
  const suggested = computeUnitShares(element);
  return { binding: b, element, files, evidence, reviews, suggested };
}

async function getElementInternal(id: string) {
  const element = await prisma.element.findUniqueOrThrow({ where: { id }, include: elementInclude });
  const files = await prisma.file.findMany({ where: { ownerType: "element", ownerId: id }, orderBy: [{ purpose: "asc" }, { sortOrder: "asc" }] });
  return { element, files };
}
