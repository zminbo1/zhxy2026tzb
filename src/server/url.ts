import type { NextRequest } from "next/server";

/** 生成绝对地址：优先使用 APP_URL（二维码印在实物上，必须是正式域名） */
export function absoluteUrl(req: NextRequest | null, path: string) {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  if (base) return `${base}${path}`;
  if (req) {
    const proto = req.headers.get("x-forwarded-proto") ?? "http";
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return `${proto}://${host}${path}`;
  }
  return path;
}

export function appBaseUrl() {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
