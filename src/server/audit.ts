import type { Db } from "./db";
import type { Prisma } from "@prisma/client";

export interface AuditInput {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
}

const toJson = (v: unknown) =>
  v === undefined ? undefined : (JSON.parse(JSON.stringify(v ?? null)) as Prisma.InputJsonValue);

/** 写审计日志（只增不改；数据库触发器禁止 UPDATE / DELETE） */
export async function audit(db: Db, a: AuditInput) {
  await db.auditLog.create({
    data: {
      actorId: a.actorId,
      action: a.action,
      entityType: a.entityType,
      entityId: a.entityId,
      beforeJson: toJson(a.before),
      afterJson: toJson(a.after),
      ip: a.ip ?? null,
    },
  });
}
