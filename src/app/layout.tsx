import type { Metadata, Viewport } from "next";
// 标题字体随站点自托管（按 unicode-range 分片，浏览器只下载页面用到的字），答辩现场断外网也不受影响
import "@fontsource/noto-serif-sc/700.css";
import "@fontsource/noto-serif-sc/900.css";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { appBaseUrl } from "@/server/url";
import { RevealObserver } from "@/components/motion/reveal-observer";

export const metadata: Metadata = {
  metadataBase: new URL(appBaseUrl()),
  title: { default: "智绘乡音 · 联村品牌设计确权平台", template: "%s · 智绘乡音" },
  description: "村民交的一份素材，变成联村品牌的设计元素；扫码查到它来自哪个村，收益按季度算清楚、分回村集体和贡献者。",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1f5b43" };

// 大字模式在首帧前应用，避免闪烁（偏好存于本地；登录用户同时保存到账号）
const largeFontScript = `document.documentElement.classList.add('js');try{if(localStorage.getItem('largeFont')==='1')document.documentElement.dataset.large='1'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const demo = process.env.DEMO_MODE === "true";
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: largeFontScript }} />
      </head>
      <body className="paper-grain flex min-h-screen flex-col">
        {demo && (
          <div className="no-print bg-ink px-4 py-1 text-center text-sm text-[#f3e6c8]" role="status">
            <span className="mr-2 inline-block rounded-sm bg-seal px-1.5 text-xs font-bold text-white">演示</span>
            演示环境 · 标“演示”的收益与金额均为演示数据 · 验证码 123456
          </div>
        )}
        <SiteHeader />
        <div className="flex-1">{children}</div>
        <SiteFooter />
        <RevealObserver />
      </body>
    </html>
  );
}
