// 仅用于本地测试库：清空数据后重新导入种子（拒绝作用于名称不以 _e2e / _test 结尾的数据库）
import { PrismaClient } from "@prisma/client";
import { runSeed } from "../src/server/seed";

const url = process.env.DATABASE_URL ?? "";
const dbName = new URL(url).pathname.replace(/^\//, "");
if (!/_(e2e|test)$/.test(dbName)) {
  console.error(`拒绝执行：${dbName} 不是测试库（名称须以 _e2e 或 _test 结尾）`);
  process.exit(1);
}

const prisma = new PrismaClient();
(async () => {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length) await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await runSeed(prisma, { demo: true, log: () => {} });
  console.log(`测试库 ${dbName} 已重置并导入种子数据`);
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
