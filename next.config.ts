import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  serverExternalPackages: ["sharp", "pdfkit", "exceljs", "@prisma/client"],
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
  // “扫普通链接二维码打开小程序”的校验文件放在域名根路径（FR-MP-802）
  async rewrites() {
    return [{ source: "/:file([A-Za-z0-9_-]+\\.txt)", destination: "/api/v1/wx/verify-file/:file" }];
  },
  async headers() {
    const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    return [
      { source: "/console/:path*", headers: noindex },
      { source: "/me/:path*", headers: noindex },
      { source: "/me", headers: noindex },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default nextConfig;
