"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Button, Card, Field, Input, Notice, Select } from "@/components/ui";
import { Uploader, type UploadedFile } from "@/components/uploader";
import { COST_CATEGORIES } from "@/lib/labels";
import { formatDate, periodOf, parseShanghaiDate } from "@/lib/format";

export function CostForm({ clusters, revenues }: { clusters: { id: string; name: string }[]; revenues: { id: string; code: string; clusterId: string; period: string; description: string }[] }) {
  const [f, setF] = useState({ clusterId: clusters[0]?.id ?? "", category: "content", amount: "", occurredAt: formatDate(new Date()), description: "", revenueId: "" });
  const [ev, setEv] = useState<UploadedFile[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [uploading, setUploading] = useState(false);
  const router = useRouter();
  const d = parseShanghaiDate(f.occurredAt);
  const period = d ? periodOf(d) : "";
  const revs = revenues.filter((r) => r.clusterId === f.clusterId && r.period === period);
  return (
    <Card>
      <h2 className="mb-3 text-lg font-bold">录入成本</h2>
      <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="片区" htmlFor="c"><Select id="c" value={f.clusterId} onChange={(e) => setF({ ...f, clusterId: e.target.value, revenueId: "" })}>{clusters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="类别" htmlFor="cat"><Select id="cat" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{Object.entries(COST_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="金额（元）" htmlFor="amt" required><Input id="amt" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="日期" htmlFor="dt" required hint={period ? `归入 ${period}` : undefined}><Input id="dt" type="date" value={f.occurredAt} onChange={(e) => setF({ ...f, occurredAt: e.target.value, revenueId: "" })} /></Field>
        <Field label="关联收益" htmlFor="rv" hint="只能关联同一季度的收益">
          <Select id="rv" value={f.revenueId} onChange={(e) => setF({ ...f, revenueId: e.target.value })}>
            <option value="">不关联（当期公共成本）</option>
            {revs.map((r) => <option key={r.id} value={r.id}>{r.code} {r.description.slice(0, 20)}</option>)}
          </Select>
        </Field>
        <Field label="说明" htmlFor="ds"><Input id="ds" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      </div>
      <Field label="凭证"><Uploader value={ev} onChange={setEv} onBusyChange={setUploading} max={10} captures={["photo"]} /></Field>
      {err && <Notice tone="red" className="mb-3">{err}</Notice>}
      {ok && <Notice tone="green" className="mb-3">已保存</Notice>}
      <Button disabled={uploading} onClick={async () => {
        setErr(null); setOk(false);
        try {
          await api("/costs", { body: { ...f, revenueId: f.revenueId || null, evidenceFileIds: ev.map((x) => x.id) } });
          setOk(true); setEv([]); setF({ ...f, amount: "", description: "" });
          router.refresh();
        } catch (e) { setErr(errText(e)); }
      }}>保存成本</Button>
    </Card>
  );
}
