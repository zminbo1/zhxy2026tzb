"use client";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Button, Card, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { MATERIAL_TYPES } from "@/lib/labels";

export function ReviewActions({ id, stage }: { id: string; stage: "village" | "town" }) {
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const neg = stage === "village" ? "return" : "reject";
  async function go(decision: string) {
    setErr(null);
    setBusy(true);
    try {
      await api(`/materials/${id}/${stage}-review`, { body: { decision, reason } });
      // 留在本页显示新状态，并提示“下一条”
      router.replace(`${pathname}?reviewed=${decision}`);
      router.refresh();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="mb-4 ring-2 ring-seal">
      <h2 className="font-display text-xl font-black">{stage === "village" ? "村级初审" : "镇级终审"}</h2>
      <p className="mt-1 text-sm text-muted">{stage === "town" ? "通过即入库，并锁定来源、类型、所属村落、审核状态四项元数据。" : "通过后提交镇级终审；退回后提交人可修改再提交。"}</p>
      <Field label={stage === "village" ? "退回原因（退回时必填）" : "驳回原因（驳回时必填）"} htmlFor="reason">
        <Textarea id="reason" rows={2} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {err && <Notice tone="red" className="mb-3">{err}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => go("approve")}>通过</Button>
        <Button disabled={busy} variant="danger" onClick={() => go(neg)}>{stage === "village" ? "退回" : "驳回"}</Button>
      </div>
    </Card>
  );
}

export function UnlockEdit({ id, current, units }: { id: string; current: { unitId: string; type: string; sourceNote: string }; units: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ ...current, reason: "" });
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  if (!open) return <Button variant="secondary" className="mt-4" onClick={() => setOpen(true)}>管理员：解锁修改元数据</Button>;
  return (
    <Card className="mt-4">
      <h2 className="text-lg font-bold">解锁修改（BR-201）</h2>
      <p className="mb-3 text-sm text-muted">入库素材的元数据已锁定。确需修正时须填写理由，操作写入审计日志；已被生效确权记录引用的素材不能修改所属单元。</p>
      <Field label="所属单元" htmlFor="u"><Select id="u" value={f.unitId} onChange={(e) => setF({ ...f, unitId: e.target.value })}>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></Field>
      <Field label="类型" htmlFor="t"><Select id="t" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{Object.entries(MATERIAL_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
      <Field label="来源说明" htmlFor="s"><Input id="s" value={f.sourceNote} maxLength={200} onChange={(e) => setF({ ...f, sourceNote: e.target.value })} /></Field>
      <Field label="修改理由" htmlFor="r" required><Textarea id="r" rows={2} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
      {err && <Notice tone="red" className="mb-3">{err}</Notice>}
      <div className="flex gap-2">
        <Button onClick={async () => {
          setErr(null);
          try {
            const body: Record<string, string> = { reason: f.reason };
            if (f.unitId !== current.unitId) body.unitId = f.unitId;
            if (f.type !== current.type) body.type = f.type;
            if (f.sourceNote !== current.sourceNote) body.sourceNote = f.sourceNote;
            await api(`/materials/${id}`, { method: "PATCH", body });
            setOpen(false);
            router.refresh();
          } catch (e) { setErr(errText(e)); }
        }}>保存修改</Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>取消</Button>
      </div>
    </Card>
  );
}
