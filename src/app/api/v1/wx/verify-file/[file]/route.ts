import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { NextRequest } from "next/server";
import { mpConfig } from "@/server/miniprogram/config";

/**
 * “扫普通链接二维码打开小程序”的校验文件（FR-MP-802）。
 * next.config.ts 把根路径 /{文件名}.txt 重写到这里；内容来自环境变量，或放在 data/wx-verify/ 目录（无需重新部署）。
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const notFound = () => new Response("Not Found", { status: 404 });
  if (!/^[A-Za-z0-9_-]+\.txt$/.test(file)) return notFound();
  const c = mpConfig();
  if (c.verifyFileName && file === c.verifyFileName) return new Response(c.verifyFileContent, { headers: { "Content-Type": "text/plain" } });
  const p = path.resolve(process.env.WX_VERIFY_DIR ?? "./data/wx-verify", file);
  if (existsSync(p)) return new Response(readFileSync(p, "utf8").trim(), { headers: { "Content-Type": "text/plain" } });
  return notFound();
}
