"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errText } from "@/lib/api-client";
import { Button, Card, Input, Notice, Select, Textarea, cx } from "@/components/ui";
import { Uploader, type UploadedFile } from "@/components/uploader";
import { Formula } from "@/components/formula";
import { ObjectionForm } from "@/components/objection-form";
import { PAYEE_TYPES, PAY_METHODS, label } from "@/lib/labels";
import { formatDate, formatMoney } from "@/lib/format";

export function Actions(p: { id: string; status: string; isOperator: boolean; isReviewer: boolean; canExport: boolean; clusterId: string; period: string; openObjections: number; publicityEnded: boolean }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [showVoid, setShowVoid] = useState(false);
  const router = useRouter();
  async function run(fn: () => Promise<unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await fn();
      router.refresh();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }
  const confirmBlocked = p.openObjections > 0 ? `还有 ${p.openObjections} 条异议未处理` : !p.publicityEnded ? "公示期未满" : null;
  return (
    <Card className="no-print mb-4">
      <div className="flex flex-wrap items-center gap-2">
        {p.isOperator && p.status === "draft" && (
          <>
            <Button disabled={busy} variant="secondary" onClick={() => run(async () => {
              const s = await api<{ id: string }>("/settlements/generate", { body: { clusterId: p.clusterId, period: p.period } });
              if (s.id !== p.id) router.push(`/console/settlements/${s.id}`);
            })}>重新生成</Button>
            <Button disabled={busy} onClick={() => { if (confirm("出单后金额锁定并进入公示期，确定出单吗？")) run(() => api(`/settlements/${p.id}/issue`, { method: "POST" })); }}>出单并公示</Button>
          </>
        )}
        {p.isOperator && p.status === "issued" && (
          showVoid ? (
            <span className="flex flex-1 flex-wrap items-center gap-2">
              <Input aria-label="作废原因" className="min-w-48 flex-1" value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="作废原因（必填）" />
              <Button variant="danger" disabled={busy} onClick={() => run(() => api(`/settlements/${p.id}/void`, { body: { reason: voidReason } }))}>确认作废</Button>
              <Button variant="ghost" onClick={() => setShowVoid(false)}>取消</Button>
            </span>
          ) : <Button variant="secondary" onClick={() => setShowVoid(true)}>作废（重新生成新版本）</Button>
        )}
        {p.isReviewer && p.status === "issued" && (
          <Button disabled={busy || !!confirmBlocked} onClick={() => run(() => api(`/settlements/${p.id}/confirm`, { method: "POST" }))} title={confirmBlocked ?? undefined}>
            确认结算单{confirmBlocked ? `（${confirmBlocked}）` : ""}
          </Button>
        )}
        {p.canExport && (
          <>
            <a href={`/api/v1/settlements/${p.id}/export?format=xlsx`} className="inline-flex min-h-11 items-center rounded-lg border border-line bg-white px-4 no-underline hover:bg-brand-50">导出 Excel</a>
            <a href={`/api/v1/settlements/${p.id}/export?format=pdf`} className="inline-flex min-h-11 items-center rounded-lg border border-line bg-white px-4 no-underline hover:bg-brand-50">导出 PDF</a>
          </>
        )}
      </div>
      {err && <Notice tone="red" className="mt-3">{err}</Notice>}
    </Card>
  );
}

export interface LineView {
  id: string;
  payeeType: string;
  payee: string;
  bindingCode: string;
  elementTitle: string;
  revenueCode: string;
  amountCents: number;
  paidAt: string | null;
  payMethod: string | null;
  calc: unknown;
  canObject: boolean;
}

export function LinesPanel({ lines, canPay, settlementId }: { lines: LineView[]; canPay: boolean; settlementId: string }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [paidAt, setPaidAt] = useState(formatDate(new Date()));
  const [method, setMethod] = useState("bank");
  const [ev, setEv] = useState<UploadedFile[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const payable = lines.filter((l) => !l.paidAt && l.payeeType !== "fund");
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  if (lines.length === 0) return <p className="text-muted">没有分配行（可能所有收益都亏损或缺少凭证）。</p>;
  return (
    <div>
      {canPay && payable.length > 0 && (
        <Card className="mb-3 border-brand-500">
          <div className="font-bold">付款登记（平台不经手资金，线下付款后在此登记）</div>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <Button variant="secondary" onClick={() => setSel(new Set(payable.map((l) => l.id)))}>全选未付（{payable.length}）</Button>
            <Input type="date" aria-label="付款日期" className="w-44" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
            <Select aria-label="付款方式" className="w-36" value={method} onChange={(e) => setMethod(e.target.value)}>{Object.entries(PAY_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            <Button disabled={sel.size === 0} onClick={async () => {
              setErr(null);
              try { await api("/settlement-lines/payments", { body: { lineIds: [...sel], paidAt, method, evidenceFileId: ev[0]?.id ?? null } }); setSel(new Set()); setEv([]); router.refresh(); }
              catch (e) { setErr(errText(e)); }
            }}>登记已付款（{sel.size} 行）</Button>
          </div>
          <div className="mt-2"><Uploader value={ev} onChange={setEv} max={1} label="上传付款凭证（可选）" /></div>
          {err && <Notice tone="red" className="mt-2">{err}</Notice>}
        </Card>
      )}
      <ul className="space-y-2">
        {lines.map((l) => (
          <li key={l.id} className={cx("rounded-xl border bg-white p-3", sel.has(l.id) ? "border-brand-600" : "border-line")}>
            <div className="flex flex-wrap items-center gap-3">
              {canPay && !l.paidAt && l.payeeType !== "fund" && <input type="checkbox" aria-label={`选择 ${l.payee}`} className="h-5 w-5" checked={sel.has(l.id)} onChange={() => toggle(l.id)} />}
              <span className={cx("rounded px-2 py-0.5 text-sm", l.payeeType === "fund" ? "bg-[#fff4e0]" : "bg-[#eef0f2]")}>{label(PAYEE_TYPES, l.payeeType)}</span>
              <span className="min-w-0 flex-1 font-medium">{l.payee}<span className="ml-2 text-sm font-normal text-muted">{l.revenueCode} · {l.bindingCode} {l.elementTitle}</span></span>
              <span className="tabular text-lg font-bold">{formatMoney(l.amountCents)}</span>
              <span className="text-sm text-muted">{l.paidAt ? `${l.payMethod === "fund_transfer" ? "已划拨" : `已付·${label(PAY_METHODS, l.payMethod)}`} ${formatDate(l.paidAt)}` : "未付"}</span>
            </div>
            <details>
              <summary className="mt-1 cursor-pointer text-sm text-brand-700">查看算式</summary>
              <Formula calc={l.calc} />
            </details>
            {l.canObject && <div className="mt-2"><ObjectionForm settlementId={settlementId} lineId={l.id} /></div>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ResolveForm({ id }: { id: string }) {
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  return (
    <div className="mt-2">
      <Textarea rows={2} aria-label="回复内容" value={text} onChange={(e) => setText(e.target.value)} placeholder="回复内容；如需改金额，请作废当前版本后重新生成" />
      {err && <Notice tone="red" className="mt-1">{err}</Notice>}
      <Button className="mt-2" disabled={!text.trim()} onClick={async () => {
        try { await api(`/objections/${id}/resolve`, { body: { response: text } }); router.refresh(); } catch (e) { setErr(errText(e)); }
      }}>回复并标记已处理</Button>
    </div>
  );
}
