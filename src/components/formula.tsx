import { centsToYuanString } from "@/lib/format";

interface Step { label: string; base: number; ratio: string; result: number }

/** 每条分配行的算式（来自 calcDetailJson，BR-508） */
export function Formula({ calc }: { calc: unknown }) {
  const c = calc as { revenueCode?: string; bindingCode?: string; I?: number; C?: number; D?: number; weightSource?: string; weight?: string; steps?: Step[][] };
  if (!c?.steps) return null;
  return (
    <div className="mt-1 rounded-lg bg-paper p-2 text-sm">
      <div className="tabular text-muted">
        收益 {c.revenueCode}：I = {centsToYuanString(c.I ?? 0)}，C = {centsToYuanString(c.C ?? 0)}，D = I − C = {centsToYuanString(c.D ?? 0)}；
        {c.bindingCode} 权重 {c.weight}（{c.weightSource === "manual" ? "手填" : c.weightSource === "usage" ? "按调用量" : "均分"}）
      </div>
      {c.steps.map((g, i) => (
        <div key={i} className="tabular mt-1">
          {g.map((s, j) => (
            <span key={j}>
              {j > 0 && " → "}
              {s.label}：{centsToYuanString(s.base)} × {s.ratio} = <b>{centsToYuanString(s.result)}</b>
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
