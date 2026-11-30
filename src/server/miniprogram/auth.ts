/**
 * 小程序登录与令牌（小程序 SRS 第 3 节）
 * - 手机号是账号唯一标识（与网站一致），openid 只是绑定在账号上的一种登录方式。
 * - 访问令牌：HMAC 签名，2 小时，携带 tokenVersion；停用 / 角色变更 / 注销时 tokenVersion + 1 即全部失效。
 * - 刷新令牌：随机串只存哈希，30 天；每次刷新换发新的并作废旧的；旧令牌被重放时吊销该账号全部令牌。
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { prisma } from "../db";
import { AppError, badRequest, forbidden, unauthorized } from "../errors";
import { audit } from "../audit";
import { rateLimit } from "../auth/rate-limit";
import { activateUserByPhone, assertPhone, normalizePhone, verifyCode } from "../auth/session";
import { getMe } from "../services/me";
import { loadActor } from "../auth/actor";
import { mpConfig, secret } from "./config";
import { ERR_PHONE_QUOTA, getWechat, WechatError } from "./wechat";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const hmac = (s: string) => createHmac("sha256", secret()).update(s).digest("base64url");

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  /** 毫秒时间戳 */
  accessExpiresAt: number;
  refreshExpiresAt: number;
}

// ───────── 令牌 ─────────

function signAccess(userId: string, tokenVersion: number) {
  const exp = Math.floor(Date.now() / 1000) + mpConfig().accessTtlSec;
  const body = Buffer.from(JSON.stringify({ sub: userId, tv: tokenVersion, exp, typ: "mp" })).toString("base64url");
  return { token: `mp.${body}.${hmac(`mp.${body}`)}`, exp };
}

/** 校验 Bearer 访问令牌，返回用户 id；无效返回 null */
export async function userIdFromAccessToken(token: string): Promise<string | null> {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "mp") return null;
  const want = Buffer.from(hmac(`mp.${parts[1]}`));
  const got = Buffer.from(parts[2]);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  let p: { sub: string; tv: number; exp: number };
  try {
    p = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!p.sub || p.exp * 1000 < Date.now()) return null;
  const u = await prisma.user.findUnique({ where: { id: p.sub }, select: { tokenVersion: true, status: true } });
  if (!u || u.status === "disabled" || u.tokenVersion !== p.tv) return null;
  return p.sub;
}

export async function issueTokens(userId: string): Promise<TokenPair> {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { tokenVersion: true } });
  const access = signAccess(userId, u.tokenVersion);
  const refresh = randomBytes(32).toString("base64url");
  const refreshExpiresAt = new Date(Date.now() + mpConfig().refreshTtlSec * 1000);
  await prisma.refreshToken.create({ data: { userId, tokenHash: sha256(refresh), expiresAt: refreshExpiresAt } });
  return { accessToken: access.token, refreshToken: refresh, accessExpiresAt: access.exp * 1000, refreshExpiresAt: refreshExpiresAt.getTime() };
}

export async function refreshTokens(refreshToken: string, ip?: string | null): Promise<TokenPair> {
  rateLimit(`mp-refresh:${ip ?? "unknown"}`, 600, 3600 * 1000);
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken || "") } });
  if (!row) throw unauthorized("登录已失效");
  if (row.revokedAt) {
    // 已作废的令牌被再次使用：可能泄露，吊销该账号全部令牌
    await revokeAllTokens(row.userId);
    throw unauthorized("登录已失效");
  }
  if (row.expiresAt.getTime() < Date.now()) throw unauthorized("登录已过期");
  const u = await prisma.user.findUnique({ where: { id: row.userId } });
  if (!u || u.status === "disabled") throw unauthorized("账号不可用");
  const upd = await prisma.refreshToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: new Date() } });
  if (upd.count === 0) throw unauthorized("登录已失效");
  return issueTokens(row.userId);
}

export async function revokeRefreshToken(refreshToken: string) {
  await prisma.refreshToken.updateMany({ where: { tokenHash: sha256(refreshToken || ""), revokedAt: null }, data: { revokedAt: new Date() } });
}

/** 停用账号、角色变更、注销时调用（小程序 SRS 3.3） */
export async function revokeAllTokens(userId: string) {
  await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  await prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
}

// ───────── 登录 ─────────

export interface LoginResult {
  bound?: boolean;
  needRebind?: boolean;
  rebindTicket?: string;
  currentPhoneMasked?: string;
  newPhoneMasked?: string;
  tokens?: TokenPair;
  user?: Awaited<ReturnType<typeof getMe>>;
  needProfile?: boolean;
  fallback?: "sms";
}

export const maskPhone = (p?: string | null) => (p && p.length >= 7 ? `${p.slice(0, 3)}****${p.slice(-4)}` : "");

async function openidFrom(loginCode: string) {
  try {
    return await getWechat().code2Session(loginCode);
  } catch (e) {
    if (e instanceof WechatError) throw badRequest("WX_LOGIN_FAILED", "微信登录失败，请重试");
    throw e;
  }
}

async function result(userId: string): Promise<LoginResult> {
  const actor = await loadActor(userId);
  const me = await getMe(actor);
  return { tokens: await issueTokens(userId), user: me, needProfile: me?.needsProfile ?? false };
}

async function bind(userId: string, openid: string, unionid?: string) {
  const appId = mpConfig().appId;
  // 一个账号在本小程序同时只绑定一个 openid：先解除该账号上的其他 openid
  const other = await prisma.wechatIdentity.findFirst({ where: { appId, userId, NOT: { openid } } });
  if (other) {
    await prisma.wechatIdentity.delete({ where: { id: other.id } });
    await audit(prisma, { actorId: userId, action: "wechat.unbind_replaced", entityType: "User", entityId: userId });
  }
  await prisma.wechatIdentity.upsert({
    where: { appId_openid: { appId, openid } },
    create: { userId, appId, openid, unionid: unionid ?? null, lastLoginAt: new Date() },
    update: { lastLoginAt: new Date(), unionid: unionid ?? undefined },
  });
}

/** 把 openid 绑定到手机号对应账号；若该微信已绑定其他账号，返回改绑确认（第 3.2 节） */
async function bindAndLogin(openid: string, unionid: string | undefined, phone: string, ip?: string | null): Promise<LoginResult> {
  const appId = mpConfig().appId;
  const target = await prisma.user.findUnique({ where: { phone } });
  if (target?.status === "disabled") throw forbidden("账号已停用，请联系管理员");
  const current = await prisma.wechatIdentity.findUnique({ where: { appId_openid: { appId, openid } } });
  if (current && current.userId !== target?.id) {
    const old = await prisma.user.findUnique({ where: { id: current.userId } });
    const ticket = randomBytes(24).toString("base64url");
    await prisma.loginTicket.create({
      data: { id: sha256(ticket), kind: "rebind", payload: { openid, unionid: unionid ?? null, phone, fromUserId: current.userId }, expiresAt: new Date(Date.now() + 10 * 60 * 1000) },
    });
    return { needRebind: true, rebindTicket: ticket, currentPhoneMasked: maskPhone(old?.phone), newPhoneMasked: maskPhone(phone) };
  }
  const { user } = await activateUserByPhone(phone, ip);
  await bind(user.id, openid, unionid);
  return result(user.id);
}

export const sessionSchema = z.object({ loginCode: z.string().min(1) });
export const phoneLoginSchema = z.object({ loginCode: z.string().min(1), phoneCode: z.string().min(1) });
export const smsLoginSchema = z.object({ loginCode: z.string().min(1), phone: z.string(), smsCode: z.string() });

/** FR-MP-103 静默登录：openid 已绑定且账号正常时直接返回令牌，否则保持游客 */
export async function wxSession(input: z.input<typeof sessionSchema>, ip?: string | null): Promise<LoginResult> {
  const d = sessionSchema.parse(input);
  rateLimit(`mp-session:${ip ?? "unknown"}`, 1000, 3600 * 1000);
  const { openid } = await openidFrom(d.loginCode);
  const id = await prisma.wechatIdentity.findUnique({ where: { appId_openid: { appId: mpConfig().appId, openid } } });
  if (!id) return { bound: false };
  const u = await prisma.user.findUnique({ where: { id: id.userId } });
  if (!u || u.status !== "active") return { bound: false };
  await prisma.wechatIdentity.update({ where: { id: id.id }, data: { lastLoginAt: new Date() } });
  await prisma.user.update({ where: { id: u.id }, data: { lastLoginAt: new Date() } });
  return { bound: true, ...(await result(u.id)) };
}

/** FR-MP-101 手机号一键登录；余额不足（1400001）或其他失败时让前端改用短信 */
export async function wxPhoneLogin(input: z.input<typeof phoneLoginSchema>, ip?: string | null): Promise<LoginResult> {
  const d = phoneLoginSchema.parse(input);
  rateLimit(`mp-phone:${ip ?? "unknown"}`, 200, 3600 * 1000);
  const { openid, unionid } = await openidFrom(d.loginCode);
  let phone: string;
  try {
    phone = normalizePhone((await getWechat().getPhoneNumber(d.phoneCode)).phone);
  } catch (e) {
    if (e instanceof WechatError && e.errcode === ERR_PHONE_QUOTA) console.warn("[wx] 手机号快速验证余额不足（1400001），请在小程序后台充值");
    else console.warn("[wx] 手机号快速验证失败", e);
    return { fallback: "sms" };
  }
  if (!/^1\d{10}$/.test(phone)) return { fallback: "sms" };
  return bindAndLogin(openid, unionid, phone, ip);
}

/** FR-MP-102 短信验证码登录（复用网站验证码与限流） */
export async function wxSmsLogin(input: z.input<typeof smsLoginSchema>, ip?: string | null): Promise<LoginResult> {
  const d = smsLoginSchema.parse(input);
  const phone = normalizePhone(d.phone);
  assertPhone(phone);
  rateLimit(`login-ip:${ip ?? "unknown"}`, 60, 10 * 60 * 1000);
  rateLimit(`login-phone:${phone}`, 10, 10 * 60 * 1000);
  if (!(await verifyCode(phone, d.smsCode))) throw badRequest("INVALID_CODE", "验证码错误或已过期");
  const { openid, unionid } = await openidFrom(d.loginCode);
  return bindAndLogin(openid, unionid, phone, ip);
}

/** 确认改绑：当前微信改为登录新手机号账号，原账号不再自动登录（写审计日志） */
export async function confirmRebind(ticket: string, ip?: string | null): Promise<LoginResult> {
  const row = await prisma.loginTicket.findUnique({ where: { id: sha256(ticket || "") } });
  if (!row || row.kind !== "rebind" || row.usedAt || row.expiresAt.getTime() < Date.now()) throw badRequest("TICKET_INVALID", "确认已过期，请重新登录");
  const used = await prisma.loginTicket.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  if (used.count === 0) throw badRequest("TICKET_INVALID", "确认已过期，请重新登录");
  const p = row.payload as { openid: string; unionid: string | null; phone: string; fromUserId: string };
  const { user } = await activateUserByPhone(p.phone, ip);
  await prisma.wechatIdentity.deleteMany({ where: { appId: mpConfig().appId, openid: p.openid } });
  await bind(user.id, p.openid, p.unionid ?? undefined);
  await audit(prisma, { actorId: user.id, action: "wechat.rebind", entityType: "User", entityId: user.id, before: { userId: p.fromUserId }, after: { userId: user.id }, ip });
  return result(user.id);
}

/** 注销 / 停用时解除微信绑定并吊销令牌 */
export async function unbindWechat(userId: string) {
  await prisma.wechatIdentity.deleteMany({ where: { userId } });
  await revokeAllTokens(userId);
}

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}
