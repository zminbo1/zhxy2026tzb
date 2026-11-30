import { formatMoney } from "@/lib/format";

interface Step { label: string; base: number; ratio: string; result: number }

const yuan = (c: number) => formatMoney(c);

/** 每条分配行的算式（来自 calcDetailJson，BR-508）：一步一格，从可分配额一路算到这一行 */
export function Formula({ calc }: { calc: unknown }) {
  const c = calc as { revenueCode?: string; bindingCode?: string; I?: number; C?: number; D?: number; weightSource?: string; weight?: string; steps?: Step[][] };
  if (!c?.steps) return null;
  return (
    <div className="mt-2 rounded-xl bg-paper p-3 text-sm">
      <div className="tabular text-muted">
        收益 {c.revenueCode}：I = {yuan(c.I ?? 0)}，C = {yuan(c.C ?? 0)}，可分配 D = I − C = <b className="text-ink">{yuan(c.D ?? 0)}</b>；{c.bindingCode} 权重 {c.weight}（
        {c.weightSource === "manual" ? "手填" : c.weightSource === "usage" ? "按调用量" : "均分"}）
      </div>
      {c.steps.map((g, i) => (
        <ol key={i} className="tabular mt-2 flex flex-wrap items-center gap-1.5">
          {g.map((s, j) => (
            <li key={j} className="flex items-center gap-1.5">
              {j > 0 && <span aria-hidden className="text-seal">→</span>}
              <span className="rounded-lg bg-card px-2 py-1 ring-1 ring-line">
                <span className="block text-xs text-muted">{s.label}</span>
                {yuan(s.base)} × {s.ratio} = <b>{yuan(s.result)}</b>
              </span>
            </li>
          ))}
        </ol>
      ))}
    </div>
  );
}
