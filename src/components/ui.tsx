// 基础界面组件（服务端 / 客户端通用，不含状态）
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "danger" | "ghost";
const btn: Record<Variant, string> = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 disabled:bg-brand-600/50",
  secondary: "bg-card text-ink border border-line hover:border-ink-2 hover:bg-paper disabled:opacity-50",
  danger: "bg-[#a3362b] text-white hover:bg-[#882c23] disabled:opacity-50",
  ghost: "text-brand-700 hover:bg-brand-50 disabled:opacity-50",
};
const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-lg px-4 min-h-11 font-medium transition-colors whitespace-nowrap disabled:cursor-not-allowed active:translate-y-px";

export function Button({ variant = "primary", className, ...p }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button {...p} className={cx(btnBase, btn[variant], className)} />;
}

export function LinkButton({ variant = "primary", className, ...p }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link {...p} className={cx(btnBase, btn[variant], "no-underline", className)} />;
}

export function Card({ className, children, ...p }: ComponentProps<"div">) {
  return (
    <div {...p} className={cx("rounded-xl border border-line bg-card p-4 sm:p-5", className)}>
      {children}
    </div>
  );
}

const tones = {
  gray: "bg-paper-2 text-ink-2",
  green: "bg-brand-50 text-brand-700 border border-brand-100",
  amber: "bg-gold-50 text-[#6f4a0e]",
  red: "bg-seal-50 text-[#8f2a20]",
  blue: "bg-[#e8f0fb] text-[#234a7a]",
};
export type Tone = keyof typeof tones;

export function Badge({ tone = "gray", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center rounded-md px-2 py-0.5 text-sm font-medium whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

export function PageHeader({ title, desc, actions }: { title: ReactNode; desc?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-[1.75rem] font-black leading-tight">{title}</h1>
        {desc && <div className="mt-1 text-muted">{desc}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Field({ label, hint, error, required, children, htmlFor }: { label: ReactNode; hint?: ReactNode; error?: string | null; required?: boolean; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="mb-4">
      <label htmlFor={htmlFor} className="mb-1.5 block font-medium">
        {label}
        {required && <span className="ml-1 text-[#a3362b]">*</span>}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-sm text-muted">{hint}</p>}
      {error && <p className="mt-1 text-sm text-[#a3362b]">{error}</p>}
    </div>
  );
}

const inputBase = "rounded-lg border border-line bg-card px-3 min-h-11 text-base focus:border-brand-500 focus:outline-none";
/** 调用方传了宽度类（w-24 等）时不再加 w-full，避免宽度冲突 */
const widthOf = (c?: string) => (c && /(^|\s)(w-|min-w-|flex-1)/.test(c) ? "" : "w-full");

export function Input(p: ComponentProps<"input">) {
  return <input {...p} className={cx(inputBase, widthOf(p.className), p.className)} />;
}

export function Textarea(p: ComponentProps<"textarea">) {
  return <textarea {...p} className={cx(inputBase, widthOf(p.className), "py-2 leading-relaxed", p.className)} />;
}

export function Select(p: ComponentProps<"select">) {
  return <select {...p} className={cx(inputBase, widthOf(p.className), "pr-8", p.className)} />;
}

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <table className={cx("w-full min-w-[560px] border-collapse text-left text-[0.95rem]", className)}>{children}</table>
    </div>
  );
}
export const Th = ({ children, className }: { children?: ReactNode; className?: string }) => (
  <th className={cx("border-b border-line bg-paper-2 px-3 py-2 font-semibold whitespace-nowrap", className)}>{children}</th>
);
export const Td = ({ children, className, colSpan }: { children?: ReactNode; className?: string; colSpan?: number }) => (
  <td colSpan={colSpan} className={cx("border-b border-line px-3 py-2 align-top", className)}>
    {children}
  </td>
);

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-line bg-card p-8 text-center text-muted">{children}</div>;
}

export function Stat({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-card p-4">
      <div className="text-sm text-muted">{label}</div>
      <div className="tabular font-display mt-1 text-3xl font-black">{value}</div>
      {sub && <div className="mt-0.5 text-sm text-muted">{sub}</div>}
    </div>
  );
}

export function Notice({ tone = "amber", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <div className={cx("rounded-lg px-4 py-3", tones[tone], className)}>{children}</div>;
}

export function Pager({ page, pageSize, total, href }: { page: number; pageSize: number; total: number; href: (p: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-center gap-3">
      {page > 1 && <LinkButton variant="secondary" href={href(page - 1)}>上一页</LinkButton>}
      <span className="text-muted">
        第 {page} / {pages} 页 · 共 {total} 条
      </span>
      {page < pages && <LinkButton variant="secondary" href={href(page + 1)}>下一页</LinkButton>}
    </div>
  );
}

/** 没有设计图时的中性占位（不使用真实人物照片或第三方品牌图案） */
export function Placeholder({ label, color = "#8A8F98", className }: { label?: string; color?: string; className?: string }) {
  return (
    <div className={cx("flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-paper-2", className)} role="img" aria-label={label ? `${label}（占位图）` : "占位图"}>
      <svg viewBox="0 0 120 90" className="h-full w-full">
        <rect x="8" y="8" width="104" height="74" fill="none" stroke={color} strokeWidth="1.5" strokeDasharray="5 4" />
        <circle cx="60" cy="40" r="14" fill={color} opacity="0.3" />
        <text x="60" y="70" textAnchor="middle" fontSize="7" fill="#5b6470">
          {label ?? "设计图待补"}
        </text>
      </svg>
    </div>
  );
}
