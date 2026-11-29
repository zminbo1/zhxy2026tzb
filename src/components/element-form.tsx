"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Badge, Button, Field, Input, Notice, Select, Textarea } from "./ui";
import { Uploader, type UploadedFile } from "./uploader";
import { ELEMENT_KINDS, LICENSE_LEVELS } from "@/lib/labels";

export interface MaterialOption { id: string; code: string | null; title: string; unitName: string; licenseLevel: string; isPublicSymbol: boolean }

export interface ElementFormValue {
  id?: string;
  title: string;
  kind: string;
  description: string;
  intendedLevel: "L1" | "L2" | "L3";
  externalUrl: string;
  sources: MaterialOption[];
  previews: UploadedFile[];
  sourceFiles: UploadedFile[];
}

const RANK: Record<string, number> = { L1: 1, L2: 2, L3: 3 };

export function ElementForm({ initial }: { initial?: ElementFormValue }) {
  const [f, setF] = useState<ElementFormValue>(initial ?? { title: "", kind: "ip", description: "", intendedLevel: "L1", externalUrl: "", sources: [], previews: [], sourceFiles: [] });
  const [q, setQ] = useState("");
  const [options, setOptions] = useState<MaterialOption[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const anyUploading = Object.values(uploading).some(Boolean);
  const router = useRouter();

  useEffect(() => {
    const t = setTimeout(() => {
      api<{ items: { id: string; code: string | null; title: string; unit: { name: string }; licenseLevel: string; isPublicSymbol: boolean }[] }>(`/materials?status=in_library&pageSize=30&q=${encodeURIComponent(q)}`)
        .then((r) => setOptions(r.items.map((m) => ({ id: m.id, code: m.code, title: m.title, unitName: m.unit.name, licenseLevel: m.licenseLevel, isPublicSymbol: m.isPublicSymbol }))))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  async function save() {
    setErr(null);
    setBusy(true);
    const body = {
      title: f.title,
      kind: f.kind,
      description: f.description,
      intendedLevel: f.intendedLevel,
      externalUrl: f.externalUrl || null,
      sourceMaterialIds: f.sources.map((s) => s.id),
      previewFileIds: f.previews.map((p) => p.id),
      sourceFileIds: f.sourceFiles.map((p) => p.id),
    };
    try {
      const r = f.id ? await api<{ id: string }>(`/elements/${f.id}`, { method: "PATCH", body }) : await api<{ id: string }>("/elements", { body });
      router.push(`/console/elements/${r.id}`);
      router.refresh();
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
    }
  }

  const insufficient = f.sources.filter((s) => RANK[s.licenseLevel] < RANK[f.intendedLevel]);

  return (
    <div className="rounded-xl border border-line bg-white p-4 sm:p-6">
      <Field label="元素名称" htmlFor="title" required><Input id="title" value={f.title} maxLength={60} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="如：“百亿笋”IP 视觉形象" /></Field>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="元素类型" htmlFor="kind" required>
          <Select id="kind" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(ELEMENT_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        </Field>
        <Field label="预期用途级别" htmlFor="level" required hint="来源素材的授权级别必须不低于此级别">
          <Select id="level" value={f.intendedLevel} onChange={(e) => setF({ ...f, intendedLevel: e.target.value as "L1" })}>{Object.entries(LICENSE_LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        </Field>
      </div>
      <Field label="说明" htmlFor="desc"><Textarea id="desc" rows={3} value={f.description} maxLength={2000} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      <Field label="外链（可选）" htmlFor="url" hint="如 720 云 VR 链接"><Input id="url" value={f.externalUrl} onChange={(e) => setF({ ...f, externalUrl: e.target.value })} placeholder="https://" /></Field>

      <fieldset className="mb-4">
        <legend className="mb-1.5 font-medium">来源素材 <span className="text-[#a3362b]">*</span></legend>
        <p className="mb-2 text-sm text-muted">所属村落由来源素材决定，不能手填；来源素材分属多个村时，元素记为“跨村共有”。</p>
        {f.sources.length > 0 && (
          <ul className="mb-2 space-y-1">
            {f.sources.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-brand-50 px-3 py-2">
                <span className="font-mono text-sm">{s.code}</span>
                <span className="min-w-0 flex-1">{s.title}</span>
                <Badge>{s.unitName}</Badge>
                <Badge tone={RANK[s.licenseLevel] < RANK[f.intendedLevel] ? "red" : "green"}>{s.licenseLevel}</Badge>
                <Button type="button" variant="ghost" onClick={() => setF({ ...f, sources: f.sources.filter((x) => x.id !== s.id) })}>移除</Button>
              </li>
            ))}
          </ul>
        )}
        {insufficient.length > 0 && <Notice tone="red" className="mb-2">来源素材授权级别不足：{insufficient.map((s) => s.title).join("、")}（低于 {f.intendedLevel}）</Notice>}
        <Input aria-label="搜索已入库素材" value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索已入库素材（标题 / 编号）" />
        <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto">
          {options.filter((o) => !f.sources.some((s) => s.id === o.id)).map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => setF({ ...f, sources: [...f.sources, o] })} className="flex w-full flex-wrap items-center gap-2 rounded-lg border border-line px-3 py-2 text-left hover:bg-brand-50">
                <span className="font-mono text-sm">{o.code}</span><span className="min-w-0 flex-1">{o.title}</span><Badge>{o.unitName}</Badge><Badge tone="green">{o.licenseLevel}</Badge>
                {o.isPublicSymbol && <Badge tone="amber">公共符号</Badge>}<span className="text-brand-700">＋ 添加</span>
              </button>
            </li>
          ))}
        </ul>
      </fieldset>

      <Field label="设计图（至少一张，用于预览和溯源页展示）" required>
        <Uploader value={f.previews} onChange={(v) => setF((x) => ({ ...x, previews: v }))} accept="image/*" label="上传设计图" onBusyChange={(b) => setUploading((u) => ({ ...u, p: b }))} />
      </Field>
      <Field label="源文件（可选）" hint="AI / PSD 等源文件请先打包成 PDF 或导出图片后上传">
        <Uploader value={f.sourceFiles} onChange={(v) => setF((x) => ({ ...x, sourceFiles: v }))} label="上传源文件" onBusyChange={(b) => setUploading((u) => ({ ...u, s: b }))} />
      </Field>
      {err && <Notice tone="red" className="mb-3">{err}</Notice>}
      <Button onClick={save} disabled={busy || anyUploading || !f.title.trim() || f.sources.length === 0}>{busy ? "保存中…" : anyUploading ? "文件上传中…" : "保存元素"}</Button>
    </div>
  );
}
