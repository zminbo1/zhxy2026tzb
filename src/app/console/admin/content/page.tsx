import { getActor } from "@/server/http";
import { hasRole } from "@/server/auth/actor";
import { prisma } from "@/server/db";
import { Notice, PageHeader } from "@/components/ui";
import { ContentEditor } from "./editor";

export default async function AdminContent() {
  const a = (await getActor())!;
  if (!hasRole(a, "admin")) return <Notice tone="red">仅平台管理员可访问</Notice>;
  const items = await prisma.siteContent.findMany({ where: { key: { in: ["about", "privacy"] } } });
  return (
    <div className="max-w-4xl">
      <PageHeader title="页面内容" desc="“关于与声明”“隐私政策”用 Markdown 编辑（不支持原始 HTML）。授权协议改版请发新版本（只增不改），见 README。" />
      {["about", "privacy"].map((k) => {
        const c = items.find((x) => x.key === k);
        return <ContentEditor key={k} k={k} title={c?.title ?? (k === "about" ? "关于与声明" : "隐私政策")} content={c?.contentMarkdown ?? ""} />;
      })}
    </div>
  );
}
