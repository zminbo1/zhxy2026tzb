"use client";
import { api, errText } from "@/lib/api-client";

export function FileList({ files }: { files: { id: string; originalName: string; mime: string; size: number; thumbKey?: string | null }[] }) {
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
          {f.thumbKey ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/v1/files/${f.id}/thumb`} alt={f.originalName} className="h-14 w-14 shrink-0 rounded object-cover" />
          ) : (
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded bg-[#eef0f2] text-xl">{f.mime.startsWith("video") ? "🎥" : f.mime.startsWith("audio") ? "🎙" : f.mime.startsWith("image") ? "🖼" : "📄"}</span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate">{f.originalName}</span>
            <span className="text-sm text-muted">{(f.size / 1024 / 1024).toFixed(2)} MB</span>
          </span>
          <button type="button" onClick={() => open(f.id)} className="min-h-11 shrink-0 rounded-lg border border-line px-3 hover:bg-brand-50">查看原文件</button>
        </li>
      ))}
    </ul>
  );
}
