import type { Metadata } from "next";
import { getSiteContent } from "@/server/services/public";
import { MarkdownPage } from "@/components/markdown-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "隐私政策" };

export default async function Privacy() {
  const c = await getSiteContent("privacy");
  return <MarkdownPage title={c?.title ?? "隐私政策"} md={c?.contentMarkdown ?? ""} />;
}
