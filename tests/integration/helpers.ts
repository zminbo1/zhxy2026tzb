import { prisma } from "@/server/db";
import { loadActor, type Actor } from "@/server/auth/actor";
import { runSeed } from "@/server/seed";
import { AppError } from "@/server/errors";

export async function resetDb() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await runSeed(prisma, { demo: true, log: () => {} });
}

export async function actorByPhone(phone: string): Promise<Actor> {
  const u = await prisma.user.findUniqueOrThrow({ where: { phone } });
  return (await loadActor(u.id))!;
}

export const PHONES = {
  admin: "13800000001",
  reviewer: "13800000002",
  operator: "13800000003",
  designer: "13800000004",
  louxiaAdmin: "13800000005",
  huyangAdmin: "13800000006",
  contributor: "13800000007",
};

export async function expectAppError(p: Promise<unknown>, status: number, code?: string) {
  try {
    await p;
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    if (e.status !== status || (code && e.code !== code)) {
      throw new Error(`期望 ${status} ${code ?? ""}，实际 ${e.status} ${e.code}：${e.message}`);
    }
    return e;
  }
  throw new Error(`期望抛出 ${status} ${code ?? ""}，但调用成功`);
}

export async function unitId(slug: string) {
  return (await prisma.unit.findUniqueOrThrow({ where: { slug } })).id;
}
