"use client";
import { api, errText } from "@/lib/api-client";

export function FileList({
  files,
  materialId,
  canRemoveRisky = false,
}: {
  files: { id: string; originalName: string; mime: string; size: number; thumbKey?: string | null; secResult?: string | null }[];
  materialId?: string;
  canRemoveRisky?: boolean;
}) {
  async function removeRisky(id: string) {
    if (!materialId || !confirm("删除这个被判为风险的文件？删除后才能继续审核入库。")) return;
    try {
      await api(`/materials/${materialId}/files/${id}`, { method: "DELETE" });
      location.reload();
    } catch (e) {
      alert(errText(e));
    }
  }
  async function open(id: string) {
    try {
      const r = await api<{ url: string }>(`/files/${id}/url`);
      window.open(r.url, "_blank", "noopener");
    } catch (e) {
      alert(errText(e));
    }
  }
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-3 rounded-lg border border-line p-2">
          {f.secResult === "risky" ? (
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded bg-red-700 text-center text-xs text-white">风险<br />已打码</span>
          ) : f.thumbKey ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/v1/files/${f.id}/thumb`} alt={f.originalName} className="h-14 w-14 shrink-0 rounded object-cover" />
          ) : (
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded bg-[#eef0f2] text-xl">{f.mime.startsWith("video") ? "🎥" : f.mime.startsWith("audio") ? "🎙" : f.mime.startsWith("image") ? "🖼" : "📄"}</span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate">{f.originalName}</span>
            <span className="text-sm text-muted">{(f.size / 1024 / 1024).toFixed(2)} MB</span>
          </span>
          {f.secResult === "risky" ? (
            canRemoveRisky && <button type="button" onClick={() => removeRisky(f.id)} className="min-h-11 shrink-0 rounded-lg border border-red-700 px-3 text-red-700">删除风险文件</button>
          ) : (
            <button type="button" onClick={() => open(f.id)} className="min-h-11 shrink-0 rounded-lg border border-line px-3 hover:bg-brand-50">查看原文件</button>
          )}
        </li>
      ))}
    </ul>
  );
}
