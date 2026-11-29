import { pageActor } from "@/server/page-auth";
import { prisma } from "@/server/db";
import { hasRole } from "@/server/auth/actor";
import { myEarnings } from "@/server/services/settlements";
import { Card, LinkButton, Notice, PageHeader, Stat } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { ROLES, label } from "@/lib/labels";
import { DeactivateButton } from "./deactivate-button";

export default async function MeHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const a = await pageActor("/me");
  const denied = (await searchParams).denied;
  const [materials, inLib, earnings, unread, unit] = await Promise.all([
    prisma.material.count({ where: { OR: [{ submittedById: a.id }, { contributors: { some: { userId: a.id } } }] } }),
    prisma.material.count({ where: { status: "in_library", contributors: { some: { userId: a.id } } } }),
    myEarnings(a),
    prisma.notification.count({ where: { userId: a.id, readAt: null } }),
    a.unitId ? prisma.unit.findUnique({ where: { id: a.unitId } }) : null,
  ]);
  const due = earnings.groups.reduce((s, g) => s + g.dueCents, 0);
  const paid = earnings.groups.reduce((s, g) => s + g.paidCents, 0);
  return (
    <main>
      {denied && <Notice tone="red" className="mb-4">您没有访问该页面的权限。</Notice>}
      <PageHeader
        title={`您好，${a.realName}`}
        desc={<>{unit?.name ?? ""} · {a.roles.map((r) => label(ROLES, r.role)).join("、")}</>}
        actions={hasRole(a, "village_admin", "designer", "town_reviewer", "operator", "admin") ? <LinkButton href="/console">进入工作台</LinkButton> : undefined}
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="我的素材" value={materials} />
        <Stat label="已入库" value={inLib} />
        <Stat label="累计应得" value={formatMoney(due)} />
        <Stat label="已付" value={formatMoney(paid)} sub={unread ? `${unread} 条未读消息` : undefined} />
      </div>
      <Card className="mt-5">
        <h2 className="text-lg font-bold">提交一份新素材</h2>
        <p className="mt-1 text-muted">故事、技艺、风物、影像、音频、文献都可以。拍照、录像、录音后直接上传，4 步完成。</p>
        <LinkButton href="/me/materials/new" className="mt-3 w-full text-lg sm:w-auto">提交素材</LinkButton>
      </Card>
      <Card className="mt-5">
        <h2 className="text-lg font-bold">账号</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          <LinkButton variant="secondary" href="/me/profile">修改姓名 / 化名</LinkButton>
          <DeactivateButton />
        </div>
      </Card>
    </main>
  );
}
