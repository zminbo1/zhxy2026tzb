import Link from "next/link";
import { UserNav } from "./user-nav";
import { LogoMark } from "./brand/seal";

const nav = [
  { href: "/", label: "首页" },
  { href: "/trace", label: "扫码溯源" },
  { href: "/works", label: "设计成果" },
  { href: "/units", label: "十村" },
  { href: "/notices", label: "收益公示" },
  { href: "/about", label: "关于" },
];

export function SiteHeader() {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-line/80 bg-paper/90 backdrop-blur">
      <div className="wrap flex items-center gap-4 py-2.5">
        <Link href="/" className="flex shrink-0 items-center gap-3 no-underline">
          <LogoMark size={42} />
          <span className="hidden leading-tight sm:block">
            <span className="font-display block text-[1.35rem] font-black tracking-wide">智绘乡音</span>
            <span className="block text-xs text-muted">联村品牌设计确权平台</span>
          </span>
        </Link>
        <nav className="hidden flex-1 items-center justify-center gap-1 lg:flex" aria-label="主导航">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-full px-4 py-2 text-[1.02rem] no-underline hover:bg-paper-2">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex flex-1 justify-end lg:flex-none">
          <UserNav nav={nav} />
        </div>
      </div>
    </header>
  );
}
