import { getActor } from "@/server/http";
import { hasRole } from "@/server/auth/actor";
import { prisma } from "@/server/db";
import { Card, Notice, PageHeader } from "@/components/ui";
import { ImportButton } from "./import-button";

export default async function AdminImport() {
  const a = (await getActor())!;
  if (!hasRole(a, "admin")) return <Notice tone="red">仅平台管理员可访问</Notice>;
  const [legacy, pending, units] = await Promise.all([
    prisma.binding.count({ where: { isLegacy: true } }),
    prisma.material.count({ where: { isLegacy: true, status: "draft" } }),
    prisma.unit.count(),
  ]);
  return (
    <div className="max-w-3xl">
      <PageHeader title="数据导入" desc="导入片区、十村档案、字典、分配参数、授权协议，以及支撑材料表 7-1（8 条已绑定，保留原编号 BD-001 至 BD-008）和表 7-2（6 条待绑定）。可重复执行，不会产生重复数据。" />
      <Card>
        <p>当前：单元 {units} 个；历史已绑定 {legacy} 条；待绑定草稿 {pending} 条。</p>
        <div className="mt-3"><ImportButton /></div>
        <p className="mt-3 text-sm text-muted">也可以在服务器上执行命令行种子脚本：<code className="rounded bg-paper px-1">npm run db:seed</code>（Docker 部署见 README）。演示账号与演示收益只在 DEMO_MODE=true 时由命令行脚本写入。</p>
      </Card>
    </div>
  );
}
