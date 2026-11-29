import type { Metadata } from "next";
import { getSiteContent } from "@/server/services/public";
import { MarkdownPage } from "@/components/markdown-page";
import { LEGAL_NOTICE } from "@/lib/labels";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "关于与声明" };

export default async function About() {
  const c = await getSiteContent("about");
  return (
    <MarkdownPage
      title={c?.title ?? "关于与声明"}
      md={c?.contentMarkdown ?? ""}
      extra={<p className="mt-3 rounded-lg bg-[#fff4e0] px-4 py-3 font-medium text-[#7a4a00]">设计确权编号不是版权或商标登记。{LEGAL_NOTICE}</p>}
    />
  );
}
