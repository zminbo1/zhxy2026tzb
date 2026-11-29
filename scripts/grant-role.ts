// 给某个手机号分配角色（正式环境创建第一个管理员用）
// 用法：npx tsx scripts/grant-role.ts 13900000000 admin [姓名] [单元slug或片区slug]
//   角色：admin / town_reviewer / operator / designer / village_admin / contributor
//   village_admin 须带单元 slug（如 louxia）；town_reviewer / operator 可带片区 slug（如 jingtou），不带则不限片区
import { PrismaClient, type Role } from "@prisma/client";

const ROLES = ["admin", "town_reviewer", "operator", "designer", "village_admin", "contributor"];
const [phone, role, name, scope] = process.argv.slice(2);
if (!/^1\d{10}$/.test(phone ?? "") || !ROLES.includes(role ?? "")) {
  console.error("用法：npx tsx scripts/grant-role.ts <手机号> <角色> [姓名] [单元或片区 slug]");
  process.exit(1);
}

const prisma = new PrismaClient();
(async () => {
  let unitId: string | null = null;
  let clusterId: string | null = null;
  if (role === "village_admin") {
    const u = await prisma.unit.findUnique({ where: { slug: scope ?? "" } });
    if (!u) throw new Error("村级管理员须指定存在的单元 slug，如 louxia");
    unitId = u.id;
    clusterId = u.clusterId;
  } else if (scope && (role === "town_reviewer" || role === "operator")) {
    const c = await prisma.cluster.findUnique({ where: { slug: scope } });
    if (!c) throw new Error(`片区 ${scope} 不存在`);
    clusterId = c.id;
  }
  const user = await prisma.user.upsert({
    where: { phone },
    create: { phone, realName: name ?? "", status: "active", unitId: role === "village_admin" ? unitId : null },
    update: name ? { realName: name } : {},
  });
  const exist = await prisma.roleAssignment.findFirst({ where: { userId: user.id, role: role as Role, unitId, clusterId } });
  if (!exist) await prisma.roleAssignment.create({ data: { userId: user.id, role: role as Role, unitId, clusterId } });
  await prisma.auditLog.create({ data: { actorId: null, action: "role.grant_cli", entityType: "User", entityId: user.id, afterJson: { role, unitId, clusterId } } });
  console.log(`已为 ${phone.slice(0, 3)}****${phone.slice(-4)} 分配角色 ${role}`);
})()
  .catch((e) => {
    console.error(e.message ?? e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
