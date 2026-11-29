import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "../db";
import { badRequest, forbidden, AppError } from "../errors";
import { audit } from "../audit";
import { getSmsProvider } from "./sms";
import { rateLimit } from "./rate-limit";

export const SESSION_COOKIE = "sid";
export const SESSION_DAYS = 30;
const CODE_TTL_MS = 5 * 60 * 1000;
const RESEND_MS = 60 * 1000;
const DAILY_LIMIT = 10;
export const DEMO_CODE = "123456";

export const isDemo = () => process.env.DEMO_MODE === "true";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const hashCode = (phone: string, code: string) => sha256(`${process.env.SESSION_SECRET ?? ""}:${phone}:${code}`);

export function normalizePhone(p: string): string {
  return String(p ?? "").replace(/\s|-/g, "");
}

export function assertPhone(p: string) {
  if (!/^1\d{10}$/.test(p)) throw badRequest("INVALID_PHONE", "请输入 11 位手机号");
}

/** FR-901：发送验证码（5 分钟有效，60 秒后可重发，每天最多 10 次） */
export async function sendSmsCode(phoneRaw: string, ip?: string | null) {
  const phone = normalizePhone(phoneRaw);
  assertPhone(phone);
  rateLimit(`sms-ip:${ip ?? "unknown"}`, 30, 60 * 60 * 1000);
  const now = Date.now();
  const last = await prisma.smsCode.findFirst({ where: { phone }, orderBy: { createdAt: "desc" } });
  if (last && now - last.createdAt.getTime() < RESEND_MS) {
    const wait = Math.ceil((RESEND_MS - (now - last.createdAt.getTime())) / 1000);
    throw new AppError(429, "SMS_TOO_FREQUENT", `请 ${wait} 秒后再试`, { wait });
  }
  const dayStart = new Date(now - 24 * 3600 * 1000);
  const count = await prisma.smsCode.count({ where: { phone, createdAt: { gte: dayStart } } });
  if (count >= DAILY_LIMIT) throw new AppError(429, "SMS_DAILY_LIMIT", "该手机号今日验证码次数已达上限");
  const code = isDemo() ? DEMO_CODE : String(randomBytes(4).readUInt32BE() % 1000000).padStart(6, "0");
  await prisma.smsCode.create({
    data: { phone, codeHash: hashCode(phone, code), expiresAt: new Date(now + CODE_TTL_MS), ip: ip ?? null },
  });
  try {
    await getSmsProvider().sendCode(phone, code);
  } catch (e) {
    console.error("[sms] 发送失败", e);
    throw new AppError(502, "SMS_SEND_FAILED", "验证码没有发出去，请稍后再试");
  }
  return { resendAfter: 60, demo: isDemo() };
}

function safeEq(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function verifyCode(phone: string, code: string): Promise<boolean> {
  if (isDemo() && code === DEMO_CODE) return true;
  // 提交微信审核用的专用账号（固定验证码；审核通过后清空这两个环境变量）
  const rp = process.env.REVIEW_ACCOUNT_PHONE;
  const rc = process.env.REVIEW_ACCOUNT_CODE;
  if (rp && rc && phone === rp && code === rc) return true;
  const rec = await prisma.smsCode.findFirst({
    where: { phone, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!rec || rec.attempts >= 5) return false;
  if (!safeEq(rec.codeHash, hashCode(phone, code))) {
    await prisma.smsCode.update({ where: { id: rec.id }, data: { attempts: { increment: 1 } } });
    return false;
  }
  await prisma.smsCode.update({ where: { id: rec.id }, data: { usedAt: new Date() } });
  return true;
}

/** 手机号 + 验证码登录；新手机号自动创建贡献者账号；代录入档案首次登录即激活 */
export async function login(phoneRaw: string, code: string, ip?: string | null) {
  const phone = normalizePhone(phoneRaw);
  assertPhone(phone);
  rateLimit(`login-ip:${ip ?? "unknown"}`, 60, 10 * 60 * 1000);
  rateLimit(`login-phone:${phone}`, 10, 10 * 60 * 1000);
  if (!/^\d{6}$/.test(String(code ?? ""))) throw badRequest("INVALID_CODE", "请输入 6 位验证码");
  if (!(await verifyCode(phone, code))) throw badRequest("INVALID_CODE", "验证码错误或已过期");

  const { user, isNew } = await activateUserByPhone(phone, ip);
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
  await prisma.session.create({ data: { id: sha256(token), userId: user.id, expiresAt } });
  const contributorOnly = user.roles.every((r) => r.role === "contributor");
  return { token, expiresAt, user, isNew, needsProfile: !user.realName || (contributorOnly && !user.unitId) };
}

/**
 * 手机号对应的账号：不存在则新建贡献者；代录入档案首次登录即激活（网站登录与小程序登录共用）。
 */
export async function activateUserByPhone(phone: string, ip?: string | null) {
  let user = await prisma.user.findUnique({ where: { phone }, include: { roles: true } });
  let isNew = false;
  if (user?.status === "disabled") throw forbidden("账号已停用，请联系管理员");
  if (!user) {
    isNew = true;
    user = await prisma.user.create({
      data: { phone, status: "active", roles: { create: { role: "contributor" } } },
      include: { roles: true },
    });
    await audit(prisma, { actorId: user.id, action: "user.register", entityType: "User", entityId: user.id, ip });
  } else {
    const needsContributor = !user.roles.some((r) => r.role === "contributor");
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        status: "active",
        lastLoginAt: new Date(),
        ...(needsContributor && user.status === "profile" ? { roles: { create: { role: "contributor" } } } : {}),
      },
      include: { roles: true },
    });
  }
  const contributorOnly = user.roles.every((r) => r.role === "contributor");
  return { user, isNew, needsProfile: !user.realName || (contributorOnly && !user.unitId) };
}

export async function userIdFromToken(token: string | undefined | null): Promise<string | null> {
  if (!token) return null;
  const s = await prisma.session.findUnique({ where: { id: sha256(token) } });
  if (!s) return null;
  if (s.expiresAt.getTime() < Date.now()) {
    await prisma.session.delete({ where: { id: s.id } }).catch(() => {});
    return null;
  }
  return s.userId;
}

export async function logout(token: string | undefined | null) {
  if (!token) return;
  await prisma.session.deleteMany({ where: { id: sha256(token) } });
}

export function cookieSecure(): boolean {
  const v = process.env.COOKIE_SECURE;
  if (v === "true") return true;
  if (v === "false") return false;
  return (process.env.APP_URL ?? "").startsWith("https://");
}
