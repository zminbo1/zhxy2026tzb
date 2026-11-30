/**
 * WechatProvider：封装所有微信服务端能力（小程序 SRS 10.2）。
 * - real：调用 api.weixin.qq.com；access_token 用 stable_token 获取并缓存在数据库，多实例共享同一刷新入口。
 * - mock：WX_PROVIDER=mock（或演示模式默认）时使用：手机号码直接映射、内容安全一律通过（可配置违规词）、订阅消息只写日志。
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { prisma } from "../db";
import { appBaseUrl } from "../url";
import { mpConfig } from "./config";

export class WechatError extends Error {
  constructor(
    public errcode: number,
    public errmsg: string,
  ) {
    super(`wechat error ${errcode}: ${errmsg}`);
  }
}

/** 手机号快速验证余额不足（小程序 SRS 5.6） */
export const ERR_PHONE_QUOTA = 1400001;

export type SecSuggest = "pass" | "review" | "risky";

export interface WechatProvider {
  readonly name: "real" | "mock";
  code2Session(loginCode: string): Promise<{ openid: string; unionid?: string }>;
  getPhoneNumber(phoneCode: string): Promise<{ phone: string }>;
  msgSecCheck(p: { openid: string; content: string; scene: 1 | 2 | 3 | 4 }): Promise<{ suggest: SecSuggest; label?: number; traceId?: string }>;
  mediaCheckAsync(p: { openid: string; mediaUrl: string; mediaType: 1 | 2; scene: 1 | 2 | 3 | 4 }): Promise<{ traceId: string }>;
  sendSubscribeMessage(p: { openid: string; templateId: string; page: string; data: Record<string, { value: string }> }): Promise<void>;
  getUnlimitedQRCode(p: { scene: string; page: string }): Promise<Buffer>;
}

// ───────────── 模拟实现 ─────────────

export class MockWechatProvider implements WechatProvider {
  readonly name = "mock" as const;
  /** 测试 / 演示用：记录发出的订阅消息与检测请求 */
  readonly sent: { openid: string; templateId: string; page: string; data: Record<string, { value: string }> }[] = [];
  readonly mediaRequests: { traceId: string; mediaUrl: string; mediaType: number }[] = [];

  async code2Session(loginCode: string) {
    if (!loginCode) throw new WechatError(40029, "invalid code");
    // 演示前端用 "mock:{本机随机 ID}"，保证同一台设备 openid 稳定
    const seed = loginCode.startsWith("mock:") ? loginCode.slice(5) : loginCode;
    return { openid: "mock_" + createHash("sha256").update(seed).digest("hex").slice(0, 24) };
  }

  async getPhoneNumber(phoneCode: string) {
    if (mpConfig().demoPhoneBalanceEmpty) throw new WechatError(ERR_PHONE_QUOTA, "quota not enough");
    const m = /^mock:(\d+)$/.exec(phoneCode || "");
    if (!m) throw new WechatError(40029, "invalid code");
    if (m[1] === String(ERR_PHONE_QUOTA)) throw new WechatError(ERR_PHONE_QUOTA, "quota not enough");
    return { phone: m[1] };
  }

  async msgSecCheck(p: { content: string }) {
    const c = mpConfig();
    const traceId = "mock-" + randomBytes(8).toString("hex");
    if (c.demoRiskyWords.some((w) => p.content.includes(w))) return { suggest: "risky" as const, label: 20001, traceId };
    if (c.demoReviewWords.some((w) => p.content.includes(w))) return { suggest: "review" as const, label: 20002, traceId };
    return { suggest: "pass" as const, label: 100, traceId };
  }

  async mediaCheckAsync(p: { mediaUrl: string; mediaType: 1 | 2 }) {
    const traceId = "mock-" + randomBytes(8).toString("hex");
    this.mediaRequests.push({ traceId, mediaUrl: p.mediaUrl, mediaType: p.mediaType });
    return { traceId };
  }

  async sendSubscribeMessage(p: { openid: string; templateId: string; page: string; data: Record<string, { value: string }> }) {
    this.sent.push(p);
    console.info(`[wx:mock] 订阅消息（未真正发送）${p.templateId} → ${p.page}`);
  }

  async getUnlimitedQRCode(p: { scene: string; page: string }) {
    // 演示：用普通二维码代替小程序码，内容为对应网页地址
    const url = p.scene.startsWith("u:") ? `${appBaseUrl()}/units/${p.scene.slice(2)}` : `${appBaseUrl()}/trace/${p.scene}`;
    return QRCode.toBuffer(url, { type: "png", width: 430, margin: 2 });
  }
}

// ───────────── 正式实现 ─────────────

let inflight: Promise<string> | null = null;

async function accessToken(force = false): Promise<string> {
  const c = mpConfig();
  const key = `wx_access_token:${c.appId}`;
  if (!force) {
    const row = await prisma.kvCache.findUnique({ where: { key } });
    if (row && row.expiresAt.getTime() > Date.now() + 60_000) return row.value;
  }
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const res = await fetch(`${c.apiBase}/cgi-bin/stable_token`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ grant_type: "client_credential", appid: c.appId, secret: c.secret, force_refresh: force }),
      });
      const j = (await res.json()) as { access_token?: string; expires_in?: number; errcode?: number; errmsg?: string };
      if (!j.access_token) throw new WechatError(j.errcode ?? -1, j.errmsg ?? "stable_token failed");
      const expiresAt = new Date(Date.now() + (j.expires_in ?? 7200) * 1000);
      await prisma.kvCache.upsert({ where: { key }, create: { key, value: j.access_token, expiresAt }, update: { value: j.access_token, expiresAt } });
      return j.access_token;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export class RealWechatProvider implements WechatProvider {
  readonly name = "real" as const;

  private async call<T>(path: string, body: unknown, raw = false): Promise<T> {
    const c = mpConfig();
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await accessToken(attempt > 0);
      const res = await fetch(`${c.apiBase}${path}?access_token=${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const ct = res.headers.get("content-type") ?? "";
      if (raw && !ct.includes("json")) return Buffer.from(await res.arrayBuffer()) as unknown as T;
      const j = (await res.json()) as { errcode?: number; errmsg?: string };
      if ((j.errcode === 40001 || j.errcode === 42001) && attempt === 0) continue;
      if (j.errcode) throw new WechatError(j.errcode, j.errmsg ?? "");
      return j as T;
    }
    throw new WechatError(-1, "unreachable");
  }

  async code2Session(loginCode: string) {
    const c = mpConfig();
    const q = new URLSearchParams({ appid: c.appId, secret: c.secret, js_code: loginCode, grant_type: "authorization_code" });
    const res = await fetch(`${c.apiBase}/sns/jscode2session?${q}`);
    const j = (await res.json()) as { openid?: string; unionid?: string; errcode?: number; errmsg?: string };
    if (!j.openid) throw new WechatError(j.errcode ?? -1, j.errmsg ?? "jscode2session failed");
    // session_key 不落库、不返回
    return { openid: j.openid, unionid: j.unionid };
  }

  async getPhoneNumber(phoneCode: string) {
    const j = await this.call<{ phone_info: { purePhoneNumber: string; phoneNumber: string } }>("/wxa/business/getuserphonenumber", { code: phoneCode });
    return { phone: j.phone_info.purePhoneNumber || j.phone_info.phoneNumber };
  }

  async msgSecCheck(p: { openid: string; content: string; scene: 1 | 2 | 3 | 4 }) {
    const j = await this.call<{ result: { suggest: SecSuggest; label: number }; trace_id: string }>("/wxa/msg_sec_check", { content: p.content, version: 2, scene: p.scene, openid: p.openid });
    return { suggest: j.result.suggest, label: j.result.label, traceId: j.trace_id };
  }

  async mediaCheckAsync(p: { openid: string; mediaUrl: string; mediaType: 1 | 2; scene: 1 | 2 | 3 | 4 }) {
    const j = await this.call<{ trace_id: string }>("/wxa/media_check_async", { media_url: p.mediaUrl, media_type: p.mediaType, version: 2, scene: p.scene, openid: p.openid });
    return { traceId: j.trace_id };
  }

  async sendSubscribeMessage(p: { openid: string; templateId: string; page: string; data: Record<string, { value: string }> }) {
    await this.call("/cgi-bin/message/subscribe/send", { touser: p.openid, template_id: p.templateId, page: p.page, data: p.data, miniprogram_state: mpConfig().miniprogramState, lang: "zh_CN" });
  }

  async getUnlimitedQRCode(p: { scene: string; page: string }) {
    const v = mpConfig().wxacodeEnvVersion;
    return this.call<Buffer>("/wxa/getwxacodeunlimit", { scene: p.scene, page: p.page, check_path: v === "release", env_version: v, width: 430 }, true);
  }
}

let provider: WechatProvider | null = null;

export function getWechat(): WechatProvider {
  if (!provider) provider = mpConfig().provider === "mock" ? new MockWechatProvider() : new RealWechatProvider();
  return provider;
}

/** 测试用：替换实现 */
export function setWechat(p: WechatProvider | null) {
  provider = p;
}

// ───────────── 消息推送签名与解密 ─────────────

/** 明文模式签名：sha1(sort(token, timestamp, nonce)) */
export function checkPushSignature(token: string, q: { signature?: string | null; timestamp?: string | null; nonce?: string | null }) {
  if (!token || !q.signature || !q.timestamp || !q.nonce) return false;
  return createHash("sha1").update([token, q.timestamp, q.nonce].sort().join("")).digest("hex") === q.signature;
}

/** 安全模式签名：sha1(sort(token, timestamp, nonce, encrypt)) */
export function msgSignature(token: string, timestamp: string, nonce: string, encrypt: string) {
  return createHash("sha1").update([token, timestamp, nonce, encrypt].sort().join("")).digest("hex");
}

/** 安全模式解密（AES-256-CBC，PKCS#7 32 字节补位） */
export function decryptPush(aesKeyB64: string, encrypt: string, expectAppId: string) {
  const key = Buffer.from(aesKeyB64 + "=", "base64");
  const d = createDecipheriv("aes-256-cbc", key, key.subarray(0, 16));
  d.setAutoPadding(false);
  let buf = Buffer.concat([d.update(Buffer.from(encrypt, "base64")), d.final()]);
  buf = buf.subarray(0, buf.length - buf[buf.length - 1]);
  const len = buf.readUInt32BE(16);
  const msg = buf.subarray(20, 20 + len).toString("utf8");
  if (expectAppId && buf.subarray(20 + len).toString("utf8") !== expectAppId) throw new Error("appid mismatch");
  return msg;
}

/** 加密（仅测试与模拟回调使用） */
export function encryptPush(aesKeyB64: string, msg: string, appId: string) {
  const key = Buffer.from(aesKeyB64 + "=", "base64");
  const m = Buffer.from(msg, "utf8");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(m.length);
  let raw = Buffer.concat([randomBytes(16), len, m, Buffer.from(appId)]);
  const pad = 32 - (raw.length % 32);
  raw = Buffer.concat([raw, Buffer.alloc(pad, pad)]);
  const c = createCipheriv("aes-256-cbc", key, key.subarray(0, 16));
  c.setAutoPadding(false);
  return Buffer.concat([c.update(raw), c.final()]).toString("base64");
}
