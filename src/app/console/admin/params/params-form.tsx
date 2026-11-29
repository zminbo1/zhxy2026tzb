"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Button, Card, Field, Input, Notice, Select } from "@/components/ui";

export function ParamsForm({ clusters }: { clusters: { id: string; name: string }[] }) {
  const [f, setF] = useState({ clusterId: clusters[0]?.id ?? "", collectivePct: "40", contributorPct: "30", operatorPct: "30", fundPct: "10", publicityDays: "7", effectiveFrom: "" });
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Card>
      <h2 className="mb-3 text-lg font-bold">新建参数版本</h2>
      <div className="grid grid-cols-2 gap-x-4 md:grid-cols-4">
        <Field label="片区" htmlFor="pc"><Select id="pc" value={f.clusterId} onChange={set("clusterId")}>{clusters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="村集体 %" htmlFor="p1"><Input id="p1" value={f.collectivePct} onChange={set("collectivePct")} /></Field>
        <Field label="贡献村民 %" htmlFor="p2"><Input id="p2" value={f.contributorPct} onChange={set("contributorPct")} /></Field>
        <Field label="运营主体 %" htmlFor="p3"><Input id="p3" value={f.operatorPct} onChange={set("operatorPct")} /></Field>
        <Field label="文化基金 %（≥10）" htmlFor="p4"><Input id="p4" value={f.fundPct} onChange={set("fundPct")} /></Field>
        <Field label="公示天数（1–30）" htmlFor="p5"><Input id="p5" value={f.publicityDays} onChange={set("publicityDays")} /></Field>
        <Field label="生效日期" htmlFor="p6" hint="建议为季度第一天"><Input id="p6" type="date" value={f.effectiveFrom} onChange={set("effectiveFrom")} /></Field>
      </div>
      {err && <Notice tone="red" className="mb-3">{err}</Notice>}
      <Button onClick={async () => { setErr(null); try { await api("/admin/params", { body: { ...f, publicityDays: parseInt(f.publicityDays || "0", 10) } }); router.refresh(); } catch (e) { setErr(errText(e)); } }}>保存新版本</Button>
    </Card>
  );
}
