import Link from "next/link";

export const dynamic = "force-dynamic";

const tabs = [
  { href: "/me", label: "我的首页" },
  { href: "/me/materials/new", label: "提交素材" },
  { href: "/me/materials", label: "我的素材" },
  { href: "/me/earnings", label: "我的收益" },
  { href: "/me/messages", label: "消息" },
];

export default function MeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <nav className="no-print mb-5 flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1" aria-label="个人中心">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} className="min-h-11 shrink-0 rounded-lg px-3 py-2.5 no-underline hover:bg-brand-50">
            {t.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
