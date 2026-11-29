import Link from "next/link";
import { UserNav } from "./user-nav";

const nav = [
  { href: "/", label: "首页" },
  { href: "/units", label: "村落" },
  { href: "/works", label: "设计成果" },
  { href: "/notices", label: "公示" },
  { href: "/about", label: "关于" },
];

export function SiteHeader() {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2">
        <Link href="/" className="flex shrink-0 items-center gap-2 font-bold no-underline">
          <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white">乡</span>
          <span className="hidden leading-tight sm:block">
            智绘乡音
            <span className="block text-xs font-normal text-muted">联村品牌设计确权平台</span>
          </span>
        </Link>
        <nav className="hidden flex-1 items-center gap-1 md:flex" aria-label="主导航">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2 no-underline hover:bg-brand-50">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex flex-1 justify-end md:flex-none">
          <UserNav nav={nav} />
        </div>
      </div>
    </header>
  );
}
