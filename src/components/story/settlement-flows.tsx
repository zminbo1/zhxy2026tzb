"use client";
import { useState } from "react";
import { SplitFlow } from "./split-flow";
import type { StorySplit } from "@/server/services/story";
import { formatMoney } from "@/lib/format";

export interface FlowItem {
  key: string;
  code: string;
  title: string;
  split: StorySplit;
}

/** 结算单里每一笔“收益 × 作品”的分配放大镜，点上面的标签切换 */
export function SettlementFlows({ items }: { items: FlowItem[] }) {
  const [k, setK] = useState(items[0]?.key);
  const cur = items.find((x) => x.key === k) ?? items[0];
  if (!cur) return null;
  return (
    <div>
      {items.length > 1 && (
        <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="选择作品">
          {items.map((x) => (
            <button
              key={x.key}
              type="button"
              role="tab"
              aria-selected={x.key === cur.key}
              onClick={() => setK(x.key)}
              className={`min-h-11 rounded-full px-4 text-left ring-1 ${x.key === cur.key ? "bg-ink text-paper ring-ink" : "bg-card ring-line hover:ring-ink"}`}
            >
              <span className="font-mono font-bold">{x.code}</span> {x.title.slice(0, 12)}
              <span className="tabular ml-2 text-sm opacity-80">{formatMoney(x.split.bindingCents).replace(".00", "")}</span>
            </button>
          ))}
        </div>
      )}
      <SplitFlow key={cur.key} split={cur.split} code={cur.code} title={cur.title} />
    </div>
  );
}
