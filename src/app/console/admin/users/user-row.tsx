"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Badge, Button, Notice, Select } from "@/components/ui";
import { ROLES, label } from "@/lib/labels";

interface Props {
  u: { id: string; realName: string; phone: string; status: string; unitName: string | null; roles: { id: string; role: string; unitName: string | null; clusterName: string | null }[] };
  units: { id: string; name: string }[];
  clusters: { id: string; name: string }[];
  self: boolean;
}

export function UserRow({ u, units, clusters, self }: Props) {
  const [role, setRole] = useState("village_admin");
  const [unitId, setUnitId] = useState("");
  const [clusterId, setClusterId] = useState("");
  const [phone, setPhone] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const run = async (fn: () => Promise<unknown>) => { setErr(null); try { await fn(); router.refresh(); } catch (e) { setErr(errText(e)); } };
  return (
    <details className="rounded-xl border border-line bg-white">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 px-4 py-2">
        <span className="font-medium">{u.realName || "（未填姓名）"}</span>
        <span className="tabular text-sm text-muted">{phone ?? u.phone}</span>
        {u.unitName && <span className="text-sm text-muted">{u.unitName}</span>}
        {u.status === "disabled" && <Badge tone="red">已停用</Badge>}
        {u.status === "profile" && <Badge tone="blue">贡献人档案</Badge>}
        {u.roles.map((r) => <Badge key={r.id} tone="green">{label(ROLES, r.role)}{r.unitName ? `·${r.unitName}` : r.clusterName ? `·${r.clusterName}` : ""}</Badge>)}
      </summary>
      <div className="space-y-3 px-4 pb-4">
        <div className="flex flex-wrap gap-2">
          {u.roles.map((r) => (
            <Button key={r.id} variant="secondary" onClick={() => run(() => api(`/admin/roles/${r.id}`, { method: "DELETE" }))}>取消「{label(ROLES, r.role)}{r.unitName ? `·${r.unitName}` : r.clusterName ? `·${r.clusterName}` : ""}」</Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="角色" className="w-40" value={role} onChange={(e) => setRole(e.target.value)}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
          {role === "village_admin" ? (
            <Select aria-label="单元" className="w-44" value={unitId} onChange={(e) => setUnitId(e.target.value)}><option value="">选择单元</option>{units.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
          ) : ["town_reviewer", "operator"].includes(role) ? (
            <Select aria-label="片区" className="w-44" value={clusterId} onChange={(e) => setClusterId(e.target.value)}><option value="">不限片区</option>{clusters.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
          ) : null}
          <Button onClick={() => run(() => api("/admin/roles", { body: { userId: u.id, role, unitId: role === "village_admin" ? unitId || null : null, clusterId: ["town_reviewer", "operator"].includes(role) ? clusterId || null : null } }))}>分配角色</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={async () => { try { const r = await api<{ phone: string | null }>(`/admin/users/${u.id}/phone`); setPhone(r.phone ?? "（无）"); } catch (e) { setErr(errText(e)); } }}>查看完整手机号（留审计）</Button>
          {!self && (u.status === "disabled"
            ? <Button variant="secondary" onClick={() => run(() => api(`/admin/users/${u.id}`, { method: "PATCH", body: { disabled: false } }))}>启用账号</Button>
            : <Button variant="danger" onClick={() => { if (confirm("确定停用该账号？")) run(() => api(`/admin/users/${u.id}`, { method: "PATCH", body: { disabled: true } })); }}>停用账号</Button>)}
        </div>
        {err && <Notice tone="red">{err}</Notice>}
      </div>
    </details>
  );
}
