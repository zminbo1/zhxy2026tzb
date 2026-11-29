"use client";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";

export function DeleteButton({ path, label = "删除", confirmText = "确定删除吗？删除记录会写入审计日志。" }: { path: string; label?: string; confirmText?: string }) {
  const router = useRouter();
  return (
    <button type="button" className="min-h-11 text-[#a3362b] underline" onClick={async () => {
      if (!confirm(confirmText)) return;
      try { await api(path, { method: "DELETE" }); router.refresh(); } catch (e) { alert(errText(e)); }
    }}>{label}</button>
  );
}
