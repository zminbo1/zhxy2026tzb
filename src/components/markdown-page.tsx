import { renderMarkdown } from "@/lib/markdown";

export function MarkdownPage({ title, md, extra }: { title: string; md: string; extra?: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-bold">{title}</h1>
      {extra}
      <article className="prose-zh mt-4 rounded-xl border border-line bg-white p-5 sm:p-8" dangerouslySetInnerHTML={{ __html: renderMarkdown(md) }} />
    </main>
  );
}
