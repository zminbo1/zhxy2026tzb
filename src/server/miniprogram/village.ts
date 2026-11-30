/**
 * 村级工作台（小程序 SRS 4.3）：概览数字、本村贡献人搜索与补录手机号。一律限本村，后端校验。
 */
import { z } from "zod";
import { prisma } from "../db";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { audit } from "../audit";
import { requireRole, villageAdminUnits, type Actor } from "../auth/actor";
import { PUBLIC_STATUSES } from "../services/settlements";
import { maskPhone } from "./auth";

function adminUnit(a: Actor | null, unitId?: string | null) {
  const actor = requireRole(a, "village_admin");
  const units = villageAdminUnits(actor);
  const unit = unitId ?? units[0];
  if (!unit || !units.includes(unit)) throw forbidden("只能查看本村");
  return { actor, unitId: unit, units };
}

/** FR-MP-401：本村待初审数、草稿数、本村最近一期集体分配、最近公示 */
export async function villageSummary(a: Actor | null, unitId?: string | null) {
  const { actor, unitId: uid, units } = adminUnit(a, unitId);
  const unit = await prisma.unit.findUniqueOrThrow({ where: { id: uid } });
  const [pendingReview, reviewableByMe, drafts, returned, inLibrary] = await Promise.all([
    prisma.material.count({ where: { unitId: uid, status: "submitted" } }),
    prisma.material.count({ where: { unitId: uid, status: "submitted", submittedById: { not: actor.id } } }),
    prisma.material.count({ where: { unitId: uid, status: "draft", submittedById: actor.id } }),
    prisma.material.count({ where: { unitId: uid, status: "draft", lastReviewReason: { not: null } } }),
    prisma.material.count({ where: { unitId: uid, status: "in_library" } }),
  ]);
  const latest = await prisma.settlement.findFirst({
    where: { status: { in: PUBLIC_STATUSES }, lines: { some: { unitId: uid, payeeType: "collective" } } },
    orderBy: [{ period: "desc" }, { version: "desc" }],
  });
  let latestSettlement = null;
  if (latest) {
    const lines = await prisma.settlementLine.findMany({ where: { settlementId: latest.id, unitId: uid, payeeType: { in: ["collective", "fund"] } } });
    const collective = lines.filter((l) => l.payeeType === "collective").reduce((s, l) => s + l.amountCents, 0);
    const fund = lines.filter((l) => l.payeeType === "fund").reduce((s, l) => s + l.amountCents, 0);
    latestSettlement = {
      settlementId: latest.id,
      period: latest.period,
      status: latest.status,
      publicityEndsAt: latest.publicityEndsAt,
      // 村集体行为集体分配总额；基金行是其中提取的部分；实得 = 集体分配 − 基金（与结算引擎一致）
      collectiveCents: collective,
      fundCents: fund,
      netCents: collective - fund,
    };
  }
  const notice = await prisma.settlement.findFirst({ where: { status: { in: PUBLIC_STATUSES }, cluster: { units: { some: { id: uid } } } }, orderBy: { issuedAt: "desc" } });
  return {
    unitId: uid,
    unitName: unit.name,
    units,
    pendingReview,
    reviewableByMe,
    drafts,
    returned,
    inLibrary,
    latestSettlement,
    latestNotice: notice ? { id: notice.id, period: notice.period, issuedAt: notice.issuedAt, publicityEndsAt: notice.publicityEndsAt } : null,
  };
}

/** 代录入时搜索本村贡献人：只返回姓名和脱敏手机号 */
export async function searchContributors(a: Actor | null, f: { unitId?: string | null; q?: string | null }) {
  const { unitId } = adminUnit(a, f.unitId);
  const q = (f.q ?? "").trim();
  const users = await prisma.user.findMany({
    where: {
      unitId,
      status: { not: "disabled" },
      realName: { not: "" },
      ...(q ? { OR: [{ realName: { contains: q, mode: "insensitive" } }, { alias: { contains: q, mode: "insensitive" } }, { phone: { endsWith: q } }] } : {}),
    },
    select: { id: true, realName: true, alias: true, phone: true, status: true },
    orderBy: { realName: "asc" },
    take: 50,
  });
  return {
    items: users.map((u) => ({ id: u.id, realName: u.realName, alias: u.alias, phoneMasked: maskPhone(u.phone), hasPhone: !!u.phone, status: u.status })),
  };
}

export const contributorPhoneSchema = z.object({ phone: z.string().trim().regex(/^1\d{10}$/, "手机号格式不正确") });

/** 为无手机号的代录入档案补录手机号；本人之后用该号码登录即可看到自己的素材和收益 */
export async function setContributorPhone(a: Actor | null, userId: string, input: z.input<typeof contributorPhoneSchema>) {
  const actor = requireRole(a, "village_admin");
  const d = contributorPhoneSchema.parse(input);
  const u = await prisma.user.findUnique({ where: { id: userId } });
  if (!u || !u.unitId || !villageAdminUnits(actor).includes(u.unitId)) throw notFound("没有找到这位贡献人");
  if (u.status !== "profile") throw forbidden("已登录过的账号请本人修改");
  if (u.phone) throw conflict("PHONE_SET", "该贡献人已有手机号");
  if (await prisma.user.findUnique({ where: { phone: d.phone } })) throw badRequest("PHONE_EXISTS", "这个手机号已经有账号了");
  await prisma.user.update({ where: { id: userId }, data: { phone: d.phone } });
  await audit(prisma, { actorId: actor.id, action: "user.profile_add_phone", entityType: "User", entityId: userId, ip: actor.ip });
  return { id: u.id, realName: u.realName, phoneMasked: maskPhone(d.phone), hasPhone: true };
}
