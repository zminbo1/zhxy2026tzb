import type { Prisma, Role } from "@prisma/client";
import { revokeAllTokens } from "../miniprogram/auth";
import { z } from "zod";
import { prisma, tx } from "../db";
import { badRequest, conflict, notFound } from "../errors";
import { requireActor, requireRole, type Actor } from "../auth/actor";
import { audit } from "../audit";
import { validateParams } from "../settlement/engine";
import { parsePercentToBp, parseShanghaiDate } from "@/lib/format";
import { DEV_LEVELS, ROLES } from "@/lib/labels";

// ───────── 片区与单元（FR-903） ─────────

export const clusterSchema = z.object({
  name: z.string().trim().min(1).max(40),
  slug: z.string().trim().regex(/^[a-z0-9-]{2,40}$/, "slug 只能包含小写字母、数字和连字符"),
  motherBrandName: z.string().trim().min(1).max(40),
  intro: z.string().max(5000).default(""),
  sortOrder: z.number().int().default(0),
});

export async function upsertCluster(a: Actor | null, id: string | null, input: z.input<typeof clusterSchema>) {
  const actor = requireRole(a, "admin");
  const d = clusterSchema.parse(input);
  const dup = await prisma.cluster.findFirst({ where: { slug: d.slug, ...(id ? { id: { not: id } } : {}) } });
  if (dup) throw conflict("SLUG_EXISTS", "slug 已被使用");
  const before = id ? await prisma.cluster.findUnique({ where: { id } }) : null;
  const c = id ? await prisma.cluster.update({ where: { id }, data: d }) : await prisma.cluster.create({ data: d });
  await audit(prisma, { actorId: actor.id, action: id ? "cluster.update" : "cluster.create", entityType: "Cluster", entityId: c.id, before, after: d, ip: actor.ip });
  return c;
}

export const unitSchema = z.object({
  clusterId: z.string().min(1),
  type: z.enum(["village", "community", "point"]),
  name: z.string().trim().min(1).max(40),
  slug: z.string().trim().regex(/^[a-z0-9-]{2,40}$/, "slug 只能包含小写字母、数字和连字符"),
  intro: z.string().max(5000).default(""),
  themeColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "主题色格式如 #3A6B4C")
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  devLevel: z.string().refine((d) => d in DEV_LEVELS, "开发级别不合法").default("unrated"),
  functionTags: z.array(z.string().max(20)).max(10).default([]),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  sortOrder: z.number().int().default(0),
  enabled: z.boolean().default(true),
  coverFileId: z.string().nullable().optional(),
});

export async function upsertUnit(a: Actor | null, id: string | null, input: z.input<typeof unitSchema>) {
  const actor = requireRole(a, "admin");
  const d = unitSchema.parse(input);
  const dup = await prisma.unit.findFirst({ where: { slug: d.slug, ...(id ? { id: { not: id } } : {}) } });
  if (dup) throw conflict("SLUG_EXISTS", "slug 已被使用");
  const before = id ? await prisma.unit.findUnique({ where: { id } }) : null;
  if (d.coverFileId) await prisma.file.update({ where: { id: d.coverFileId }, data: { isPublicPreview: true, ownerType: "unit_cover", ownerId: id ?? undefined } });
  const u = id ? await prisma.unit.update({ where: { id }, data: d }) : await prisma.unit.create({ data: d });
  await audit(prisma, { actorId: actor.id, action: id ? "unit.update" : "unit.create", entityType: "Unit", entityId: u.id, before, after: d, ip: actor.ip });
  return u;
}

/** 已有素材的单元不能删除，只能停用 */
export async function deleteUnit(a: Actor | null, id: string) {
  const actor = requireRole(a, "admin");
  const u = await prisma.unit.findUnique({ where: { id }, include: { _count: { select: { materials: true, bindingShares: true, users: true, roles: true } } } });
  if (!u) throw notFound();
  if (u._count.materials || u._count.bindingShares || u._count.users || u._count.roles) {
    throw conflict("UNIT_IN_USE", "该单元已有素材、确权记录或账号，不能删除，只能停用");
  }
  await prisma.unit.delete({ where: { id } });
  await audit(prisma, { actorId: actor.id, action: "unit.delete", entityType: "Unit", entityId: id, before: u, ip: actor.ip });
}

// ───────── 账号与角色（FR-902） ─────────

export async function searchUsers(a: Actor | null, q: string, page = 1, pageSize = 20) {
  requireRole(a, "admin");
  const where: Prisma.UserWhereInput = q
    ? { OR: [{ realName: { contains: q } }, { phone: { contains: q } }, { alias: { contains: q } }] }
    : {};
  const [items, total] = await Promise.all([
    prisma.user.findMany({ where, include: { roles: { include: { unit: true, cluster: true } }, unit: true }, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.user.count({ where }),
  ]);
  return { items, total, page, pageSize };
}

export const roleSchema = z.object({
  userId: z.string(),
  role: z.string().refine((r) => r in ROLES, "角色不合法"),
  unitId: z.string().nullable().optional(),
  clusterId: z.string().nullable().optional(),
});

export async function grantRole(a: Actor | null, input: z.input<typeof roleSchema>) {
  const actor = requireRole(a, "admin");
  const d = roleSchema.parse(input);
  if (d.role === "village_admin" && !d.unitId) throw badRequest("UNIT_REQUIRED", "村级管理员必须指定单元");
  const user = await prisma.user.findUnique({ where: { id: d.userId } });
  if (!user) throw notFound("用户不存在");
  let clusterId = d.clusterId ?? null;
  if (d.unitId) {
    const u = await prisma.unit.findUnique({ where: { id: d.unitId } });
    if (!u) throw badRequest("UNIT_INVALID", "单元不存在");
    clusterId = u.clusterId;
  }
  const exists = await prisma.roleAssignment.findFirst({ where: { userId: d.userId, role: d.role as Role, unitId: d.unitId ?? null, clusterId } });
  if (exists) return exists;
  const r = await prisma.roleAssignment.create({ data: { userId: d.userId, role: d.role as Role, unitId: d.unitId ?? null, clusterId } });
  // 角色变更：吊销该账号的小程序令牌，下次请求重新登录以获取新角色（小程序 SRS 3.3）
  await revokeAllTokens(d.userId);
  await audit(prisma, { actorId: actor.id, action: "role.grant", entityType: "User", entityId: d.userId, after: r, ip: actor.ip });
  return r;
}

export async function revokeRole(a: Actor | null, roleId: string) {
  const actor = requireRole(a, "admin");
  const r = await prisma.roleAssignment.findUnique({ where: { id: roleId } });
  if (!r) throw notFound();
  if (r.userId === actor.id && r.role === "admin") throw badRequest("SELF_ADMIN", "不能取消自己的管理员角色");
  await prisma.roleAssignment.delete({ where: { id: roleId } });
  await revokeAllTokens(r.userId);
  await audit(prisma, { actorId: actor.id, action: "role.revoke", entityType: "User", entityId: r.userId, before: r, ip: actor.ip });
}

export async function setUserStatus(a: Actor | null, userId: string, disabled: boolean) {
  const actor = requireRole(a, "admin");
  if (userId === actor.id) throw badRequest("SELF", "不能停用自己");
  const u = await prisma.user.findUnique({ where: { id: userId } });
  if (!u) throw notFound();
  const status = disabled ? "disabled" : u.lastLoginAt ? "active" : u.phone ? "active" : "profile";
  await prisma.user.update({ where: { id: userId }, data: { status } });
  if (disabled) {
    await prisma.session.deleteMany({ where: { userId } });
    await revokeAllTokens(userId);
  }
  await audit(prisma, { actorId: actor.id, action: disabled ? "user.disable" : "user.enable", entityType: "User", entityId: userId, before: { status: u.status }, after: { status }, ip: actor.ip });
}

/** BR-901：只有管理员可查看完整手机号，且留审计 */
export async function revealPhone(a: Actor | null, userId: string) {
  const actor = requireRole(a, "admin");
  const u = await prisma.user.findUnique({ where: { id: userId } });
  if (!u) throw notFound();
  await audit(prisma, { actorId: actor.id, action: "user.reveal_phone", entityType: "User", entityId: userId, ip: actor.ip });
  return { phone: u.phone };
}

/** NFR-10：注销 —— 已结算记录保留，但姓名和手机号匿名化 */
export async function anonymizeUser(a: Actor | null, userId: string) {
  const actor = requireActor(a);
  if (actor.id !== userId) requireRole(actor, "admin");
  await tx(async (t) => {
    await t.user.update({
      where: { id: userId },
      data: { phone: null, realName: "已注销用户", alias: null, status: "disabled", anonymizedAt: new Date() },
    });
    await t.session.deleteMany({ where: { userId } });
    // 注销时同时解除微信绑定、吊销小程序令牌（小程序 SRS 3.2）
    await t.wechatIdentity.deleteMany({ where: { userId } });
    await t.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await t.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
    await audit(t, { actorId: actor.id, action: "user.anonymize", entityType: "User", entityId: userId, ip: actor.ip });
  });
}

// ───────── 分配参数（FR-609 / BR-701） ─────────

export const paramsSchema = z.object({
  clusterId: z.string().min(1),
  collectivePct: z.union([z.string(), z.number()]),
  contributorPct: z.union([z.string(), z.number()]),
  operatorPct: z.union([z.string(), z.number()]),
  fundPct: z.union([z.string(), z.number()]),
  publicityDays: z.number().int().min(1, "公示天数 1–30").max(30, "公示天数 1–30"),
  effectiveFrom: z.string().refine((s) => !!parseShanghaiDate(s), "生效日期格式应为 YYYY-MM-DD"),
});

export async function createParams(a: Actor | null, input: z.input<typeof paramsSchema>) {
  const actor = requireRole(a, "admin");
  const d = paramsSchema.parse(input);
  const bp = {
    collectivePct: parsePercentToBp(d.collectivePct),
    contributorPct: parsePercentToBp(d.contributorPct),
    operatorPct: parsePercentToBp(d.operatorPct),
    fundPct: parsePercentToBp(d.fundPct),
  };
  if (Object.values(bp).some((v) => v === null)) throw badRequest("PARAMS_INVALID", "比例格式不正确，最多两位小数");
  const errs = validateParams({ id: "", collectiveBp: bp.collectivePct!, contributorBp: bp.contributorPct!, operatorBp: bp.operatorPct!, fundBp: bp.fundPct! });
  if (errs.length) throw badRequest("PARAMS_INVALID", errs.join("；"));
  const p = await prisma.distributionParams.create({
    data: {
      clusterId: d.clusterId,
      collectivePct: bp.collectivePct!,
      contributorPct: bp.contributorPct!,
      operatorPct: bp.operatorPct!,
      fundPct: bp.fundPct!,
      publicityDays: d.publicityDays,
      effectiveFrom: parseShanghaiDate(d.effectiveFrom)!,
      createdById: actor.id,
    },
  });
  await audit(prisma, { actorId: actor.id, action: "params.create", entityType: "DistributionParams", entityId: p.id, after: p, ip: actor.ip });
  return p;
}

// ───────── 站点内容 / 审计日志 ─────────

export async function updateSiteContent(a: Actor | null, key: string, input: { title?: string; contentMarkdown?: string }) {
  const actor = requireRole(a, "admin");
  const title = input.title?.trim();
  const content = input.contentMarkdown ?? "";
  if (!title) throw badRequest("TITLE_REQUIRED", "标题必填");
  if (content.length > 50000) throw badRequest("TOO_LONG", "内容过长");
  const before = await prisma.siteContent.findUnique({ where: { key } });
  const c = await prisma.siteContent.upsert({ where: { key }, create: { key, title, contentMarkdown: content, updatedById: actor.id }, update: { title, contentMarkdown: content, updatedById: actor.id } });
  await audit(prisma, { actorId: actor.id, action: "site_content.update", entityType: "SiteContent", entityId: key, before, after: { title }, ip: actor.ip });
  try {
    const { revalidatePath } = await import("next/cache");
    revalidatePath("/about");
    revalidatePath("/privacy");
  } catch {}
  return c;
}

export async function listAuditLogs(
  a: Actor | null,
  f: { actorId?: string; entityType?: string; action?: string; from?: string; to?: string },
  page = 1,
  pageSize = 50,
) {
  requireRole(a, "admin", "town_reviewer");
  const from = f.from ? parseShanghaiDate(f.from) : null;
  const to = f.to ? parseShanghaiDate(f.to) : null;
  const where: Prisma.AuditLogWhereInput = {
    actorId: f.actorId || undefined,
    entityType: f.entityType || undefined,
    action: f.action ? { contains: f.action } : undefined,
    at: from || to ? { gte: from ?? undefined, lt: to ? new Date(to.getTime() + 86400000) : undefined } : undefined,
  };
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { at: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.auditLog.count({ where }),
  ]);
  const actors = await prisma.user.findMany({ where: { id: { in: [...new Set(items.map((i) => i.actorId!).filter(Boolean))] } }, select: { id: true, realName: true } });
  return { items: items.map((i) => ({ ...i, actorName: actors.find((u) => u.id === i.actorId)?.realName ?? "系统" })), total, page, pageSize };
}
