// 种子脚本（FR-406 / FR-906）：可重复执行，不产生重复数据
import type { PrismaClient } from "@prisma/client";
import { ensureCounterAtLeast } from "../codes";
import { computeContentHash } from "../services/bindings";
import { storeBuffer } from "../services/files";
import { parseShanghaiDate } from "@/lib/format";
import {
  AUTH_METHODS,
  COST_CATEGORIES,
  ELEMENT_KINDS,
  FUNCTION_TAGS,
  MATERIAL_TYPES,
  REVENUE_CATEGORIES,
  USAGE_PURPOSES,
} from "@/lib/labels";
import { ABOUT_MD, AGREEMENT_V1, CLUSTERS, LEGACY, LEGACY_CONFIRMED_AT, PENDING, PRIVACY_MD, UNITS } from "./data";

type Log = (msg: string) => void;

async function systemUser(db: PrismaClient, key: string, realName: string) {
  // 系统档案用户没有手机号，用 createdById 存一个固定标记保证幂等
  const marker = `system:${key}`;
  const exist = await db.user.findFirst({ where: { createdById: marker } });
  if (exist) return exist;
  return db.user.create({ data: { realName, status: "profile", createdById: marker } });
}

export async function seedBase(db: PrismaClient, log: Log = console.log) {
  // 片区与单元
  const clusterIds: Record<string, string> = {};
  for (const c of CLUSTERS) {
    const row = await db.cluster.upsert({
      where: { slug: c.slug },
      create: c,
      update: {}, // 已存在则不覆盖（管理员可能已在后台修改）
    });
    clusterIds[c.slug] = row.id;
  }
  const unitIds: Record<string, string> = {};
  let order = 0;
  for (const u of UNITS) {
    order++;
    const row = await db.unit.upsert({
      where: { slug: u.slug },
      create: {
        clusterId: clusterIds[u.cluster],
        slug: u.slug,
        name: u.name,
        type: u.type,
        functionTags: u.functionTags,
        devLevel: u.devLevel,
        intro: u.intro,
        themeColor: u.themeColor,
        sortOrder: order,
      },
      update: {},
    });
    unitIds[u.slug] = row.id;
  }
  log(`片区 ${CLUSTERS.length} 个，单元 ${UNITS.length} 个`);

  // 字典（SRS 8.5）
  const dicts: Record<string, Record<string, string>> = {
    material_type: MATERIAL_TYPES,
    element_kind: ELEMENT_KINDS,
    function_tag: Object.fromEntries(FUNCTION_TAGS.map((t) => [t, t])),
    auth_method: AUTH_METHODS,
    usage_purpose: USAGE_PURPOSES,
    revenue_category: REVENUE_CATEGORIES,
    cost_category: COST_CATEGORIES,
  };
  for (const [group, items] of Object.entries(dicts)) {
    let i = 0;
    for (const [code, label] of Object.entries(items)) {
      await db.dictionary.upsert({ where: { group_code: { group, code } }, create: { group, code, label, sortOrder: i++ }, update: {} });
    }
  }

  // 分配参数（三个片区各一份，生效日 2026-01-01）
  const effectiveFrom = parseShanghaiDate("2026-01-01")!;
  for (const id of Object.values(clusterIds)) {
    const exist = await db.distributionParams.findFirst({ where: { clusterId: id, effectiveFrom } });
    if (!exist) {
      await db.distributionParams.create({
        data: { clusterId: id, collectivePct: 4000, contributorPct: 3000, operatorPct: 3000, fundPct: 1000, publicityDays: 7, effectiveFrom },
      });
    }
  }

  // 授权协议 v1、关于、隐私
  await db.agreementVersion.upsert({
    where: { version: AGREEMENT_V1.version },
    create: { version: AGREEMENT_V1.version, title: AGREEMENT_V1.title, contentMarkdown: AGREEMENT_V1.content, effectiveAt: parseShanghaiDate(AGREEMENT_V1.effectiveAt)! },
    update: {},
  });
  await db.siteContent.upsert({ where: { key: "about" }, create: { key: "about", title: "关于与声明", contentMarkdown: ABOUT_MD }, update: {} });
  await db.siteContent.upsert({ where: { key: "privacy" }, create: { key: "privacy", title: "隐私政策", contentMarkdown: PRIVACY_MD }, update: {} });

  // 历史台账：8 条已绑定（保留原编号，isLegacy = true）
  const importer = await systemUser(db, "importer", "系统导入");
  const designer = await systemUser(db, "legacy-designer", "高校设计团队（历史台账）");
  const confirmedAt = parseShanghaiDate(LEGACY_CONFIRMED_AT)!;
  const profiles = new Map<string, string>();
  const profileFor = async (name: string, unitSlug: string) => {
    const key = `${unitSlug}:${name}`;
    if (profiles.has(key)) return profiles.get(key)!;
    const u = await systemUser(db, `contributor:${key}`, name);
    if (!u.unitId) await db.user.update({ where: { id: u.id }, data: { unitId: unitIds[unitSlug] } });
    profiles.set(key, u.id);
    return u.id;
  };
  const agreement = await db.agreementVersion.findUniqueOrThrow({ where: { version: AGREEMENT_V1.version } });

  let created = 0;
  for (const l of LEGACY) {
    const exist = await db.binding.findUnique({ where: { code: l.code } });
    if (exist) continue;
    const unitId = unitIds[l.unit];
    const contributorId = await profileFor(l.contributorName, l.unit);
    await db.$transaction(async (t) => {
      const m = await t.material.create({
        data: {
          code: `M-LEGACY-${l.code.slice(3)}`,
          legacyKey: l.code,
          unitId,
          type: l.materialType,
          title: l.materialTitle,
          description: `${l.materialTitle}（历史台账导入，详细描述待补）`,
          sourceNote: "历史台账（支撑材料表 7-1）",
          licenseLevel: l.level,
          attribution: "real",
          status: "in_library",
          submittedById: importer.id,
          submittedAt: confirmedAt,
          lockedAt: confirmedAt,
          agreementVersionId: agreement.id,
          agreedAt: confirmedAt,
          isLegacy: true,
          contributors: { create: [{ userId: contributorId, sharePercent: 10000 }] },
        },
      });
      const e = await t.element.create({
        data: {
          title: l.elementTitle,
          kind: l.elementKind,
          description: `${l.elementTitle}（历史台账导入；设计图、外链待补）`,
          designerId: designer.id,
          intendedLevel: l.level,
          status: "bound",
          isLegacy: true,
          sources: { create: [{ materialId: m.id }] },
        },
      });
      await t.binding.create({
        data: {
          code: l.code,
          elementId: e.id,
          isCrossUnit: false,
          authMethod: l.authMethod,
          evidenceNote: l.evidenceNote,
          contentHash: computeContentHash([], { code: l.code, title: l.elementTitle, externalUrl: null }),
          status: "active",
          requestedById: designer.id,
          requestedAt: confirmedAt,
          confirmedAt,
          isLegacy: true,
          shares: { create: [{ unitId, sharePercent: 10000 }] },
        },
      });
    });
    created++;
  }
  // 新编号从 BD-009 起（BR-303）
  await ensureCounterAtLeast(db, "binding", 8);
  log(`历史台账已绑定条目：新增 ${created} 条（共 ${LEGACY.length} 条）`);

  // 待绑定 6 条 → draft 素材
  let pendingCreated = 0;
  for (const p of PENDING) {
    const exist = await db.material.findUnique({ where: { legacyKey: p.key } });
    if (exist) continue;
    const unitId = unitIds[p.unit];
    const contributors = p.isPublicSymbol
      ? (p.communityUnits ?? [p.unit]).map((u, i, arr) => ({
          communityUnitId: unitIds[u],
          sharePercent: Math.floor(10000 / arr.length) + (i < 10000 % arr.length ? 1 : 0),
        }))
      : [{ userId: await profileFor(p.contributorName!, p.unit), sharePercent: 10000 }];
    await db.material.create({
      data: {
        legacyKey: p.key,
        unitId,
        type: p.type,
        title: p.title,
        description: `拟绑定元素：${p.elementPlan}（历史台账表 7-2 导入，详细描述待补）`,
        sourceNote: "待绑定台账（支撑材料表 7-2）",
        isPublicSymbol: p.isPublicSymbol,
        license: p.isPublicSymbol ? "CC_BY_SA" : "authorized",
        licenseLevel: p.isPublicSymbol ? "L3" : "L2",
        status: "draft",
        submittedById: importer.id,
        prerequisiteNote: p.prerequisite,
        isLegacy: true,
        contributors: { create: contributors },
      },
    });
    pendingCreated++;
  }
  log(`待绑定素材：新增 ${pendingCreated} 条（共 ${PENDING.length} 条）`);
  return { clusterIds, unitIds };
}

// ───────── 演示数据（仅 DEMO_MODE=true） ─────────

const DEMO_ACCOUNTS = [
  { phone: "13800000001", realName: "演示管理员", role: "admin" as const },
  { phone: "13800000002", realName: "镇文化站·审核员", role: "town_reviewer" as const, cluster: "jingtou" },
  { phone: "13800000003", realName: "鸿海灵创·运营专员", role: "operator" as const, cluster: "jingtou" },
  { phone: "13800000004", realName: "高校设计团队·设计师", role: "designer" as const },
  { phone: "13800000005", realName: "楼下村数字文化官", role: "village_admin" as const, unit: "louxia" },
  { phone: "13800000006", realName: "湖洋村数字文化官", role: "village_admin" as const, unit: "huyang" },
  { phone: "13800000007", realName: "楼下村种植户·演示", role: "contributor" as const, unit: "louxia" },
];

export const DEMO_REVENUE_DESC = "“迳头三包”礼盒形象授权（演示数据，取自支撑材料表 7-10 示例）";

/** 生成中性占位图（只含英文 / 数字，避免依赖中文字体） */
export async function placeholderPng(label: string, color = "#8A8F98", w = 1200, h = 900) {
  const sharp = (await import("sharp")).default;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <rect width="100%" height="100%" fill="#EEF0F2"/>
    <rect x="${w * 0.08}" y="${h * 0.08}" width="${w * 0.84}" height="${h * 0.84}" fill="none" stroke="${color}" stroke-width="6" stroke-dasharray="24 16"/>
    <circle cx="${w / 2}" cy="${h * 0.42}" r="${Math.min(w, h) * 0.14}" fill="${color}" opacity="0.35"/>
    <text x="50%" y="${h * 0.72}" font-family="DejaVu Sans, Arial, sans-serif" font-size="${Math.round(h * 0.07)}" fill="#4A4F57" text-anchor="middle">${label}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export async function seedDemo(db: PrismaClient, ids: { clusterIds: Record<string, string>; unitIds: Record<string, string> }, log: Log = console.log) {
  for (const a of DEMO_ACCOUNTS) {
    const unitId = "unit" in a && a.unit ? ids.unitIds[a.unit] : null;
    const clusterId = "cluster" in a && a.cluster ? ids.clusterIds[a.cluster] : unitId ? (await db.unit.findUniqueOrThrow({ where: { id: unitId } })).clusterId : null;
    const user = await db.user.upsert({
      where: { phone: a.phone },
      create: { phone: a.phone, realName: a.realName, unitId: a.role === "contributor" ? unitId : (unitId ?? null), status: "active" },
      update: {},
    });
    const roles = a.role === "contributor" ? ["contributor" as const] : [a.role];
    for (const role of roles) {
      const exist = await db.roleAssignment.findFirst({ where: { userId: user.id, role } });
      if (!exist) await db.roleAssignment.create({ data: { userId: user.id, role, unitId: role === "village_admin" ? unitId : null, clusterId } });
    }
  }
  log(`演示账号 ${DEMO_ACCOUNTS.length} 个（验证码 123456）`);

  // 演示收益：2026Q4、迳头镇、文化品牌与形象授权 100,000.00 元，关联 BD-005、BD-006；直接成本 20,000.00 元
  const exist = await db.revenue.findFirst({ where: { description: DEMO_REVENUE_DESC, deletedAt: null } });
  if (!exist) {
    const operator = await db.user.findUniqueOrThrow({ where: { phone: "13800000003" } });
    const b5 = await db.binding.findUniqueOrThrow({ where: { code: "BD-005" } });
    const b6 = await db.binding.findUniqueOrThrow({ where: { code: "BD-006" } });
    const ev1 = await storeBuffer(db, await placeholderPng("DEMO EVIDENCE · REVENUE"), "demo-revenue-evidence.png", { uploadedById: operator.id });
    const ev2 = await storeBuffer(db, await placeholderPng("DEMO EVIDENCE · COST"), "demo-cost-evidence.png", { uploadedById: operator.id });
    const { nextRevenueCode } = await import("../codes");
    const occurredAt = parseShanghaiDate("2026-11-15")!;
    const r = await db.revenue.create({
      data: {
        code: await nextRevenueCode(db),
        clusterId: ids.clusterIds.jingtou,
        period: "2026Q4",
        category: "license",
        amountCents: 10_000_000,
        occurredAt,
        description: DEMO_REVENUE_DESC,
        evidenceFileIds: [ev1.id],
        recordedById: operator.id,
        bindings: { create: [{ bindingId: b5.id }, { bindingId: b6.id }] },
      },
    });
    await db.file.update({ where: { id: ev1.id }, data: { ownerType: "revenue", ownerId: r.id, purpose: "evidence" } });
    const c = await db.cost.create({
      data: {
        clusterId: ids.clusterIds.jingtou,
        period: "2026Q4",
        category: "content",
        amountCents: 2_000_000,
        occurredAt,
        description: "礼盒形象授权直接成本（演示数据）",
        revenueId: r.id,
        evidenceFileIds: [ev2.id],
        recordedById: operator.id,
      },
    });
    await db.file.update({ where: { id: ev2.id }, data: { ownerType: "cost", ownerId: c.id, purpose: "evidence" } });
    log("演示收益 100,000.00 元、直接成本 20,000.00 元已写入（2026Q4）");
  }
}

export async function runSeed(db: PrismaClient, opts: { demo?: boolean; log?: Log } = {}) {
  const log = opts.log ?? console.log;
  const ids = await seedBase(db, log);
  if (opts.demo ?? process.env.DEMO_MODE === "true") await seedDemo(db, ids, log);
  return ids;
}
