import { route } from "@/server/http";
import { notFound } from "@/server/errors";
import { getSiteContent } from "@/server/services/public";

/** 关于与声明、隐私政策（与网站同一份 Markdown） */
export const GET = route<{ key: string }>(async (_req, { params }) => {
  if (!["about", "privacy"].includes(params.key)) throw notFound();
  const c = await getSiteContent(params.key);
  if (!c) throw notFound();
  return { key: c.key, title: c.title, contentMarkdown: c.contentMarkdown, updatedAt: c.updatedAt };
});
