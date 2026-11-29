import { notFound } from "next/navigation";
import { getAgreement } from "@/server/services/public";
import { MarkdownPage } from "@/components/markdown-page";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Agreement({ params }: { params: Promise<{ version: string }> }) {
  const a = await getAgreement((await params).version);
  if (!a) notFound();
  return <MarkdownPage title={`《${a.title}》`} md={a.contentMarkdown} extra={<p className="mt-2 text-muted">版本 {a.version} · 生效日期 {formatDate(a.effectiveAt)}</p>} />;
}
