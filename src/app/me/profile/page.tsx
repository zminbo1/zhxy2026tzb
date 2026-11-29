import { pageActor } from "@/server/page-auth";
import { prisma } from "@/server/db";
import { ProfileForm } from "./profile-form";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Profile({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const a = await pageActor("/me/profile", { allowIncomplete: true });
  const next = (await searchParams).next;
  const units = await prisma.unit.findMany({ where: { enabled: true }, include: { cluster: true }, orderBy: [{ cluster: { sortOrder: "asc" } }, { sortOrder: "asc" }] });
  return (
    <main className="mx-auto max-w-md px-4 py-8">
      <PageHeader title="个人资料" desc="姓名用于素材署名（可选择化名或只写村名）；所属村落决定您能为哪个村提交素材。" />
      <div className="rounded-xl border border-line bg-white p-5">
        <ProfileForm
          initial={{ realName: a.realName, alias: a.alias ?? "", unitId: a.unitId ?? "" }}
          unitLocked={!!a.unitId}
          units={units.map((u) => ({ id: u.id, name: `${u.cluster.name} · ${u.name}` }))}
          next={next && next.startsWith("/") && !next.startsWith("//") ? next : "/me"}
        />
      </div>
    </main>
  );
}
