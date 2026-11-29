import Link from "next/link";
import { LEGAL_NOTICE } from "@/lib/labels";

export function SiteFooter() {
  return (
    <footer className="no-print mt-12 border-t border-line bg-white">
      <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted">
        <p className="font-medium text-ink">法律声明：{LEGAL_NOTICE}</p>
        <p className="mt-2">平台只记账、不经手资金；收益由运营主体和村集体线下支付，平台仅记录和公示。</p>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
          <Link href="/about" className="underline">关于与声明</Link>
          <Link href="/privacy" className="underline">隐私政策</Link>
          <Link href="/agreements/v1" className="underline">授权协议</Link>
          <Link href="/notices" className="underline">公示栏</Link>
        </p>
      </div>
    </footer>
  );
}
