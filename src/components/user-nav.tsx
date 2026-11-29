"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface MeUser {
  id: string;
  realName: string;
  largeFont: boolean;
  roles: { role: string }[];
  unread: number;
  needsProfile: boolean;
}

function applyLarge(on: boolean) {
  if (on) document.documentElement.dataset.large = "1";
  else delete document.documentElement.dataset.large;
  try {
    localStorage.setItem("largeFont", on ? "1" : "0");
  } catch {}
}

export function UserNav({ nav }: { nav: { href: string; label: string }[] }) {
  const [me, setMe] = useState<MeUser | null | undefined>(undefined);
  const [large, setLarge] = useState(false);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    setLarge(document.documentElement.dataset.large === "1");
    fetch("/api/v1/me", { credentials: "same-origin" })
      .then((r) => r.json())
      .then((d) => {
        setMe(d.user ?? null);
        if (d.user) {
          let local: string | null = null;
          try {
            local = localStorage.getItem("largeFont");
          } catch {}
          if (local === null && d.user.largeFont) {
            applyLarge(true);
            setLarge(true);
          }
        }
      })
      .catch(() => setMe(null));
  }, [pathname]);

  useEffect(() => setOpen(false), [pathname]);

  async function toggleLarge() {
    const v = !large;
    setLarge(v);
    applyLarge(v);
    if (me) {
      fetch("/api/v1/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ largeFont: v }) }).catch(() => {});
    }
  }

  async function logout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    setMe(null);
    router.push("/");
    router.refresh();
  }

  const hasConsole = me?.roles.some((r) => r.role !== "contributor");

  return (
    <div className="flex items-center gap-1">
      <button type="button" onClick={toggleLarge} aria-pressed={large} className="min-h-11 rounded-lg px-3 text-sm hover:bg-brand-50" title="大字模式">
        {large ? "标准字号" : "大字模式"}
      </button>
      {me === undefined ? (
        <span className="w-16" />
      ) : me ? (
        <>
          <Link href="/me/messages" className="relative hidden min-h-11 items-center rounded-lg px-3 no-underline hover:bg-brand-50 sm:inline-flex">
            消息
            {me.unread > 0 && <span className="ml-1 rounded-full bg-[#a3362b] px-1.5 text-xs text-white">{me.unread}</span>}
          </Link>
          {hasConsole && (
            <Link href="/console" className="hidden min-h-11 items-center rounded-lg px-3 no-underline hover:bg-brand-50 sm:inline-flex">
              工作台
            </Link>
          )}
          <Link href="/me" className="hidden min-h-11 items-center rounded-lg px-3 no-underline hover:bg-brand-50 sm:inline-flex">
            我的
          </Link>
          <button type="button" onClick={logout} className="hidden min-h-11 rounded-lg px-3 hover:bg-brand-50 sm:inline-block">
            退出
          </button>
        </>
      ) : (
        <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="inline-flex min-h-11 items-center rounded-lg bg-brand-600 px-4 text-white no-underline">
          登录
        </Link>
      )}
      <button type="button" className="min-h-11 rounded-lg px-3 md:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>
        菜单
        {me && me.unread > 0 && <span className="ml-1 rounded-full bg-[#a3362b] px-1.5 text-xs text-white">{me.unread}</span>}
      </button>
      {open && (
        <div className="absolute top-full right-0 left-0 border-b border-line bg-white shadow-sm md:hidden">
          <nav className="mx-auto grid max-w-6xl grid-cols-2 gap-1 p-3" aria-label="移动端导航">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-lg px-3 py-3 no-underline hover:bg-brand-50">
                {n.label}
              </Link>
            ))}
            {me && (
              <>
                <Link href="/me" className="rounded-lg px-3 py-3 no-underline hover:bg-brand-50">我的</Link>
                <Link href="/me/messages" className="rounded-lg px-3 py-3 no-underline hover:bg-brand-50">消息 {me.unread > 0 ? `(${me.unread})` : ""}</Link>
                {hasConsole && <Link href="/console" className="rounded-lg px-3 py-3 no-underline hover:bg-brand-50">工作台</Link>}
                <button type="button" onClick={logout} className="rounded-lg px-3 py-3 text-left hover:bg-brand-50">退出登录</button>
              </>
            )}
          </nav>
        </div>
      )}
    </div>
  );
}
