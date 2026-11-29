"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Badge, Button, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { DEV_LEVELS, FUNCTION_TAGS, UNIT_TYPES, label } from "@/lib/labels";

interface C { id?: string; name: string; slug: string; motherBrandName: string; intro: string; sortOrder: number }
export function ClusterEditor({ c }: { c: C }) {
  const [f, setF] = useState(c);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  return (
    <details open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} className="rounded-xl border border-line bg-white">
      <summary className="min-h-11 cursor-pointer px-4 py-3 text-lg font-bold">{c.id ? `${c.name}（母品牌「${c.motherBrandName}」）` : "＋ 新建片区"}</summary>
      <div className="grid gap-x-4 px-4 pb-4 sm:grid-cols-2">
        <Field label="名称" htmlFor={`cn${c.id}`}><Input id={`cn${c.id}`} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="slug（地址）" htmlFor={`cs${c.id}`}><Input id={`cs${c.id}`} value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} /></Field>
        <Field label="母品牌名" htmlFor={`cm${c.id}`}><Input id={`cm${c.id}`} value={f.motherBrandName} onChange={(e) => setF({ ...f, motherBrandName: e.target.value })} /></Field>
        <Field label="排序" htmlFor={`co${c.id}`}><Input id={`co${c.id}`} type="number" value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: parseInt(e.target.value || "0", 10) })} /></Field>
        <div className="sm:col-span-2"><Field label="介绍" htmlFor={`ci${c.id}`}><Textarea id={`ci${c.id}`} rows={3} value={f.intro} onChange={(e) => setF({ ...f, intro: e.target.value })} /></Field></div>
        {err && <Notice tone="red" className="mb-2 sm:col-span-2">{err}</Notice>}
        <div><Button onClick={async () => { setErr(null); try { const { id, ...body } = f; await api(id ? `/admin/clusters/${id}` : "/admin/clusters", { method: id ? "PATCH" : "POST", body }); setOpen(false); router.refresh(); } catch (e) { setErr(errText(e)); } }}>保存片区</Button></div>
      </div>
    </details>
  );
}

interface U { id?: string; clusterId: string; type: string; name: string; slug: string; intro: string; themeColor: string; devLevel: string; functionTags: string[]; sortOrder: number; enabled: boolean; materialCount?: number }
export function UnitEditor({ u, clusters }: { u: U; clusters: { id: string; name: string }[] }) {
  const [f, setF] = useState(u);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const { id, materialCount, ...rest } = f;
  return (
    <details className="rounded-lg border border-line bg-white">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 px-4 py-2">
        {u.id ? (<><span className="font-medium">{u.name}</span><Badge>{label(UNIT_TYPES, u.type)}</Badge><Badge tone={u.devLevel === "priority" ? "green" : "gray"}>{label(DEV_LEVELS, u.devLevel)}</Badge>{u.functionTags.map((t) => <Badge key={t} tone="amber">{t}</Badge>)}{!u.enabled && <Badge tone="red">已停用</Badge>}<span className="text-sm text-muted">素材 {materialCount ?? 0}</span></>) : <span className="text-brand-700">＋ 新增单元</span>}
      </summary>
      <div className="grid gap-x-4 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="片区" htmlFor={`uc${id}`}><Select id={`uc${id}`} value={f.clusterId} onChange={(e) => setF({ ...f, clusterId: e.target.value })}>{clusters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="类型" htmlFor={`ut${id}`}><Select id={`ut${id}`} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{Object.entries(UNIT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="名称" htmlFor={`un${id}`}><Input id={`un${id}`} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="slug（地址，上线后不要改）" htmlFor={`us${id}`}><Input id={`us${id}`} value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} /></Field>
        <Field label="开发级别" htmlFor={`ud${id}`}><Select id={`ud${id}`} value={f.devLevel} onChange={(e) => setF({ ...f, devLevel: e.target.value })}>{Object.entries(DEV_LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="主题色" htmlFor={`uh${id}`}><Input id={`uh${id}`} value={f.themeColor} placeholder="#2F6B5E" onChange={(e) => setF({ ...f, themeColor: e.target.value })} /></Field>
        <div className="sm:col-span-2 lg:col-span-3">
          <div className="mb-1.5 font-medium">功能方向</div>
          <div className="mb-4 flex flex-wrap gap-2">{FUNCTION_TAGS.map((t) => (
            <label key={t} className="flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3"><input type="checkbox" className="h-5 w-5" checked={f.functionTags.includes(t)} onChange={(e) => setF({ ...f, functionTags: e.target.checked ? [...f.functionTags, t] : f.functionTags.filter((x) => x !== t) })} />{t}</label>
          ))}</div>
        </div>
        <div className="sm:col-span-2 lg:col-span-3"><Field label="简介（独有资源）" htmlFor={`ui${id}`}><Textarea id={`ui${id}`} rows={3} value={f.intro} onChange={(e) => setF({ ...f, intro: e.target.value })} /></Field></div>
        <Field label="排序" htmlFor={`uo${id}`}><Input id={`uo${id}`} type="number" value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: parseInt(e.target.value || "0", 10) })} /></Field>
        <label className="mb-4 flex items-center gap-2 self-end"><input type="checkbox" className="h-5 w-5" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} />启用</label>
        {err && <Notice tone="red" className="mb-2 sm:col-span-2 lg:col-span-3">{err}</Notice>}
        <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
          <Button onClick={async () => { setErr(null); try { await api(id ? `/admin/units/${id}` : "/admin/units", { method: id ? "PATCH" : "POST", body: rest }); router.refresh(); } catch (e) { setErr(errText(e)); } }}>保存单元</Button>
          {id && <Button variant="ghost" onClick={async () => { if (!confirm("确定删除该单元？已有素材、确权记录或账号的单元不能删除。")) return; try { await api(`/admin/units/${id}`, { method: "DELETE" }); router.refresh(); } catch (e) { setErr(errText(e)); } }}>删除</Button>}
        </div>
      </div>
    </details>
  );
}
