import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { appBaseUrl } from "@/server/url";

export const metadata: Metadata = {
  metadataBase: new URL(appBaseUrl()),
  title: { default: "智绘乡音 · 联村品牌设计确权平台", template: "%s · 智绘乡音" },
  description: "同源不同村，如何共品牌：素材—元素—村落唯一绑定，设计确权溯源，收益按季度结算公示。",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#2f6553" };

// 大字模式在首帧前应用，避免闪烁（偏好存于本地；登录用户同时保存到账号）
const largeFontScript = `try{if(localStorage.getItem('largeFont')==='1')document.documentElement.dataset.large='1'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const demo = process.env.DEMO_MODE === "true";
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: largeFontScript }} />
      </head>
      <body className="flex min-h-screen flex-col">
        {demo && (
          <div className="no-print bg-[#7a4a00] px-4 py-1 text-center text-sm text-white" role="status">
            演示环境 · 数据仅用于演示，验证码 123456
          </div>
        )}
        <SiteHeader />
        <div className="flex-1">{children}</div>
        <SiteFooter />
      </body>
    </html>
  );
}
