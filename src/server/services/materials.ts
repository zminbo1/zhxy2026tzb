import type { LicenseLevel, Attribution, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma, tx, type Db } from "../db";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import {
  clusterScope,
  hasRole,
  inClusterScope,
  isVillageAdminOf,
  requireActor,
  requireRole,
  villageAdminUnits,
  type Actor,
} from "../auth/actor";
import { audit } from "../audit";
import { notify } from "../notify";
import { nextMaterialCode } from "../codes";
import { attachFiles } from "./files";
import { assertTextOk, materialFilesWhere, recomputeSecFlag, secHints, startMediaChecks } from "../miniprogram/content-check";
import { mpFile } from "../miniprogram/media";
import { MATERIAL_TYPES } from "@/lib/labels";
import { shanghaiParts } from "@/lib/format";

/** 对外返回的用户字段（不含手机号，BR-901） */
export const safeUserSelect = { id: true, realName: true, alias: true, unitId: true, status: true } as const;

export const materialInclude = {
  unit: { include: { cluster: true } },
  contributors: { include: { user: { select: safeUserSelect }, communityUnit: true }, orderBy: { id: "asc" } },
  agreement: true,
} satisfies Prisma.MaterialInclude;

export type MaterialFull = Prisma.MaterialGetPayload<{ include: typeof materialInclude }>;

/** 列表的可见范围（多角色取并集） */
export function materialScope(actor: Actor): Prisma.MaterialWhereInput {
  const or: Prisma.MaterialWhereInput[] = [];
  if (hasRole(actor, "admin")) return {};
  const rs = clusterScope(actor, "town_reviewer");
  if (rs === "all") return {};
  if (rs.length) or.push({ unit: { clusterId: { in: rs } } });
  const vu = villageAdminUnits(actor);
  if (vu.length) or.push({ unitId: { in: vu } });
  if (hasRole(actor, "designer", "operator")) or.push({ status: "in_library" });
  or.push({ submittedById: actor.id });
  or.push({ contributors: { some: { userId: actor.id } } });
  return { OR: or };
}

export async function canViewMaterial(actor: Actor, m: { id: string; unitId: string; status: string; submittedById: string; unit: { clusterId: string } }) {
  if (hasRole(actor, "admin")) return true;
  if (inClusterScope(actor, "town_reviewer", m.unit.clusterId)) return true;
  if (isVillageAdminOf(actor, m.unitId)) return true;
  if (m.status === "in_library" && hasRole(actor, "designer", "operator")) return true;
  if (m.submittedById === actor.id) return true;
  const c = await prisma.materialContributor.findFirst({ where: { materialId: m.id, userId: actor.id } });
  return !!c;
}

export async function getMaterial(a: Actor | null, id: string) {
  const actor = requireActor(a);
  const m = await prisma.material.findUnique({ where: { id }, include: materialInclude });
  if (!m) throw notFound("素材不存在");
  if (!(await canViewMaterial(actor, m))) throw forbidden();
  const files = await prisma.file.findMany({ where: { ownerType: "material", ownerId: id }, orderBy: { sortOrder: "asc" } });
  const evidence = m.proxyEvidenceFileId ? await prisma.file.findUnique({ where: { id: m.proxyEvidenceFileId } }) : null;
  const reviews = await prisma.reviewRecord.findMany({ where: { targetType: "material", targetId: id }, orderBy: { createdAt: "asc" } });
  const reviewers = await prisma.user.findMany({ where: { id: { in: reviews.map((r) => r.reviewerId) } }, select: { id: true, realName: true } });
  const usedBy = await prisma.elementSource.findMany({
    where: { materialId: id },
    include: { element: { include: { bindings: { where: { status: { in: ["active", "disabled", "pending"] } }, include: { _count: { select: { usages: true } }, usages: { select: { quantity: true } } } } } } },
  });
  return {
    material: m,
    files,
    /** 小程序用：带签名的文件地址（风险文件打码，不返回地址） */
    mpFiles: await Promise.all(files.map((f) => mpFile(f))),
    mpEvidence: evidence ? await mpFile(evidence) : null,
    /** 机器检测提示（审核用） */
    secHints: await secHints(id),
    reviews: reviews.map((r) => ({ ...r, reviewerName: reviewers.find((u) => u.id === r.reviewerId)?.realName ?? "" })),
    usedBy: usedBy.map((s) => ({
      element: { id: s.element.id, title: s.element.title, kind: s.element.kind, status: s.element.status },
      bindings: s.element.bindings.map((b) => ({
        id: b.id,
        code: b.code,
        status: b.status,
        usageCount: b.usages.reduce((x, u) => x + u.quantity, 0),
      })),
    })),
  };
}

export async function listMaterials(
  a: Actor | null,
  f: { unitId?: string; type?: string; status?: string; licenseLevel?: string; isPublicSymbol?: boolean; q?: string; mine?: boolean },
  page = 1,
  pageSize = 20,
) {
  const actor = requireActor(a);
  const where: Prisma.MaterialWhereInput = {
    AND: [
      f.mine ? { OR: [{ submittedById: actor.id }, { contributors: { some: { userId: actor.id } } }] } : materialScope(actor),
      f.unitId ? { unitId: f.unitId } : {},
      f.type ? { type: f.type } : {},
      f.status ? { status: f.status as never } : {},
      f.licenseLevel ? { licenseLevel: f.licenseLevel as LicenseLevel } : {},
      f.isPublicSymbol !== undefined ? { isPublicSymbol: f.isPublicSymbol } : {},
      f.q
        ? { OR: [{ title: { contains: f.q, mode: "insensitive" } }, { description: { contains: f.q, mode: "insensitive" } }, { code: { contains: f.q, mode: "insensitive" } }] }
        : {},
    ],
  };
  const [items, total] = await Promise.all([
    prisma.material.findMany({ where, include: materialInclude, orderBy: { updatedAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.material.count({ where }),
  ]);
  return { items, total, page, pageSize };
}

// ───────── 新建 / 编辑草稿 ─────────

export const createDraftSchema = z.object({
  unitId: z.string().min(1, "请选择所属单元"),
  type: z.string().refine((t) => t in MATERIAL_TYPES, "素材类型不合法"),
  isPublicSymbol: z.boolean().optional().default(false),
  isProxyEntry: z.boolean().optional().default(false),
});

async function assertCanSubmitFor(actor: Actor, unitId: string, opts: { isPublicSymbol: boolean; isProxyEntry: boolean }) {
  const unit = await prisma.unit.findUnique({ where: { id: unitId } });
  if (!unit || !unit.enabled) throw badRequest("UNIT_INVALID", "所属单元不存在或已停用");
  if (opts.isProxyEntry && !isVillageAdminOf(actor, unitId)) throw forbidden("只有本村管理员可以代录入");
  if (opts.isPublicSymbol) {
    // FR-203：只有村级管理员（本村）和镇级审核员可登记公共文化符号
    if (!isVillageAdminOf(actor, unitId) && !inClusterScope(actor, "town_reviewer", unit.clusterId)) {
      throw forbidden("只有村委会（村级管理员）或镇文化站（镇级审核员）可以登记公共文化符号");
    }
    return unit;
  }
  if (isVillageAdminOf(actor, unitId)) return unit;
  if (hasRole(actor, "contributor")) {
    if (!actor.unitId) throw badRequest("PROFILE_INCOMPLETE", "请先在个人资料中选择所属村落");
    if (actor.unitId !== unitId) throw forbidden("贡献者只能为自己所属的村落提交素材");
    return unit;
  }
  throw forbidden("您没有提交素材的权限");
}

export async function createDraft(a: Actor | null, input: z.input<typeof createDraftSchema>) {
  const actor = requireActor(a);
  const d = createDraftSchema.parse(input);
  await assertCanSubmitFor(actor, d.unitId, d);
  const m = await tx(async (t) => {
    const m = await t.material.create({
      data: {
        unitId: d.unitId,
        type: d.type,
        title: "",
        submittedById: actor.id,
        isPublicSymbol: d.isPublicSymbol,
        isProxyEntry: d.isProxyEntry,
        license: d.isPublicSymbol ? "CC_BY_SA" : "authorized",
        licenseLevel: d.isPublicSymbol ? "L3" : "L2",
        attribution: "real",
        contributors: d.isPublicSymbol
          ? { create: [{ communityUnitId: d.unitId, sharePercent: 10000 }] }
          : d.isProxyEntry
            ? undefined
            : { create: [{ userId: actor.id, sharePercent: 10000 }] },
      },
    });
    await audit(t, { actorId: actor.id, action: "material.create_draft", entityType: "Material", entityId: m.id, after: d, ip: actor.ip });
    return m;
  });
  return m;
}

const contributorSchema = z.object({
  userId: z.string().nullable().optional(),
  communityUnitId: z.string().nullable().optional(),
  sharePercent: z.number().int("占比须为整数万分比").positive("贡献人占比必须为正数"),
});

export const updateDraftSchema = z.object({
  unitId: z.string().optional(),
  type: z.string().refine((t) => t in MATERIAL_TYPES, "素材类型不合法").optional(),
  title: z.string().max(40, "标题不超过 40 字").optional(),
  description: z.string().max(2000, "描述不超过 2000 字").optional(),
  sourceNote: z.string().max(200, "来源说明不超过 200 字").optional(),
  licenseLevel: z.enum(["L1", "L2", "L3"]).optional(),
  attribution: z.enum(["real", "alias", "village"]).optional(),
  contributors: z.array(contributorSchema).max(20).optional(),
  fileIds: z.array(z.string()).max(20, "每个素材最多 20 个文件").optional(),
  proxyEvidenceFileId: z.string().nullable().optional(),
  agreed: z.boolean().optional(),
  prerequisiteNote: z.string().max(500).nullable().optional(),
});

async function loadOwnDraft(db: Db, id: string) {
  const m = await db.material.findUnique({ where: { id }, include: { unit: true } });
  if (!m) throw notFound("素材不存在");
  return m;
}

/** 谁可以编辑 / 提交草稿：提交人、本村管理员、管理员；公共文化符号草稿另含所属片区的镇级审核员 */
export function canEditDraftOf(actor: Actor, m: { submittedById: string; unitId: string; isPublicSymbol: boolean; unit: { clusterId: string } }) {
  return (
    m.submittedById === actor.id ||
    isVillageAdminOf(actor, m.unitId) ||
    hasRole(actor, "admin") ||
    (m.isPublicSymbol && inClusterScope(actor, "town_reviewer", m.unit.clusterId))
  );
}

export async function updateDraft(a: Actor | null, id: string, input: z.input<typeof updateDraftSchema>) {
  const actor = requireActor(a);
  const d = updateDraftSchema.parse(input);
  const m = await loadOwnDraft(prisma, id);
  if (m.status !== "draft") {
    // BR-201：入库后元数据锁定；其它非草稿状态也不允许编辑
    throw forbidden(m.status === "in_library" ? "素材已入库，四项元数据已锁定，仅管理员可解锁修改" : "素材已提交，不能再编辑");
  }
  if (!canEditDraftOf(actor, m)) throw forbidden();
  if (d.unitId && d.unitId !== m.unitId) await assertCanSubmitFor(actor, d.unitId, m);

  return tx(async (t) => {
    const data: Prisma.MaterialUpdateInput = {};
    if (d.unitId) data.unit = { connect: { id: d.unitId } };
    if (d.type) data.type = d.type;
    if (d.title !== undefined) data.title = d.title.trim();
    if (d.description !== undefined) data.description = d.description;
    if (d.sourceNote !== undefined) data.sourceNote = d.sourceNote;
    if (d.licenseLevel && !m.isPublicSymbol) data.licenseLevel = d.licenseLevel as LicenseLevel;
    if (d.attribution) data.attribution = d.attribution as Attribution;
    if (d.prerequisiteNote !== undefined) data.prerequisiteNote = d.prerequisiteNote;
    if (d.agreed !== undefined) {
      if (d.agreed) {
        const ag = await t.agreementVersion.findFirst({ where: { effectiveAt: { lte: new Date() } }, orderBy: { effectiveAt: "desc" } });
        if (!ag) throw badRequest("NO_AGREEMENT", "尚未配置授权协议");
        data.agreement = { connect: { id: ag.id } };
        data.agreedAt = new Date();
      } else {
        data.agreement = { disconnect: true };
        data.agreedAt = null;
      }
    }
    if (d.contributors) {
      for (const c of d.contributors) {
        if (m.isPublicSymbol) {
          if (!c.communityUnitId) throw badRequest("CONTRIBUTOR_INVALID", "公共文化符号须选择来源社区");
          const u = await t.unit.findUnique({ where: { id: c.communityUnitId } });
          if (!u) throw badRequest("CONTRIBUTOR_INVALID", "来源社区不存在");
        } else {
          if (!c.userId) throw badRequest("CONTRIBUTOR_INVALID", "请选择贡献人");
          const u = await t.user.findUnique({ where: { id: c.userId } });
          if (!u) throw badRequest("CONTRIBUTOR_INVALID", "贡献人不存在");
        }
      }
      await t.materialContributor.deleteMany({ where: { materialId: id } });
      await t.materialContributor.createMany({
        data: d.contributors.map((c) => ({
          materialId: id,
          userId: m.isPublicSymbol ? null : c.userId!,
          communityUnitId: m.isPublicSymbol ? c.communityUnitId! : null,
          sharePercent: c.sharePercent,
        })),
      });
    }
    if (d.fileIds) {
      await t.file.updateMany({ where: { ownerType: "material", ownerId: id, id: { notIn: d.fileIds } }, data: { ownerType: null, ownerId: null } });
      await attachFiles(t, actor, d.fileIds, { ownerType: "material", ownerId: id, purpose: "attachment" });
    }
    if (d.proxyEvidenceFileId !== undefined) {
      if (d.proxyEvidenceFileId) {
        await attachFiles(t, actor, [d.proxyEvidenceFileId], { ownerType: "proxy_evidence", ownerId: id, purpose: "evidence" });
      }
      data.proxyEvidenceFileId = d.proxyEvidenceFileId;
    }
    return t.material.update({ where: { id }, data, include: materialInclude });
  });
}

/** 代录入 / 共同贡献人：新建或查找贡献人档案（FR-202） */
export const profileSchema = z.object({
  realName: z.string().trim().min(1, "贡献人姓名必填").max(30),
  phone: z
    .string()
    .trim()
    .regex(/^1\d{10}$/, "手机号格式不正确")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  unitId: z.string().min(1),
  alias: z.string().max(30).optional(),
});

export async function createContributorProfile(a: Actor | null, input: z.input<typeof profileSchema>) {
  const actor = requireActor(a);
  const d = profileSchema.parse(input);
  if (!isVillageAdminOf(actor, d.unitId) && !(hasRole(actor, "contributor") && actor.unitId === d.unitId) && !hasRole(actor, "admin")) {
    throw forbidden("只能为本村创建贡献人档案");
  }
  if (d.phone) {
    const exist = await prisma.user.findUnique({ where: { phone: d.phone } });
    if (exist) return { id: exist.id, realName: exist.realName, alias: exist.alias, existed: true };
  }
  await assertTextOk({ userId: actor.id, text: [d.realName, d.alias].filter(Boolean).join("\n"), targetType: "user", targetId: actor.id });
  const u = await prisma.user.create({
    data: { realName: d.realName, phone: d.phone ?? null, alias: d.alias ?? null, unitId: d.unitId, status: "profile", createdById: actor.id },
  });
  await audit(prisma, { actorId: actor.id, action: "user.create_profile", entityType: "User", entityId: u.id, after: { realName: u.realName, unitId: u.unitId }, ip: actor.ip });
  return { id: u.id, realName: u.realName, alias: u.alias, existed: false };
}

export async function listUnitPeople(a: Actor | null, unitId: string) {
  const actor = requireActor(a);
  if (!isVillageAdminOf(actor, unitId) && !hasRole(actor, "admin")) throw forbidden();
  return prisma.user.findMany({
    where: { unitId, status: { not: "disabled" } },
    select: { id: true, realName: true, alias: true, status: true },
    orderBy: { realName: "asc" },
    take: 500,
  });
}

// ───────── 提交与审核 ─────────

export function validateForSubmit(m: MaterialFull, fileCount: number): { field: string; message: string }[] {
  const errs: { field: string; message: string }[] = [];
  if (!m.title.trim()) errs.push({ field: "title", message: "标题必填" });
  if (m.title.length > 40) errs.push({ field: "title", message: "标题不超过 40 字" });
  if (!m.description.trim()) errs.push({ field: "description", message: "描述必填" });
  if (!m.sourceNote.trim()) errs.push({ field: "sourceNote", message: "来源说明必填" });
  if (!(m.type in MATERIAL_TYPES)) errs.push({ field: "type", message: "素材类型不合法" });
  if (fileCount > 20) errs.push({ field: "files", message: "每个素材最多 20 个文件" });
  if (!m.agreedAt || !m.agreementVersionId) errs.push({ field: "agreed", message: "请阅读并同意授权协议" });
  if (m.contributors.length === 0) errs.push({ field: "contributors", message: "请填写贡献人" });
  if (m.contributors.some((c) => c.sharePercent <= 0)) errs.push({ field: "contributors", message: "贡献人占比必须为正数" });
  const sum = m.contributors.reduce((s, c) => s + c.sharePercent, 0);
  if (sum !== 10000) errs.push({ field: "contributors", message: `贡献人占比合计必须等于 100%（当前 ${(sum / 100).toFixed(2)}%）` });
  if (m.isProxyEntry && !m.proxyEvidenceFileId) errs.push({ field: "proxyEvidence", message: "代录入必须上传纸质授权书照片或录音作为凭证" });
  if (m.isPublicSymbol && m.licenseLevel !== "L3") errs.push({ field: "licenseLevel", message: "公共文化符号授权级别固定为 L3" });
  return errs;
}

export async function submitMaterial(a: Actor | null, id: string, opts: { channel?: "web" | "miniprogram" } = {}) {
  const actor = requireActor(a);
  // 文字内容安全（FR-MP-901）：在事务外调用微信接口；风险内容直接拒绝
  const pre = await prisma.material.findUnique({ where: { id } });
  if (!pre) throw notFound("素材不存在");
  const textResult =
    pre.status === "draft"
      ? await assertTextOk({ userId: actor.id, text: [pre.title, pre.description, pre.sourceNote].filter(Boolean).join("\n"), targetType: "material", targetId: id })
      : "pass";
  const updated = await tx(async (t) => {
    // 行锁，防止重复提交
    await t.$executeRaw`SELECT 1 FROM "Material" WHERE id = ${id} FOR UPDATE`;
    const m = await t.material.findUnique({ where: { id }, include: materialInclude });
    if (!m) throw notFound("素材不存在");
    if (!canEditDraftOf(actor, m)) throw forbidden();
    if (m.status !== "draft") throw conflict("STATE_CONFLICT", "只有草稿可以提交");
    const fileCount = await t.file.count({ where: { ownerType: "material", ownerId: id } });
    const errs = validateForSubmit(m, fileCount);
    if (errs.length) throw badRequest("SUBMIT_VALIDATION_FAILED", errs.map((e) => e.message).join("；"), errs);

    const code = m.code ?? (await nextMaterialCode(t, shanghaiParts(new Date()).year));
    // 一个人不能审核自己提交的内容。FR-MP-404（网站与小程序一致）：
    // 村级管理员提交（含代录入）的素材，本村有其他村级管理员时由其初审；没有时跳过村级初审，直接进入镇级终审。
    // 镇级审核员登记的公共文化符号同样跳过村级初审。
    let skipVillage = m.isPublicSymbol && inClusterScope(actor, "town_reviewer", m.unit.clusterId) && !isVillageAdminOf(actor, m.unitId);
    let skipNote: string | null = null;
    if (isVillageAdminOf(actor, m.unitId)) {
      const others = await t.roleAssignment.count({ where: { role: "village_admin", unitId: m.unitId, userId: { not: actor.id }, user: { status: { not: "disabled" } } } });
      if (others === 0) {
        skipVillage = true;
        skipNote = "本村仅一名管理员，已跳过村级初审";
      }
    }
    const status = skipVillage ? "village_approved" : "submitted";
    const updated = await t.material.update({
      where: { id },
      // 提交人记为实际点“提交”的人（用于“不能审核自己提交的内容”的判断）
      data: {
        code,
        status,
        submittedAt: new Date(),
        lastReviewReason: null,
        submittedById: actor.id,
        submitChannel: opts.channel ?? "web",
        villageReviewSkipped: !!skipNote,
        secFlag: textResult === "review" ? "review" : m.secFlag === "risky" ? "risky" : "none",
      },
      include: materialInclude,
    });
    if (skipNote) {
      await t.reviewRecord.create({ data: { targetType: "material", targetId: id, stage: "village", decision: "skipped", reason: skipNote, reviewerId: actor.id } });
    }
    await audit(t, { actorId: actor.id, action: "material.submit", entityType: "Material", entityId: id, before: { status: m.status }, after: { status, code, channel: opts.channel ?? "web", villageReviewSkipped: !!skipNote }, ip: actor.ip });
    if (status === "submitted") {
      const admins = await t.roleAssignment.findMany({ where: { role: "village_admin", unitId: m.unitId, userId: { not: actor.id } } });
      await notify(t, admins.map((r) => r.userId), { type: "material.submitted", title: `新素材待初审：${m.title}`, link: `/console/materials/${id}` });
    } else {
      const reviewers = await reviewersOfCluster(t, m.unit.clusterId);
      await notify(t, reviewers.filter((u) => u !== actor.id), { type: "material.village_approved", title: `素材待镇级终审：${m.title}`, link: `/console/materials/${id}` });
    }
    return updated;
  });
  // 图片 / 音频异步检测（FR-MP-902），事务提交之后发起
  await startMediaChecks(id, actor.id);
  return prisma.material.findUniqueOrThrow({ where: { id }, include: materialInclude });
}

/** FR-MP-902：审核人员删除被判为风险的文件（删除后才能入库） */
export async function removeRiskyFile(a: Actor | null, materialId: string, fileId: string) {
  const actor = requireActor(a);
  const m = await prisma.material.findUnique({ where: { id: materialId }, include: { unit: true } });
  if (!m) throw notFound("素材不存在");
  const f = await prisma.file.findFirst({ where: { id: fileId, ...materialFilesWhere(materialId) } });
  if (!f) throw notFound("文件不存在");
  const reviewer =
    (m.status === "submitted" && isVillageAdminOf(actor, m.unitId)) ||
    (m.status === "village_approved" && inClusterScope(actor, "town_reviewer", m.unit.clusterId)) ||
    hasRole(actor, "admin");
  if (!reviewer) throw forbidden("只有当前审核环节的审核人员可以删除");
  if (f.secResult !== "risky") throw forbidden("只能删除被判为风险的文件");
  await tx(async (t) => {
    await t.file.update({ where: { id: f.id }, data: { ownerType: "removed_risky", ownerId: materialId } });
    if (m.proxyEvidenceFileId === f.id) await t.material.update({ where: { id: materialId }, data: { proxyEvidenceFileId: null } });
    await recomputeSecFlag(t, materialId);
    await audit(t, { actorId: actor.id, action: "material.remove_risky_file", entityType: "Material", entityId: materialId, after: { fileId }, ip: actor.ip });
  });
}

export async function reviewersOfCluster(db: Db, clusterId: string) {
  const rs = await db.roleAssignment.findMany({ where: { role: "town_reviewer", OR: [{ clusterId }, { clusterId: null }] } });
  return [...new Set(rs.map((r) => r.userId))];
}

function participants(m: MaterialFull) {
  return [m.submittedById, ...m.contributors.map((c) => c.userId)];
}

export const reviewSchema = z.object({
  decision: z.enum(["approve", "return", "reject"]),
  reason: z.string().max(500).optional().nullable(),
});

/** FR-204 村级初审 */
export async function villageReview(a: Actor | null, id: string, input: z.input<typeof reviewSchema>) {
  const actor = requireRole(a, "village_admin");
  const d = reviewSchema.parse(input);
  return tx(async (t) => {
    await t.$executeRaw`SELECT 1 FROM "Material" WHERE id = ${id} FOR UPDATE`;
    const m = await t.material.findUnique({ where: { id }, include: materialInclude });
    if (!m) throw notFound("素材不存在");
    if (!isVillageAdminOf(actor, m.unitId)) throw forbidden("只能审核本村素材");
    if (m.submittedById === actor.id) throw forbidden("不能审核自己提交的素材");
    if (m.status !== "submitted") throw conflict("STATE_CONFLICT", "该素材不在待初审状态");
    if (d.decision === "reject") throw badRequest("DECISION_INVALID", "村级初审只能通过或退回");
    const reason = d.reason?.trim();
    if (d.decision === "return" && !reason) throw badRequest("REASON_REQUIRED", "退回原因必填");
    const status = d.decision === "approve" ? "village_approved" : "draft";
    const updated = await t.material.update({
      where: { id },
      data: { status, lastReviewReason: d.decision === "return" ? reason : null },
      include: materialInclude,
    });
    await t.reviewRecord.create({ data: { targetType: "material", targetId: id, stage: "village", decision: d.decision, reason: reason ?? null, reviewerId: actor.id } });
    await audit(t, { actorId: actor.id, action: `material.village_${d.decision}`, entityType: "Material", entityId: id, before: { status: m.status }, after: { status, reason }, ip: actor.ip });
    await notify(t, participants(m), {
      type: "material.review",
      title: d.decision === "approve" ? `素材「${m.title}」已通过村级初审` : `素材「${m.title}」被退回`,
      body: d.decision === "approve" ? "已提交镇级终审" : `退回原因：${reason}`,
      link: `/me/materials/${id}`,
    });
    if (d.decision === "approve") {
      const reviewers = await reviewersOfCluster(t, m.unit.clusterId);
      await notify(t, reviewers, { type: "material.village_approved", title: `素材待镇级终审：${m.title}`, link: `/console/materials/${id}` });
    }
    return updated;
  });
}

/** FR-205 镇级终审：通过即入库并锁定四项元数据 */
export async function townReview(a: Actor | null, id: string, input: z.input<typeof reviewSchema>) {
  const actor = requireActor(a);
  const d = reviewSchema.parse(input);
  return tx(async (t) => {
    await t.$executeRaw`SELECT 1 FROM "Material" WHERE id = ${id} FOR UPDATE`;
    const m = await t.material.findUnique({ where: { id }, include: materialInclude });
    if (!m) throw notFound("素材不存在");
    const submitterIsReviewer = await t.roleAssignment.findFirst({ where: { userId: m.submittedById, role: "town_reviewer" } });
    const allowed =
      inClusterScope(actor, "town_reviewer", m.unit.clusterId) || (hasRole(actor, "admin") && m.isPublicSymbol && !!submitterIsReviewer);
    if (!allowed) throw forbidden("只有镇级审核员可以终审");
    if (m.submittedById === actor.id) throw forbidden("不能审核自己提交的素材，请由另一名镇级审核员或管理员终审");
    if (m.status !== "village_approved") throw conflict("STATE_CONFLICT", "该素材不在待终审状态");
    if (d.decision === "return") throw badRequest("DECISION_INVALID", "镇级终审只能通过或驳回");
    if (d.decision === "approve") {
      // FR-MP-902：有风险文件的素材不能入库，直到删除该文件
      const risky = await t.file.count({ where: { ...materialFilesWhere(id), secResult: "risky" } });
      if (risky > 0) throw conflict("RISKY_FILE", "有文件被机器检测判为风险，请先删除该文件再通过");
    }
    const reason = d.reason?.trim();
    if (d.decision === "reject" && !reason) throw badRequest("REASON_REQUIRED", "驳回原因必填");
    const approve = d.decision === "approve";
    const updated = await t.material.update({
      where: { id },
      data: approve ? { status: "in_library", lockedAt: new Date(), lastReviewReason: null } : { status: "rejected", lastReviewReason: reason },
      include: materialInclude,
    });
    if (approve) {
      await t.file.updateMany({ where: { ownerType: "material", ownerId: id }, data: { isPublicPreview: true } });
    }
    await t.reviewRecord.create({ data: { targetType: "material", targetId: id, stage: "town", decision: d.decision, reason: reason ?? null, reviewerId: actor.id } });
    await audit(t, { actorId: actor.id, action: `material.town_${d.decision}`, entityType: "Material", entityId: id, before: { status: m.status }, after: { status: updated.status, reason }, ip: actor.ip });
    await notify(t, participants(m), {
      type: "material.review",
      title: approve ? `素材「${m.title}」已通过镇级终审并入库` : `素材「${m.title}」未通过镇级终审`,
      body: approve ? `素材编号 ${m.code}` : `驳回原因：${reason}`,
      link: `/me/materials/${id}`,
    });
    return updated;
  });
}

export const unlockSchema = z.object({
  reason: z.string().trim().min(1, "解锁修改必须填写理由").max(500),
  unitId: z.string().optional(),
  type: z.string().refine((t) => t in MATERIAL_TYPES, "素材类型不合法").optional(),
  sourceNote: z.string().max(200).optional(),
});

/** BR-201：入库素材的元数据只有管理员可“解锁修改”，须填理由并写审计日志 */
export async function adminUnlockEdit(a: Actor | null, id: string, input: z.input<typeof unlockSchema>) {
  const actor = requireActor(a);
  if (!hasRole(actor, "admin")) throw forbidden("素材已入库，四项元数据已锁定，仅管理员可解锁修改");
  const d = unlockSchema.parse(input);
  return tx(async (t) => {
    const m = await t.material.findUnique({ where: { id } });
    if (!m) throw notFound("素材不存在");
    if (d.unitId && d.unitId !== m.unitId) {
      const activeRef = await t.binding.findFirst({ where: { status: "active", element: { sources: { some: { materialId: id } } } } });
      if (activeRef) throw conflict("MATERIAL_BOUND", "该素材已被生效的确权记录引用，不允许修改所属单元");
      const u = await t.unit.findUnique({ where: { id: d.unitId } });
      if (!u) throw badRequest("UNIT_INVALID", "单元不存在");
    }
    const before = { unitId: m.unitId, type: m.type, sourceNote: m.sourceNote };
    const updated = await t.material.update({
      where: { id },
      data: { unitId: d.unitId ?? undefined, type: d.type ?? undefined, sourceNote: d.sourceNote ?? undefined },
    });
    await audit(t, {
      actorId: actor.id,
      action: "material.unlock_edit",
      entityType: "Material",
      entityId: id,
      before,
      after: { unitId: updated.unitId, type: updated.type, sourceNote: updated.sourceNote, reason: d.reason },
      ip: actor.ip,
    });
    return updated;
  });
}

export async function deleteDraft(a: Actor | null, id: string) {
  const actor = requireActor(a);
  const m = await prisma.material.findUnique({ where: { id } });
  if (!m) throw notFound();
  if (m.submittedById !== actor.id) throw forbidden();
  if (m.status !== "draft" || m.code) throw conflict("STATE_CONFLICT", "只有从未提交过的草稿可以删除");
  await prisma.file.updateMany({ where: { ownerType: "material", ownerId: id }, data: { ownerType: null, ownerId: null } });
  await prisma.material.delete({ where: { id } });
  await audit(prisma, { actorId: actor.id, action: "material.delete_draft", entityType: "Material", entityId: id, ip: actor.ip });
}
