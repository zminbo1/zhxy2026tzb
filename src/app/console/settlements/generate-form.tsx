"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Button, Card, Field, Notice, Select } from "@/components/ui";

export function GenerateForm({ clusters, periods }: { clusters: { id: string; name: string }[]; periods: string[] }) {
  const [clusterId, setClusterId] = useState(clusters[0]?.id ?? "");
  const [period, setPeriod] = useState(periods[0]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <Card>
      <h2 className="mb-3 text-lg font-bold">生成结算单</h2>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-40"><Field label="片区" htmlFor="gc"><Select id="gc" value={clusterId} onChange={(e) => setClusterId(e.target.value)}>{clusters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field></div>
        <div className="min-w-40"><Field label="季度" htmlFor="gp"><Select id="gp" value={period} onChange={(e) => setPeriod(e.target.value)}>{periods.map((p) => <option key={p} value={p}>{p}</option>)}</Select></Field></div>
        <div className="mb-4"><Button disabled={busy} onClick={async () => {
          setBusy(true); setErr(null);
          try { const s = await api<{ id: string }>("/settlements/generate", { body: { clusterId, period } }); router.push(`/console/settlements/${s.id}`); }
          catch (e) { setErr(errText(e)); setBusy(false); }
        }}>{busy ? "计算中…" : "一键生成（草稿）"}</Button></div>
      </div>
      <p className="text-sm text-muted">草稿可以反复重新生成；出单后金额锁定，如需修改只能作废后生成新版本。</p>
      {err && <Notice tone="red" className="mt-3">{err}</Notice>}
    </Card>
  );
}
