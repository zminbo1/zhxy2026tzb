import type { Db } from "./db";

/**
 * 并发安全的编号计数器（BR-303）：INSERT ... ON CONFLICT DO UPDATE 持有行锁，
 * 与业务写入处于同一事务，事务回滚时计数也回滚，提交后的编号永不重复。
 */
export async function nextCounter(db: Db, key: string, startAfter = 0): Promise<number> {
  const rows = await db.$queryRaw<{ value: number }[]>`
    INSERT INTO "CodeCounter" ("key", "value") VALUES (${key}, ${startAfter + 1})
    ON CONFLICT ("key") DO UPDATE SET "value" = "CodeCounter"."value" + 1
    RETURNING "value"`;
  return Number(rows[0].value);
}

/** 确保计数器不小于某值（导入历史台账后调用，保证新编号从 BD-009 起） */
export async function ensureCounterAtLeast(db: Db, key: string, min: number) {
  await db.$executeRaw`
    INSERT INTO "CodeCounter" ("key", "value") VALUES (${key}, ${min})
    ON CONFLICT ("key") DO UPDATE SET "value" = GREATEST("CodeCounter"."value", ${min})`;
}

export const bindingCode = (n: number) => `BD-${n.toString().padStart(3, "0")}`;
export const materialCode = (year: number, n: number) => `M-${year}-${n.toString().padStart(4, "0")}`;
export const revenueCode = (n: number) => `R-${n.toString().padStart(4, "0")}`;

export async function nextBindingCode(db: Db) {
  return bindingCode(await nextCounter(db, "binding", 8));
}
export async function nextMaterialCode(db: Db, year: number) {
  return materialCode(year, await nextCounter(db, `material:${year}`));
}
export async function nextRevenueCode(db: Db) {
  return revenueCode(await nextCounter(db, "revenue"));
}
