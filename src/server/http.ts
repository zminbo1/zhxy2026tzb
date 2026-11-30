import { cookies, headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { AppError, badRequest, forbidden } from "./errors";
import { loadActor, type Actor } from "./auth/actor";
import { SESSION_COOKIE, userIdFromToken } from "./auth/session";
import { userIdFromAccessToken } from "./miniprogram/auth";

/**
 * 服务端组件 / 路由处理器中获取当前操作人。
 * 网站用 Cookie 会话；小程序用 Authorization: Bearer（小程序 SRS 6.1），两者走同一套角色与单元范围校验。
 */
export async function getActor(): Promise<Actor | null> {
  const h = await headers();
  const auth = h.get("authorization");
  let uid: string | null;
  if (auth?.startsWith("Bearer ")) {
    uid = await userIdFromAccessToken(auth.slice(7).trim());
  } else {
    const c = await cookies();
    uid = await userIdFromToken(c.get(SESSION_COOKIE)?.value);
  }
  if (!uid) return null;
  const actor = await loadActor(uid);
  if (actor) actor.ip = clientIp(h);
  return actor;
}

/** 请求来自小程序（X-Client: miniprogram），用于统计素材来源 */
export function isMiniprogram(req: NextRequest) {
  return (req.headers.get("x-client") ?? "").toLowerCase() === "miniprogram";
}

export function clientIp(h: Headers): string | null {
  const xf = h.get("x-forwarded-for");
  if (xf) return xf.split(",")[0].trim();
  return h.get("x-real-ip");
}

/** CSRF 防护：写操作校验 Origin / Sec-Fetch-Site（配合 SameSite=Lax Cookie） */
function checkCsrf(req: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  // Bearer 请求不带 Cookie，没有 CSRF 风险（小程序 SRS 6.1）
  if (req.headers.get("authorization")?.startsWith("Bearer ")) return;
  const site = req.headers.get("sec-fetch-site");
  if (site === "cross-site") throw forbidden("跨站请求被拒绝");
  const origin = req.headers.get("origin");
  if (!origin) return; // 非浏览器客户端（无 Cookie 跨站风险）
  const allowed = new Set<string>();
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (host) {
    allowed.add(`http://${host}`);
    allowed.add(`https://${host}`);
  }
  if (process.env.APP_URL) allowed.add(new URL(process.env.APP_URL).origin);
  if (!allowed.has(origin)) throw forbidden("来源校验失败");
}

export function errorResponse(e: unknown) {
  if (e instanceof AppError) {
    return NextResponse.json({ code: e.code, message: e.message, details: e.details ?? [] }, { status: e.status });
  }
  if (e instanceof ZodError) {
    return NextResponse.json(
      {
        code: "VALIDATION_FAILED",
        message: e.issues.map((i) => i.message).join("；"),
        details: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
      { status: 400 },
    );
  }
  console.error(e);
  return NextResponse.json({ code: "INTERNAL_ERROR", message: "服务器内部错误" }, { status: 500 });
}

type Ctx<P> = { params: Promise<P> };

/** 路由处理器包装：统一错误格式、CSRF 校验、注入操作人 */
export function route<P = Record<string, string>>(
  fn: (req: NextRequest, ctx: { params: P; actor: Actor | null }) => Promise<Response | unknown>,
) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      checkCsrf(req);
      const params = (await ctx.params) ?? ({} as P);
      const actor = await getActor();
      const result = await fn(req, { params, actor });
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export async function body<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw badRequest("INVALID_JSON", "请求体不是合法 JSON");
  }
  return schema.parse(json);
}

export function query(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const page = Math.max(1, parseInt(sp.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(sp.get("pageSize") ?? "20", 10) || 20));
  return { sp, page, pageSize, skip: (page - 1) * pageSize };
}
