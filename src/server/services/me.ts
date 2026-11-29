import { z } from "zod";
import { prisma } from "../db";
import { badRequest, notFound } from "../errors";
import { requireActor, type Actor } from "../auth/actor";
import { audit } from "../audit";
import { assertTextOk } from "../miniprogram/content-check";

export async function getMe(a: Actor | null) {
  if (!a) return null;
  const u = await prisma.user.findUnique({ where: { id: a.id }, include: { unit: true, roles: { include: { unit: true, cluster: true } } } });
  if (!u) return null;
  const unread = await prisma.notification.count({ where: { userId: a.id, readAt: null } });
  return {
    id: u.id,
    /** 本人可见完整手机号（小程序 SRS 6.3） */
    phone: u.phone,
    realName: u.realName,
    alias: u.alias,
    unitId: u.unitId,
    unitName: u.unit?.name ?? null,
    largeFont: u.largeFont,
    roles: u.roles.map((r) => ({ role: r.role, unitId: r.unitId, unitName: r.unit?.name ?? null, clusterId: r.clusterId, clusterName: r.cluster?.name ?? null })),
    unread,
    needsProfile: !u.realName || (u.roles.every((r) => r.role === "contributor") && !u.unitId),
  };
}

export const mePatchSchema = z.object({
  realName: z.string().trim().min(1, "姓名必填").max(30).optional(),
  alias: z.string().trim().max(30).nullable().optional(),
  unitId: z.string().optional(),
  largeFont: z.boolean().optional(),
});

export async function patchMe(a: Actor | null, input: z.input<typeof mePatchSchema>) {
  const actor = requireActor(a);
  const d = mePatchSchema.parse(input);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: actor.id } });
  // FR-MP-901：姓名和化名修改时做文字检测
  const changed = [d.realName && d.realName !== u.realName ? d.realName : "", d.alias && d.alias !== u.alias ? d.alias : ""].filter(Boolean).join("\n");
  if (changed) await assertTextOk({ userId: actor.id, text: changed, targetType: "user", targetId: actor.id });
  if (d.unitId !== undefined && d.unitId !== u.unitId) {
    // 首次选择所属单元后，再修改须联系管理员（避免借改村提交他村素材）
    if (u.unitId) throw badRequest("UNIT_LOCKED", "所属村落已设置，如需修改请联系管理员");
    const unit = await prisma.unit.findUnique({ where: { id: d.unitId } });
    if (!unit || !unit.enabled) throw badRequest("UNIT_INVALID", "单元不存在");
  }
  const updated = await prisma.user.update({
    where: { id: actor.id },
    data: { realName: d.realName, alias: d.alias, unitId: d.unitId, largeFont: d.largeFont },
  });
  if (d.realName || d.unitId) {
    await audit(prisma, { actorId: actor.id, action: "user.update_profile", entityType: "User", entityId: actor.id, before: { realName: u.realName, unitId: u.unitId }, after: { realName: updated.realName, unitId: updated.unitId }, ip: actor.ip });
  }
  return updated;
}

export async function listNotifications(a: Actor | null, page = 1, pageSize = 20) {
  const actor = requireActor(a);
  const where = { userId: actor.id };
  const [items, total, unread] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { ...where, readAt: null } }),
  ]);
  return { items, total, unread, page, pageSize };
}

export async function markRead(a: Actor | null, id: string | "all") {
  const actor = requireActor(a);
  if (id === "all") {
    await prisma.notification.updateMany({ where: { userId: actor.id, readAt: null }, data: { readAt: new Date() } });
    return;
  }
  const n = await prisma.notification.findUnique({ where: { id } });
  if (!n || n.userId !== actor.id) throw notFound();
  await prisma.notification.update({ where: { id }, data: { readAt: n.readAt ?? new Date() } });
}
