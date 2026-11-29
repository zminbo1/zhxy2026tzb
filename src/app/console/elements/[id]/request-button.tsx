"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Button, Notice } from "@/components/ui";

export function RequestBindingButton({ id, disabled }: { id: string; disabled?: boolean }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <>
      <Button disabled={disabled || busy} onClick={async () => {
        setBusy(true); setErr(null);
        try { await api(`/elements/${id}/binding-request`, { method: "POST" }); router.refresh(); }
        catch (e) { setErr(errText(e)); setBusy(false); }
      }}>发起绑定</Button>
      {err && <Notice tone="red" className="mt-2">{err}</Notice>}
    </>
  );
}
