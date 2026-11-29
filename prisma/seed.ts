// 命令行种子脚本：npm run db:seed（可重复执行；DEMO_MODE=true 时同时写入演示账号与演示收益）
import { PrismaClient } from "@prisma/client";
import { runSeed } from "../src/server/seed";

const prisma = new PrismaClient();

runSeed(prisma)
  .then(() => console.log("种子数据导入完成"))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
