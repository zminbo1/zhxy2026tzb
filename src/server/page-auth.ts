import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { getActor } from "./http";
import { hasRole, type Actor } from "./auth/actor";

/** 页面级登录与角色校验（真正的权限仍在服务层逐个接口校验） */
export async function pageActor(next: string, opts: { roles?: Role[]; allowIncomplete?: boolean } = {}): Promise<Actor> {
  const a = await getActor();
  if (!a) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!opts.allowIncomplete && (!a.realName || (!a.unitId && a.roles.every((r) => r.role === "contributor")))) {
    redirect(`/me/profile?next=${encodeURIComponent(next)}`);
  }
  if (opts.roles && !hasRole(a, ...opts.roles)) redirect("/me?denied=1");
  return a;
}
