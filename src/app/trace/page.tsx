import { redirect } from "next/navigation";
import { TraceSearch } from "@/components/public/trace-search";
import { PageHeader } from "@/components/ui";

export default async function TraceIndex({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const code = (await searchParams).code?.trim();
  if (code) redirect(`/trace/${encodeURIComponent(code.toUpperCase())}`);
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <PageHeader title="溯源查询" desc="输入确权编号，查看设计元素的来源素材、所属村落和授权级别。" />
      <TraceSearch big />
    </main>
  );
}
