"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Button, Notice } from "@/components/ui";

export function ImportButton() {
  const [logs, setLogs] = useState<string[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <>
      <Button disabled={busy} onClick={async () => { setBusy(true); setErr(null); try { const r = await api<{ logs: string[] }>("/admin/import", { method: "POST" }); setLogs(r.logs); router.refresh(); } catch (e) { setErr(errText(e)); } finally { setBusy(false); } }}>{busy ? "导入中…" : "导入 / 补齐种子数据"}</Button>
      {logs && <Notice tone="green" className="mt-3"><ul>{logs.map((l, i) => <li key={i}>{l}</li>)}</ul></Notice>}
      {err && <Notice tone="red" className="mt-3">{err}</Notice>}
    </>
  );
}
