"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Button, Notice, Textarea } from "./ui";

export function ObjectionForm({ settlementId, lineId, label = "提出异议" }: { settlementId: string; lineId?: string | null; label?: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const router = useRouter();
  if (ok) return <span className="text-sm text-brand-700">异议已提交，等待运营专员回复</span>;
  if (!open) return <Button type="button" variant="secondary" onClick={() => setOpen(true)}>{label}</Button>;
  return (
    <div className="mt-2 w-full">
      <Textarea rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder="请写明异议内容（不超过 500 字）" aria-label="异议内容" />
      {err && <Notice tone="red" className="mt-2">{err}</Notice>}
      <div className="mt-2 flex gap-2">
        <Button type="button" disabled={!text.trim()} onClick={async () => {
          try {
            await api(`/settlements/${settlementId}/objections`, { body: { lineId: lineId ?? null, content: text } });
            setOk(true);
            router.refresh();
          } catch (e) { setErr(errText(e)); }
        }}>提交异议</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>取消</Button>
      </div>
    </div>
  );
}
