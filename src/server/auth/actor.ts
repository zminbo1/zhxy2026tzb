import type { Role } from "@prisma/client";
import { prisma, type Db } from "../db";
import { forbidden, unauthorized } from "../errors";

export interface RoleGrant {
  role: Role;
  unitId: string | null;
  clusterId: string | null;
}

/** 当前操作人（后端每个入口都基于它做“角色 + 所属单元”两层校验，SRS 2.2） */
export interface Actor {
  id: string;
  phone: string | null;
  realName: string;
  alias: string | null;
  unitId: string | null;
  largeFont: boolean;
  roles: RoleGrant[];
  ip?: string | null;
}

export async function loadActor(userId: string, db: Db = prisma): Promise<Actor | null> {
  const u = await db.user.findUnique({ where: { id: userId }, include: { roles: true } });
  if (!u || u.status === "disabled") return null;
  return {
    id: u.id,
    phone: u.phone,
    realName: u.realName,
    alias: u.alias,
    unitId: u.unitId,
    largeFont: u.largeFont,
    roles: u.roles.map((r) => ({ role: r.role, unitId: r.unitId, clusterId: r.clusterId })),
  };
}

export function hasRole(a: Actor | null | undefined, ...roles: Role[]): boolean {
  return !!a && a.roles.some((r) => roles.includes(r.role));
}

export function requireActor(a: Actor | null | undefined): Actor {
  if (!a) throw unauthorized();
  return a;
}

export function requireRole(a: Actor | null | undefined, ...roles: Role[]): Actor {
  const actor = requireActor(a);
  if (!hasRole(actor, ...roles)) throw forbidden();
  return actor;
}

/** 村级管理员管辖的单元 */
export function villageAdminUnits(a: Actor): string[] {
  return a.roles.filter((r) => r.role === "village_admin" && r.unitId).map((r) => r.unitId!) as string[];
}

export function isVillageAdminOf(a: Actor, unitId: string): boolean {
  return villageAdminUnits(a).includes(unitId);
}

/**
 * 镇级审核员 / 运营专员的片区范围：clusterId 为空表示不限片区。
 * 返回 "all" 或片区 id 数组；没有该角色返回 []。
 */
export function clusterScope(a: Actor, role: Role): "all" | string[] {
  const grants = a.roles.filter((r) => r.role === role);
  if (grants.length === 0) return [];
  if (grants.some((g) => !g.clusterId)) return "all";
  return grants.map((g) => g.clusterId!) as string[];
}

export function inClusterScope(a: Actor, role: Role, clusterId: string): boolean {
  const s = clusterScope(a, role);
  return s === "all" || s.includes(clusterId);
}

export function requireClusterRole(a: Actor | null | undefined, role: Role, clusterId: string): Actor {
  const actor = requireRole(a, role);
  if (!inClusterScope(actor, role, clusterId)) throw forbidden("不在您负责的片区范围内");
  return actor;
}

/** Prisma where 片段：按片区范围过滤 */
export function clusterFilter(a: Actor, role: Role): { in: string[] } | undefined {
  const s = clusterScope(a, role);
  return s === "all" ? undefined : { in: s };
}

export function isAdmin(a: Actor | null | undefined) {
  return hasRole(a, "admin");
}
