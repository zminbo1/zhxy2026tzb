"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Button, Card, Field, Input, Notice, Select } from "@/components/ui";
import { USAGE_PURPOSES } from "@/lib/labels";
import { formatDate } from "@/lib/format";

export function UsageForm({ bindings, revenues }: { bindings: { id: string; code: string; title: string; units: string }[]; revenues: { id: string; code: string; description: string; bindingIds: string[] }[] }) {
  const [f, setF] = useState({ bindingId: bindings[0]?.id ?? "", purpose: "packaging", description: "", quantity: "1", occurredAt: formatDate(new Date()), revenueId: "" });
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const router = useRouter();
  const revs = revenues.filter((r) => r.bindingIds.includes(f.bindingId));
  return (
    <Card>
      <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="确权元素" htmlFor="b" required>
          <Select id="b" value={f.bindingId} onChange={(e) => setF({ ...f, bindingId: e.target.value, revenueId: "" })}>
            {bindings.map((b) => <option key={b.id} value={b.id}>{b.code} {b.title}（{b.units}）</option>)}
          </Select>
        </Field>
        <Field label="用途" htmlFor="p" required>
          <Select id="p" value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })}>{Object.entries(USAGE_PURPOSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        </Field>
        <Field label="数量" htmlFor="q" required><Input id="q" inputMode="numeric" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value.replace(/\D/g, "") })} /></Field>
        <Field label="发生日期" htmlFor="d" required><Input id="d" type="date" value={f.occurredAt} onChange={(e) => setF({ ...f, occurredAt: e.target.value })} /></Field>
        <Field label="关联收益（可选）" htmlFor="r">
          <Select id="r" value={f.revenueId} onChange={(e) => setF({ ...f, revenueId: e.target.value })}>
            <option value="">不关联</option>
            {revs.map((r) => <option key={r.id} value={r.id}>{r.code} {r.description.slice(0, 20)}</option>)}
          </Select>
        </Field>
        <Field label="说明" htmlFor="desc"><Input id="desc" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="如：迳头三包礼盒包装 1 批" /></Field>
      </div>
      {err && <Notice tone="red" className="mb-3">{err}</Notice>}
      {ok && <Notice tone="green" className="mb-3">{ok}</Notice>}
      <Button disabled={!f.bindingId} onClick={async () => {
        setErr(null); setOk(null);
        try {
          await api("/usages", { body: { ...f, quantity: parseInt(f.quantity || "0", 10), revenueId: f.revenueId || null } });
          setOk("已登记");
          router.refresh();
        } catch (e) { setErr(errText(e)); }
      }}>登记使用</Button>
    </Card>
  );
}
