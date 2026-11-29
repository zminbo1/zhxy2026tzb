"use client";
// 分片上传（> 10 MB 自动分为 5 MB 一片）、断点续传、失败重试、图片前端压缩（NFR-08）
import { useEffect, useRef, useState } from "react";
import { api, errText } from "@/lib/api-client";
import { Button, cx } from "./ui";

export interface UploadedFile {
  id: string;
  originalName: string;
  mime: string;
  size: number;
  hasThumb?: boolean;
}

interface Task {
  key: string;
  name: string;
  size: number;
  progress: number;
  status: "compressing" | "uploading" | "waiting" | "error" | "done";
  error?: string;
  file: File;
}

const MAX_EDGE = 2560;

async function compressImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    if (scale >= 1 && file.size < 3 * 1024 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const type = file.type === "image/png" ? "image/png" : "image/jpeg";
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.86));
    if (!blob || blob.size >= file.size) return file;
    const name = type === "image/jpeg" ? file.name.replace(/\.(png|webp|jpe?g)$/i, ".jpg") : file.name;
    return new File([blob], name, { type, lastModified: file.lastModified });
  } catch {
    return file;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function waitOnline() {
  if (typeof navigator === "undefined" || navigator.onLine) return Promise.resolve();
  return new Promise<void>((r) => window.addEventListener("online", () => r(), { once: true }));
}

function storeGet(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function storeSet(k: string, v: string | null) {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {}
}

export async function uploadFile(file: File, onProgress: (p: number) => void, onWaiting?: () => void): Promise<UploadedFile> {
  const resumeKey = `upload:${file.name}:${file.size}:${file.lastModified}`;
  let session: { id: string; partSize: number; totalParts: number; receivedParts: number[] } | null = null;
  const saved = storeGet(resumeKey);
  if (saved) {
    try {
      const st = await api<{ id: string; partSize: number; totalParts: number; receivedParts: number[]; status: string; fileId: string | null }>(`/files/uploads/${saved}`);
      if (st.status === "uploading") session = st;
    } catch {
      storeSet(resumeKey, null);
    }
  }
  if (!session) {
    session = await api(`/files/uploads`, { body: { filename: file.name, size: file.size } });
    storeSet(resumeKey, session!.id);
  }
  const s = session!;
  const done = new Set(s.receivedParts);
  onProgress(done.size / s.totalParts);
  for (let n = 1; n <= s.totalParts; n++) {
    if (done.has(n)) continue;
    const blob = file.slice((n - 1) * s.partSize, Math.min(file.size, n * s.partSize));
    for (let attempt = 0; ; attempt++) {
      try {
        await waitOnline();
        const res = await fetch(`/api/v1/files/uploads/${s.id}/parts/${n}`, { method: "PUT", body: blob, credentials: "same-origin" });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) throw Object.assign(new Error(j.message ?? "上传失败"), { fatal: true });
          throw new Error(j.message ?? `上传失败（${res.status}）`);
        }
        break;
      } catch (e) {
        if ((e as { fatal?: boolean }).fatal || attempt >= 5) throw e;
        onWaiting?.();
        await sleep(Math.min(15000, 1000 * 2 ** attempt));
      }
    }
    done.add(n);
    onProgress(done.size / s.totalParts);
  }
  const f = await api<UploadedFile>(`/files/uploads/${s.id}/complete`, { method: "POST" });
  storeSet(resumeKey, null);
  return f;
}

export function Uploader({
  value,
  onChange,
  accept = "image/*,video/mp4,video/quicktime,audio/*,application/pdf,.heic,.heif,.amr,.m4a",
  max = 20,
  captures = [],
  label = "选择文件",
  hint,
  onBusyChange,
}: {
  value: UploadedFile[];
  onChange: (v: UploadedFile[]) => void;
  accept?: string;
  max?: number;
  captures?: ("photo" | "video" | "audio")[];
  label?: string;
  hint?: string;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const busy = tasks.some((t) => t.status !== "error");
  const busyCb = useRef(onBusyChange);
  busyCb.current = onBusyChange;
  useEffect(() => {
    busyCb.current?.(busy);
  }, [busy]);
  const valueRef = useRef(value);
  valueRef.current = value;
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const update = (key: string, p: Partial<Task>) => setTasks((ts) => ts.map((t) => (t.key === key ? { ...t, ...p } : t)));

  async function run(t: Task) {
    try {
      update(t.key, { status: "compressing", error: undefined });
      const f = await compressImage(t.file);
      update(t.key, { status: "uploading", size: f.size });
      const uploaded = await uploadFile(
        f,
        (p) => update(t.key, { progress: p, status: "uploading" }),
        () => update(t.key, { status: "waiting" }),
      );
      onChange([...valueRef.current, uploaded].slice(0, max));
      setTasks((ts) => ts.filter((x) => x.key !== t.key));
    } catch (e) {
      update(t.key, { status: "error", error: errText(e) });
    }
  }

  function addFiles(list: FileList | null) {
    if (!list) return;
    const room = max - valueRef.current.length - tasks.length;
    const files = Array.from(list).slice(0, Math.max(0, room));
    const newTasks = files.map((file) => ({ key: `${file.name}-${file.size}-${Math.random()}`, name: file.name, size: file.size, progress: 0, status: "uploading" as const, file }));
    setTasks((ts) => [...ts, ...newTasks]);
    newTasks.forEach(run);
  }

  const full = value.length + tasks.length >= max;
  const pick = (k: string) => inputs.current[k]?.click();

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {captures.includes("photo") && (
          <Button type="button" variant="secondary" disabled={full} onClick={() => pick("photo")}>
            📷 拍照
          </Button>
        )}
        {captures.includes("video") && (
          <Button type="button" variant="secondary" disabled={full} onClick={() => pick("video")}>
            🎥 录像
          </Button>
        )}
        {captures.includes("audio") && (
          <Button type="button" variant="secondary" disabled={full} onClick={() => pick("audio")}>
            🎙 录音
          </Button>
        )}
        <Button type="button" variant="secondary" disabled={full} onClick={() => pick("any")}>
          📁 {label}
        </Button>
      </div>
      <input ref={(e) => { inputs.current.photo = e; }} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      <input ref={(e) => { inputs.current.video = e; }} type="file" accept="video/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      <input ref={(e) => { inputs.current.audio = e; }} type="file" accept="audio/*" capture hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      <input ref={(e) => { inputs.current.any = e; }} type="file" accept={accept} multiple={max > 1} hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} data-testid="file-input" />
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}

      {(value.length > 0 || tasks.length > 0) && (
        <ul className="mt-3 space-y-2">
          {value.map((f) => (
            <li key={f.id} className="flex items-center gap-3 rounded-lg border border-line bg-white p-2">
              {f.mime.startsWith("image/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/v1/files/${f.id}/thumb`} alt={f.originalName} className="h-12 w-12 shrink-0 rounded object-cover" onError={(e) => ((e.target as HTMLImageElement).style.visibility = "hidden")} />
              ) : (
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded bg-[#eef0f2] text-xl">{f.mime.startsWith("video") ? "🎥" : f.mime.startsWith("audio") ? "🎙" : "📄"}</span>
              )}
              <span className="min-w-0 flex-1 truncate">{f.originalName}</span>
              <span className="shrink-0 text-sm text-muted">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
              <Button type="button" variant="ghost" className="shrink-0" onClick={() => onChange(value.filter((x) => x.id !== f.id))}>
                移除
              </Button>
            </li>
          ))}
          {tasks.map((t) => (
            <li key={t.key} className="rounded-lg border border-line bg-white p-2">
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1 truncate">{t.name}</span>
                <span className={cx("shrink-0 text-sm", t.status === "error" ? "text-[#a3362b]" : "text-muted")}>
                  {t.status === "compressing" ? "压缩中…" : t.status === "waiting" ? "网络中断，等待重试…" : t.status === "error" ? "上传失败" : `${Math.round(t.progress * 100)}%`}
                </span>
                {t.status === "error" && (
                  <>
                    <Button type="button" variant="secondary" onClick={() => run(t)}>
                      重试
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setTasks((ts) => ts.filter((x) => x.key !== t.key))}>
                      取消
                    </Button>
                  </>
                )}
              </div>
              {t.status !== "error" && (
                <div className="mt-2 h-2 overflow-hidden rounded bg-[#eef0f2]">
                  <div className="h-full bg-brand-500 transition-all" style={{ width: `${Math.round(t.progress * 100)}%` }} />
                </div>
              )}
              {t.error && <p className="mt-1 text-sm text-[#a3362b]">{t.error}（已上传的部分会保留，点“重试”从断点继续）</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
