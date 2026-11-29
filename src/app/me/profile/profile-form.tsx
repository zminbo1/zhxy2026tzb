"use client";
import { useState } from "react";
import { api, errText } from "@/lib/api-client";
import { Button, Field, Input, Notice, Select } from "@/components/ui";

export function ProfileForm({ initial, units, unitLocked, next }: { initial: { realName: string; alias: string; unitId: string }; units: { id: string; name: string }[]; unitLocked: boolean; next: string }) {
  const [f, setF] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api("/me", { method: "PATCH", body: { realName: f.realName, alias: f.alias || null, ...(unitLocked ? {} : f.unitId ? { unitId: f.unitId } : {}) } });
      window.location.href = next;
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save}>
      <Field label="姓名" htmlFor="realName" required>
        <Input id="realName" value={f.realName} maxLength={30} onChange={(e) => setF({ ...f, realName: e.target.value })} />
      </Field>
      <Field label="化名（可选）" htmlFor="alias" hint="选择“化名署名”时，公开页面显示化名">
        <Input id="alias" value={f.alias} maxLength={30} onChange={(e) => setF({ ...f, alias: e.target.value })} />
      </Field>
      <Field label="所属村落" htmlFor="unitId" required hint={unitLocked ? "所属村落已设置，如需修改请联系管理员" : "设置后不能自行修改"}>
        <Select id="unitId" value={f.unitId} disabled={unitLocked} onChange={(e) => setF({ ...f, unitId: e.target.value })}>
          <option value="">请选择</option>
          {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Select>
      </Field>
      {err && <Notice tone="red" className="mb-3">{err}</Notice>}
      <Button type="submit" className="w-full" disabled={busy || !f.realName.trim() || (!unitLocked && !f.unitId)}>保存</Button>
    </form>
  );
}
