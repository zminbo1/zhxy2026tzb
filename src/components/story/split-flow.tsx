"use client";
import { useMemo, useState } from "react";
import { allocate } from "@/server/settlement/allocate";
import { formatMoney, parseYuanToCents } from "@/lib/format";
import type { StorySplit } from "@/server/services/story";

type Key = "I" | "C" | "D" | "A" | "peer" | "collective" | "contributor" | "operator" | "net" | "fund";

const COLORS: Record<string, string> = {
  D: "var(--color-gold)",
  A: "var(--color-river)",
  collective: "var(--color-flow-collective)",
  contributor: "var(--color-flow-contributor)",
  operator: "var(--color-flow-operator)",
  fund: "var(--color-flow-fund)",
  net: "var(--color-brand-500)",
};
const HATCH = "repeating-linear-gradient(135deg, #b8b1a0 0 6px, #d8d1c0 6px 12px)";

const pct = (bp: number) => `${(bp / 100).toFixed(2).replace(/\.?0+$/, "")}%`;
const yuan = (c: number) => formatMoney(c).replace(".00", "");
const ws = (s: StorySplit["weightSource"]) => (s === "manual" ? "手填权重" : s === "usage" ? "按调用量" : "均分");

/**
 * 收益分配“放大镜”：一行一行往下放大，每一段都能点开看算式。
 * 金额来自结算引擎（已公示结算单或试算），这里只负责展示；“换个金额”用同一个最大余额法函数现算。
 */
export function SplitFlow({ split, code, title, dark = false }: { split: StorySplit; code: string; title: string; dark?: boolean }) {
  const [sel, setSel] = useState<Key>("contributor");
  const s = split;
  const p = s.params;
  const unitNames = s.units.map((u) => u.name).join("、") || "所属村";

  const formulas: Record<Key, { label: string; amount: number; expr: string; note: string }> = {
    I: { label: "收益 I", amount: s.incomeCents, expr: `${s.revenueCode} = ${yuan(s.incomeCents)}`, note: `${s.revenueCategory}：${s.revenueDescription}` },
    C: { label: "成本 C", amount: s.costCents, expr: `C = ${yuan(s.costCents)}`, note: "直接成本 + 公共成本按收入占比分摊；没有凭证的成本不参与结算。" },
    D: { label: "可分配 D", amount: s.distributableCents, expr: `${yuan(s.incomeCents)} − ${yuan(s.costCents)} = ${yuan(s.distributableCents)}`, note: "D = I − C。亏损不分配、不结转。" },
    peer: { label: "同一笔收益里的其他作品", amount: s.distributableCents - s.bindingCents, expr: s.peers.filter((x) => x.code !== code).map((x) => `${x.code} ${yuan(x.amountCents)}`).join("；"), note: "这笔授权同时用到了几件作品，按权重拆开，各算各的村。" },
    A: { label: `本作品 ${code}`, amount: s.bindingCents, expr: `${yuan(s.distributableCents)} × ${s.weight}/${s.weightTotal} = ${yuan(s.bindingCents)}`, note: `拆分方式：${ws(s.weightSource)}（优先级：手填权重 > 调用量 > 均分）。` },
    collective: { label: `村集体（${unitNames}）`, amount: s.collectiveCents, expr: `${yuan(s.bindingCents)} × ${pct(p.collectiveBp)} = ${yuan(s.collectiveCents)}`, note: s.units.length > 1 ? `跨村共有，按份额拆给 ${s.units.map((u) => `${u.name} ${yuan(u.collectiveCents)}`).join("、")}。` : `作品 100% 归 ${unitNames}，村集体份额全部给 ${unitNames}。` },
    fund: { label: "社区文化发展基金", amount: s.fundCents, expr: `${yuan(s.collectiveCents)} × ${pct(p.fundBp)} = ${yuan(s.fundCents)}`, note: "从村集体份额中提取，专款用于本村文化传承；确认结算时自动记入基金台账。" },
    net: { label: "村集体实得", amount: s.collectiveNetCents, expr: `${yuan(s.collectiveCents)} − ${yuan(s.fundCents)} = ${yuan(s.collectiveNetCents)}`, note: "公示期满、异议处理完后确认，由运营主体线下付款并登记。" },
    contributor: { label: `贡献村民（${s.contributorHeads} 位）`, amount: s.contributorCents, expr: `${yuan(s.bindingCents)} × ${pct(p.contributorBp)} = ${yuan(s.contributorCents)}`, note: "先在来源素材之间均分，再按每份素材的贡献人占比分到人。个人金额只对本人和本村管理员可见，公示栏只公布合计。" },
    operator: { label: "运营主体", amount: s.operatorCents, expr: `${yuan(s.bindingCents)} × ${pct(p.operatorBp)} = ${yuan(s.operatorCents)}`, note: "覆盖设计、推广与渠道运营。" },
  };
  const f = formulas[sel];

  const dPart = s.incomeCents ? s.distributableCents / s.incomeCents : 1;
  const me = s.peers.findIndex((x) => x.code === code);
  const peerStart = s.peers.slice(0, Math.max(0, me)).reduce((a, x) => a + x.amountCents, 0) / (s.distributableCents || 1);
  const peerEnd = peerStart + s.bindingCents / (s.distributableCents || 1);
  const cPart = s.bindingCents ? s.collectiveCents / s.bindingCents : 0;

  const ink = dark ? "text-[#f3ecdc]" : "text-ink";
  const sub = dark ? "text-[#bfb6a3]" : "text-muted";

  return (
    <div className="grid gap-8 xl:grid-cols-[1.55fr_1fr]">
      <div className="min-w-0">
        <Row n="1" title="这一笔收益" sub={`${s.revenueCode} · ${s.period}`} dark={dark}>
          <Seg k="D" sel={sel} onSel={setSel} grow={dPart} color={COLORS.D} label="可分配 D" amount={s.distributableCents} />
          <Seg k="C" sel={sel} onSel={setSel} grow={1 - dPart} bg={HATCH} label="成本" amount={s.costCents} dark />
        </Row>
        <Funnel from={[0, dPart]} dark={dark} />
        <Row n="2" title="按作品拆开" sub={`${ws(s.weightSource)} · ${s.peers.length} 件作品`} dark={dark}>
          {s.peers.map((x) =>
            x.code === code ? (
              <Seg key={x.code} k="A" sel={sel} onSel={setSel} grow={x.amountCents} color={COLORS.A} label={x.code} amount={x.amountCents} />
            ) : (
              <Seg key={x.code} k="peer" sel={sel} onSel={setSel} grow={x.amountCents} bg={dark ? "#3a3833" : "#e2dccd"} label={x.code} amount={x.amountCents} dark={!dark} />
            ),
          )}
        </Row>
        <Funnel from={[peerStart, peerEnd]} dark={dark} />
        <Row n="3" title={`${code} 三方分配`} sub={`${pct(p.collectiveBp)} / ${pct(p.contributorBp)} / ${pct(p.operatorBp)}`} dark={dark}>
          <Seg k="collective" sel={sel} onSel={setSel} grow={p.collectiveBp} color={COLORS.collective} label="村集体" amount={s.collectiveCents} />
          <Seg k="contributor" sel={sel} onSel={setSel} grow={p.contributorBp} color={COLORS.contributor} label="贡献村民" amount={s.contributorCents} />
          <Seg k="operator" sel={sel} onSel={setSel} grow={p.operatorBp} color={COLORS.operator} label="运营主体" amount={s.operatorCents} />
        </Row>
        <Funnel from={[0, cPart]} dark={dark} />
        <Row n="4" title="村集体到账" sub={`文化基金 ${pct(p.fundBp)}`} dark={dark}>
          <Seg k="net" sel={sel} onSel={setSel} grow={s.collectiveNetCents} color={COLORS.net} label={`${unitNames} 实得`} amount={s.collectiveNetCents} />
          <Seg k="fund" sel={sel} onSel={setSel} grow={s.fundCents} color={COLORS.fund} label="基金" amount={s.fundCents} />
        </Row>
        <p className={`mt-4 text-sm ${sub}`}>点任意一段查看算式。每一次拆分都按最大余额法取整到分，各份之和与总额严格相等。</p>
      </div>

      <div className={`flex min-w-0 flex-col rounded-2xl p-5 sm:p-8 ${dark ? "bg-[#26241f] ring-1 ring-[#3a3833]" : "bg-card ring-1 ring-line"}`} aria-live="polite">
        <div className={`text-sm tracking-widest ${sub}`}>算式</div>
        <div className={`font-display mt-1 text-2xl font-black sm:text-3xl ${ink}`}>{f.label}</div>
        <div className="font-display tabular mt-4 text-[clamp(2.4rem,4vw,4.2rem)] leading-none font-black" style={{ color: COLORS[sel] ?? (dark ? "#f3ecdc" : "#1b1a17") }}>
          {formatMoney(f.amount)}
        </div>
        <div className={`tabular mt-4 rounded-lg px-4 py-3 font-mono text-base break-all sm:text-lg ${dark ? "bg-black/30 text-[#f3ecdc]" : "bg-paper text-ink"}`}>{f.expr}</div>
        <p className={`mt-3 ${sub}`}>{f.note}</p>
        <div className="mt-auto pt-6">
          <Calculator params={p} defaultCents={s.bindingCents} dark={dark} title={title} />
        </div>
      </div>
    </div>
  );
}

function Row({ n, title, sub, children, dark }: { n: string; title: string; sub: string; children: React.ReactNode; dark: boolean }) {
  return (
    <div className="reveal" style={{ ["--d" as string]: `${Number(n) * 120}ms` }}>
      <div className={`mb-2 flex items-baseline gap-3 ${dark ? "text-[#f3ecdc]" : "text-ink"}`}>
        <span className="font-display text-lg font-black text-seal">{n}</span>
        <span className="font-display text-lg font-bold">{title}</span>
        <span className={`text-sm ${dark ? "text-[#bfb6a3]" : "text-muted"}`}>{sub}</span>
      </div>
      <div className="flex h-16 gap-1 sm:h-[4.5rem]">{children}</div>
    </div>
  );
}

function Seg({ k, sel, onSel, grow, color, bg, label, amount, dark = false }: { k: Key; sel: Key; onSel: (k: Key) => void; grow: number; color?: string; bg?: string; label: string; amount: number; dark?: boolean }) {
  const active = sel === k;
  return (
    <button
      type="button"
      onClick={() => onSel(k)}
      aria-pressed={active}
      aria-label={`${label} ${formatMoney(amount)}，查看算式`}
      className={`group relative min-w-[3.25rem] overflow-hidden rounded-md px-2 text-left sm:px-3 transition-all duration-300 ${active ? "ring-4 ring-seal/70 ring-offset-2 ring-offset-transparent" : "hover:brightness-110"}`}
      style={{ flexGrow: Math.max(Math.round(grow * 10000) / 10000, 0.0001), flexBasis: 0, background: bg ?? color, color: dark ? "#1b1a17" : "#fff" }}
    >
      <span className="block truncate text-sm leading-tight opacity-90">{label}</span>
      <span className="tabular block truncate text-lg leading-tight font-bold sm:text-xl">{yuan(amount)}</span>
    </button>
  );
}

/** 两行之间的“放大”连接：上一行被选中的那一段展开成下一行的整行 */
function Funnel({ from, dark }: { from: [number, number]; dark: boolean }) {
  const r = (v: number) => Math.round(v * 10000) / 10000;
  const [a, b] = [r(from[0]), r(from[1])];
  return (
    <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="block h-7 w-full" aria-hidden>
      <polygon points={`${a * 100},0 ${b * 100},0 100,10 0,10`} fill={dark ? "#f3ecdc" : "#1b1a17"} opacity={dark ? 0.1 : 0.07} />
      <line x1={a * 100} y1="0" x2="0" y2="10" stroke={dark ? "#f3ecdc" : "#1b1a17"} strokeOpacity="0.25" strokeWidth="0.3" vectorEffect="non-scaling-stroke" />
      <line x1={b * 100} y1="0" x2="100" y2="10" stroke={dark ? "#f3ecdc" : "#1b1a17"} strokeOpacity="0.25" strokeWidth="0.3" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** “换个金额试试”：同一套参数、同一个最大余额法 */
function Calculator({ params, defaultCents, dark, title }: { params: StorySplit["params"]; defaultCents: number; dark: boolean; title: string }) {
  const [text, setText] = useState(String(Math.round(defaultCents / 100)));
  const cents = parseYuanToCents(text);
  const r = useMemo(() => {
    if (cents === null || cents <= 0) return null;
    const [c, v, o] = allocate(cents, [params.collectiveBp, params.contributorBp, params.operatorBp]);
    const [net, fund] = allocate(c, [10000 - params.fundBp, params.fundBp]);
    return { c, v, o, net, fund };
  }, [cents, params]);
  return (
    <div className={`rounded-xl p-4 ${dark ? "bg-black/25" : "bg-paper"}`}>
      <label htmlFor="calc-amt" className={`block text-sm ${dark ? "text-[#bfb6a3]" : "text-muted"}`}>
        换个金额试试：如果「{title}」分到
      </label>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input
          id="calc-amt"
          inputMode="decimal"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={`tabular min-h-11 w-36 rounded-lg border px-3 text-lg font-bold ${dark ? "border-[#4a463e] bg-[#1b1a17] text-[#f3ecdc]" : "border-line bg-card"}`}
        />
        <span className={dark ? "text-[#f3ecdc]" : ""}>元</span>
        {[1000, 10000, 100000].map((v) => (
          <button key={v} type="button" onClick={() => setText(String(v))} className={`min-h-11 rounded-full px-3 text-sm ${dark ? "bg-[#3a3833] text-[#f3ecdc]" : "bg-card ring-1 ring-line"}`}>
            {v >= 10000 ? `${v / 10000} 万` : v}
          </button>
        ))}
      </div>
      {r ? (
        <dl className={`tabular mt-3 grid grid-cols-2 gap-x-4 gap-y-1 ${dark ? "text-[#f3ecdc]" : ""}`}>
          <dt>村集体实得</dt><dd className="text-right font-bold" style={{ color: dark ? "#8fd1a8" : COLORS.collective }}>{formatMoney(r.net)}</dd>
          <dt>文化基金</dt><dd className="text-right font-bold" style={{ color: COLORS.fund }}>{formatMoney(r.fund)}</dd>
          <dt>贡献村民</dt><dd className="text-right font-bold" style={{ color: dark ? "#f0a59b" : COLORS.contributor }}>{formatMoney(r.v)}</dd>
          <dt>运营主体</dt><dd className="text-right font-bold">{formatMoney(r.o)}</dd>
        </dl>
      ) : (
        <p className="mt-2 text-sm text-seal">请输入大于 0 的金额，最多两位小数</p>
      )}
    </div>
  );
}
