"use client";
import { useState } from "react";
import { api, errText } from "@/lib/api-client";
import { Button, Card, Field, Input, Notice, Textarea } from "@/components/ui";

export function ContentEditor({ k, title, content }: { k: string; title: string; content: string }) {
  const [t, setT] = useState(title);
  const [c, setC] = useState(content);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <Card className="mb-5">
      <Field label="标题" htmlFor={`t-${k}`}><Input id={`t-${k}`} value={t} onChange={(e) => setT(e.target.value)} /></Field>
      <Field label="内容（Markdown）" htmlFor={`c-${k}`}><Textarea id={`c-${k}`} rows={14} className="font-mono text-sm" value={c} onChange={(e) => setC(e.target.value)} /></Field>
      {msg && <Notice tone={msg.ok ? "green" : "red"} className="mb-3">{msg.text}</Notice>}
      <div className="flex gap-2">
        <Button onClick={async () => { try { await api(`/admin/site-content/${k}`, { method: "PUT", body: { title: t, contentMarkdown: c } }); setMsg({ ok: true, text: "已保存" }); } catch (e) { setMsg({ ok: false, text: errText(e) }); } }}>保存</Button>
        <a href={k === "about" ? "/about" : "/privacy"} target="_blank" className="inline-flex min-h-11 items-center rounded-lg border border-line px-4 no-underline">预览页面</a>
      </div>
    </Card>
  );
}
