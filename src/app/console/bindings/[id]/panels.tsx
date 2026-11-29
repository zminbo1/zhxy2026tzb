"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Button, Card, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { Uploader, type UploadedFile } from "@/components/uploader";
import { AUTH_METHODS } from "@/lib/labels";
import { formatBp, parsePercentToBp } from "@/lib/format";

export function ConfirmPanel({ id, shares, duplicate, isSelf }: { id: string; shares: { unitId: string; name: string; sharePercent: number }[]; duplicate: { code: string; title: string; fileName: string }[]; isSelf: boolean }) {
  const [vals, setVals] = useState(shares.map((s) => String(s.sharePercent / 100)));
  const [reason, setReason] = useState("");
  const [authMethod, setAuthMethod] = useState("grower");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [checked, setChecked] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const bps = vals.map((v) => parsePercentToBp(v) ?? 0);
  const sum = bps.reduce((a, b) => a + b, 0);
  const adjusted = bps.some((b, i) => b !== shares[i].sharePercent);

  async function confirm() {
    setErr(null);
    setBusy(true);
    try {
      await api(`/bindings/${id}/confirm`, {
        body: {
          shares: shares.map((s, i) => ({ unitId: s.unitId, sharePercent: bps[i] })),
          shareAdjustReason: adjusted ? reason : null,
          authMethod,
          evidenceNote: note || null,
          evidenceFileIds: files.map((f) => f.id),
          duplicateChecked: checked,
        },
      });
      router.refresh();
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
    }
  }

  async function reject() {
    setErr(null);
    setBusy(true);
    try {
      await api(`/bindings/${id}/reject`, { body: { reason: rejectReason } });
      router.refresh();
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
    }
  }

  if (isSelf) return <Notice tone="amber" className="mt-4">这是您本人发起的绑定，须由其他镇级审核员确认。</Notice>;

  return (
    <Card className="mt-4 border-brand-500">
      <h2 className="text-lg font-bold">确认绑定</h2>
      <p className="mb-3 text-sm text-muted">确认后在同一事务中生成确权编号、计算内容摘要、写审计日志，并通知设计师和贡献人。</p>
      {duplicate.length > 0 && (
        <Notice tone="red" className="mb-3">
          疑似重复：本元素的文件与 {duplicate.map((d) => `${d.code}「${d.title}」（${d.fileName}）`).join("、")} 相同。
          <label className="mt-2 flex items-center gap-2 font-medium"><input type="checkbox" className="h-5 w-5" checked={checked} onChange={(e) => setChecked(e.target.checked)} />已核对</label>
        </Notice>
      )}
      {shares.length > 1 && (
        <fieldset className="mb-4">
          <legend className="mb-2 font-medium">跨村份额（系统建议均分，可调整，合计 100%）</legend>
          {shares.map((s, i) => (
            <div key={s.unitId} className="mb-2 flex items-center gap-2">
              <span className="w-32 shrink-0">{s.name}</span>
              <Input aria-label={`${s.name}份额`} className="w-28 text-right" value={vals[i]} onChange={(e) => setVals(vals.map((v, j) => (j === i ? e.target.value : v)))} />%
            </div>
          ))}
          <p className={sum === 10000 ? "text-sm text-brand-700" : "text-sm text-[#a3362b]"}>合计 {formatBp(sum)}</p>
          {adjusted && <Field label="调整理由" htmlFor="adj" required><Input id="adj" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>}
        </fieldset>
      )}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="授权方式" htmlFor="am" required>
          <Select id="am" value={authMethod} onChange={(e) => setAuthMethod(e.target.value)}>{Object.entries(AUTH_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        </Field>
        <Field label="佐证说明" htmlFor="note"><Input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="如：种植户授权书、采纳证明" /></Field>
      </div>
      <Field label="佐证文件（可选）"><Uploader value={files} onChange={setFiles} max={10} /></Field>
      {err && <Notice tone="red" className="mb-3">{err}</Notice>}
      <div className="flex flex-wrap items-end gap-3">
        <Button disabled={busy || sum !== 10000 || (duplicate.length > 0 && !checked)} onClick={confirm}>确认绑定并生成编号</Button>
        <div className="flex flex-1 flex-wrap items-end gap-2">
          <Input aria-label="驳回原因" className="min-w-48 flex-1" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="驳回原因（驳回时必填）" />
          <Button variant="danger" disabled={busy} onClick={reject}>驳回</Button>
        </div>
      </div>
    </Card>
  );
}

export function DisablePanel({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  if (!open) return <Button variant="secondary" className="mt-4" onClick={() => setOpen(true)}>停用此确权记录</Button>;
  return (
    <Card className="mt-4 border-[#a3362b]">
      <h2 className="text-lg font-bold">停用确权记录</h2>
      <p className="text-sm text-muted">停用后不能再登记使用，也不能关联新收益；编号与溯源页永久保留，历史收益照常结算。</p>
      <Field label="停用原因" htmlFor="dr" required><Textarea id="dr" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      {err && <Notice tone="red" className="mb-3">{err}</Notice>}
      <div className="flex gap-2">
        <Button variant="danger" onClick={async () => { try { await api(`/bindings/${id}/disable`, { body: { reason } }); router.refresh(); } catch (e) { setErr(errText(e)); } }}>确认停用</Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>取消</Button>
      </div>
    </Card>
  );
}
