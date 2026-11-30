import Link from "next/link";
import { LEGAL_NOTICE } from "@/lib/labels";
import { LogoMark } from "./brand/seal";

export function SiteFooter() {
  return (
    <footer className="no-print mt-16 bg-ink text-[#e9e2d2]">
      <div className="wrap grid gap-8 py-10 md:grid-cols-[1.2fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            <LogoMark size={36} />
            <span className="font-display text-xl font-black">智绘乡音 · 联村品牌设计确权平台</span>
          </div>
          <p className="mt-4 max-w-2xl text-[#cfc6b3]">
            <span className="font-medium text-white">法律声明：</span>
            {LEGAL_NOTICE}
          </p>
          <p className="mt-2 text-[#cfc6b3]">平台只记账、不经手资金；收益由运营主体和村集体线下支付，平台仅记录和公示。</p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[#e9e2d2] md:justify-items-end">
          <div className="space-y-2">
            <Link href="/about" className="block underline-offset-4 hover:underline">关于与声明</Link>
            <Link href="/privacy" className="block underline-offset-4 hover:underline">隐私政策</Link>
            <Link href="/agreements/v1" className="block underline-offset-4 hover:underline">授权协议</Link>
          </div>
          <div className="space-y-2">
            <Link href="/notices" className="block underline-offset-4 hover:underline">公示栏</Link>
            <Link href="/trace" className="block underline-offset-4 hover:underline">溯源查询</Link>
            <Link href="/console" className="block underline-offset-4 hover:underline">工作台</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
