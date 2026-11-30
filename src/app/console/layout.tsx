import Link from "next/link";
import { redirect } from "next/navigation";
import { getActor } from "@/server/http";
import { hasRole } from "@/server/auth/actor";
import { ROLES, label } from "@/lib/labels";
import { menuCounts, taskPipeline } from "@/server/services/tasks";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

type Item = { href: string; label: string };

/** 菜单按角色出现（PRD 5.3） */
function menus(a: NonNullable<Awaited<ReturnType<typeof getActor>>>): { title: string; items: Item[] }[] {
  const out: { title: string; items: Item[] }[] = [{ title: "", items: [{ href: "/console", label: "任务流水线" }] }];
  if (hasRole(a, "village_admin"))
    out.push({
      title: label(ROLES, "village_admin"),
      items: [
        { href: "/console/materials?status=submitted", label: "待初审" },
        { href: "/console/materials/new?mode=proxy", label: "代录入" },
        { href: "/console/materials?scope=village", label: "本村素材" },
        { href: "/console/bindings?scope=village", label: "本村元素" },
        { href: "/console/settlements", label: "本村收益" },
        { href: "/console/materials/new?mode=public", label: "登记公共文化符号" },
      ],
    });
  if (hasRole(a, "designer"))
    out.push({
      title: label(ROLES, "designer"),
      items: [
        { href: "/console/materials?status=in_library", label: "素材广场" },
        { href: "/console/elements", label: "我的元素" },
        { href: "/console/bindings?mine=1", label: "我的绑定申请" },
      ],
    });
  if (hasRole(a, "town_reviewer"))
    out.push({
      title: label(ROLES, "town_reviewer"),
      items: [
        { href: "/console/materials?status=village_approved", label: "待终审" },
        { href: "/console/bindings?status=pending", label: "待确认绑定" },
        { href: "/console/bindings", label: "确权台账" },
        { href: "/console/materials", label: "素材库检索" },
        { href: "/console/materials/new?mode=public", label: "公共文化符号" },
        { href: "/console/settlements", label: "结算单确认" },
        { href: "/console/audit-logs", label: "审计日志" },
      ],
    });
  if (hasRole(a, "operator"))
    out.push({
      title: label(ROLES, "operator"),
      items: [
        { href: "/console/usages", label: "使用登记" },
        { href: "/console/revenues", label: "收益" },
        { href: "/console/costs", label: "成本" },
        { href: "/console/settlements", label: "结算单" },
        { href: "/console/objections", label: "异议处理" },
        { href: "/console/bindings", label: "确权台账" },
      ],
    });
  if (hasRole(a, "admin"))
    out.push({
      title: label(ROLES, "admin"),
      items: [
        { href: "/console/admin/units", label: "片区与单元" },
        { href: "/console/admin/users", label: "账号与角色" },
        { href: "/console/admin/params", label: "分配参数" },
        { href: "/console/admin/content", label: "页面内容" },
        { href: "/console/admin/import", label: "数据导入" },
        { href: "/console/audit-logs", label: "审计日志" },
        { href: "/console/materials", label: "素材库" },
        { href: "/console/bindings", label: "确权台账" },
        { href: "/console/settlements", label: "结算单" },
      ],
    });
  return out;
}

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const a = await getActor();
  if (!a) redirect("/login?next=/console");
  if (!hasRole(a, "village_admin", "designer", "town_reviewer", "operator", "admin")) redirect("/me");
  const groups = menus(a);
  const counts = menuCounts(await taskPipeline(a));
  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-4 py-4 lg:flex-row lg:gap-8 lg:px-8 lg:py-6">
      <aside className="no-print lg:w-60 lg:shrink-0">
        <details className="rounded-2xl bg-card ring-1 ring-line lg:hidden">
          <summary className="min-h-11 cursor-pointer px-4 py-3 font-medium">工作台菜单</summary>
          <Nav groups={groups} counts={counts} />
        </details>
        <div className="sticky top-20 hidden overflow-hidden rounded-2xl bg-card ring-1 ring-line lg:block">
          <div className="bg-ink px-4 py-4 text-paper">
            <div className="text-xs tracking-widest text-[#bfb6a3]">工作台</div>
            <div className="font-display text-lg font-black">{a.realName}</div>
            <div className="text-sm text-[#d9d0bd]">{a.roles.map((r) => label(ROLES, r.role)).join("、")}</div>
          </div>
          <Nav groups={groups} counts={counts} />
        </div>
      </aside>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}

function Nav({ groups, counts }: { groups: { title: string; items: Item[] }[]; counts: Record<string, number> }) {
  return (
    <nav className="p-2" aria-label="工作台菜单">
      {groups.map((g, i) => (
        <div key={i} className="mb-2">
          {g.title && <div className="px-3 pt-2 pb-1 text-xs font-bold tracking-wide text-muted">{g.title}</div>}
          {g.items.map((it) => (
            <Link key={it.href + it.label} href={it.href} className="flex min-h-10 items-center justify-between rounded-lg px-3 py-2 no-underline hover:bg-paper">
              <span>{it.label}</span>
              {!!counts[it.href] && <span className="tabular rounded-full bg-seal px-2 text-sm font-bold text-white">{counts[it.href]}</span>}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
