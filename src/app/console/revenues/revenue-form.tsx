"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Badge, Button, Card, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { Uploader, type UploadedFile } from "@/components/uploader";
import { REVENUE_CATEGORIES } from "@/lib/labels";
import { formatDate } from "@/lib/format";

export interface RevenueFormValue {
  id?: string;
  clusterId: string;
  category: string;
  amount: string;
  occurredAt: string;
  description: string;
  evidence: UploadedFile[];
  bindings: { bindingId: string; weight: string; weightReason: string }[];
}

export function RevenueForm({ clusters, bindings, initial, locked }: { clusters: { id: string; name: string }[]; bindings: { id: string; code: string; title: string; units: string }[]; initial?: RevenueFormValue; locked?: string | null }) {
  const [f, setF] = useState<RevenueFormValue>(initial ?? { clusterId: clusters[0]?.id ?? "", category: "license", amount: "", occurredAt: formatDate(new Date()), description: "", evidence: [], bindings: [] });
  const [useWeight, setUseWeight] = useState(!!initial?.bindings.some((b) => b.weight));
  const [pick, setPick] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const router = useRouter();

  async function save() {
    setErr(null);
    setBusy(true);
    const body = {
      clusterId: f.clusterId,
      category: f.category,
      amount: f.amount,
      occurredAt: f.occurredAt,
      description: f.description,
      evidenceFileIds: f.evidence.map((e) => e.id),
      bindings: f.bindings.map((b) => ({ bindingId: b.bindingId, weight: useWeight && b.weight ? parseInt(b.weight, 10) : null, weightReason: useWeight ? b.weightReason : null })),
    };
    try {
      if (f.id) await api(`/revenues/${f.id}`, { method: "PATCH", body });
      else await api("/revenues", { body });
      router.push("/console/revenues");
      router.refresh();
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
    }
  }

  const byId = (id: string) => bindings.find((b) => b.id === id);
  return (
    <Card>
      {locked && <Notice tone="amber" className="mb-3">{locked}</Notice>}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="片区" htmlFor="c" required><Select id="c" value={f.clusterId} onChange={(e) => setF({ ...f, clusterId: e.target.value })}>{clusters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="收益类别" htmlFor="cat" required><Select id="cat" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{Object.entries(REVENUE_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="金额（元）" htmlFor="amt" required hint="两位小数，如 100000.00"><Input id="amt" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="发生日期" htmlFor="dt" required hint="系统据此归入季度"><Input id="dt" type="date" value={f.occurredAt} onChange={(e) => setF({ ...f, occurredAt: e.target.value })} /></Field>
      </div>
      <Field label="说明" htmlFor="ds"><Textarea id="ds" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      <Field label="凭证（至少一个文件）" required><Uploader value={f.evidence} onChange={(v) => setF((x) => ({ ...x, evidence: v }))} onBusyChange={setUploading} max={10} captures={["photo"]} /></Field>
      <fieldset className="mb-4">
        <legend className="mb-2 font-medium">关联确权记录（至少一条；收益发生日须为生效状态）<span className="text-[#a3362b]">*</span></legend>
        <div className="flex gap-2">
          <Select aria-label="选择确权记录" value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">选择确权记录…</option>
            {bindings.filter((b) => !f.bindings.some((x) => x.bindingId === b.id)).map((b) => <option key={b.id} value={b.id}>{b.code} {b.title}（{b.units}）</option>)}
          </Select>
          <Button type="button" variant="secondary" disabled={!pick} onClick={() => { setF({ ...f, bindings: [...f.bindings, { bindingId: pick, weight: "", weightReason: "" }] }); setPick(""); }}>添加</Button>
        </div>
        <label className="mt-3 flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={useWeight} onChange={(e) => setUseWeight(e.target.checked)} />手填拆分权重（不填时按关联到本笔收益的使用记录数量拆分，仍无数据则均分）</label>
        <ul className="mt-2 space-y-2">
          {f.bindings.map((b, i) => (
            <li key={b.bindingId} className="flex flex-wrap items-center gap-2 rounded-lg bg-paper p-2">
              <Badge tone="green">{byId(b.bindingId)?.code ?? "?"}</Badge>
              <span className="min-w-0 flex-1">{byId(b.bindingId)?.title ?? "（已停用或不在范围内）"}</span>
              {useWeight && (
                <>
                  <Input aria-label="权重" className="w-24" inputMode="numeric" placeholder="权重" value={b.weight} onChange={(e) => setF({ ...f, bindings: f.bindings.map((x, j) => (j === i ? { ...x, weight: e.target.value.replace(/\D/g, "") } : x)) })} />
                  <Input aria-label="权重理由" className="min-w-40 flex-1" placeholder="理由（必填）" value={b.weightReason} onChange={(e) => setF({ ...f, bindings: f.bindings.map((x, j) => (j === i ? { ...x, weightReason: e.target.value } : x)) })} />
                </>
              )}
              <Button type="button" variant="ghost" onClick={() => setF({ ...f, bindings: f.bindings.filter((_, j) => j !== i) })}>移除</Button>
            </li>
          ))}
        </ul>
      </fieldset>
      {err && <Notice tone="red" className="mb-3">{err}</Notice>}
      <Button onClick={save} disabled={busy || uploading || !!locked}>{busy ? "保存中…" : uploading ? "文件上传中…" : "保存收益"}</Button>
    </Card>
  );
}
