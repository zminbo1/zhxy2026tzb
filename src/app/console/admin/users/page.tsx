import { getActor } from "@/server/http";
import { hasRole } from "@/server/auth/actor";
import { prisma } from "@/server/db";
import { searchUsers } from "@/server/services/admin";
import { Button, Input, Notice, PageHeader, Pager } from "@/components/ui";
import { maskPhone } from "@/lib/format";
import { UserRow } from "./user-row";

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const a = (await getActor())!;
  if (!hasRole(a, "admin")) return <Notice tone="red">仅平台管理员可访问</Notice>;
  const sp = await searchParams;
  const page = parseInt(sp.page ?? "1", 10) || 1;
  const r = await searchUsers(a, sp.q ?? "", page, 20);
  const units = await prisma.unit.findMany({ orderBy: { sortOrder: "asc" } });
  const clusters = await prisma.cluster.findMany({ orderBy: { sortOrder: "asc" } });
  return (
    <div className="max-w-5xl">
      <PageHeader title="账号与角色" desc="一人可有多个角色；村级管理员须指定单元；镇级审核员 / 运营专员可指定片区（不指定则不限片区）。手机号脱敏显示，查看完整号码会写审计日志。" />
      <form method="get" className="mb-4 flex gap-2"><Input name="q" defaultValue={sp.q ?? ""} placeholder="姓名 / 手机号" aria-label="搜索" className="max-w-xs" /><Button type="submit">搜索</Button></form>
      <div className="space-y-2">
        {r.items.map((u) => (
          <UserRow
            key={u.id}
            self={u.id === a.id}
            u={{ id: u.id, realName: u.realName, phone: maskPhone(u.phone), status: u.status, unitName: u.unit?.name ?? null, roles: u.roles.map((x) => ({ id: x.id, role: x.role, unitName: x.unit?.name ?? null, clusterName: x.cluster?.name ?? null })) }}
            units={units.map((x) => ({ id: x.id, name: x.name }))}
            clusters={clusters.map((x) => ({ id: x.id, name: x.name }))}
          />
        ))}
      </div>
      <Pager page={r.page} pageSize={r.pageSize} total={r.total} href={(p) => `/console/admin/users?page=${p}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`} />
    </div>
  );
}
