import type { NextRequest } from "next/server";
import { mpConfig } from "@/server/miniprogram/config";
import { applyMediaResult } from "@/server/miniprogram/content-check";
import { checkPushSignature, decryptPush, msgSignature } from "@/server/miniprogram/wechat";

/**
 * 微信消息推送回调（FR-MP-902）：接收图片 / 音频异步检测结果。必须校验微信签名。
 * 后台“开发管理 → 开发设置 → 消息推送”：URL 填 https://{域名}/api/v1/wx/media-check/callback，数据格式选 JSON。
 */
function sig(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  return { signature: sp.get("signature"), timestamp: sp.get("timestamp"), nonce: sp.get("nonce"), echostr: sp.get("echostr"), msgSignature: sp.get("msg_signature") };
}

const text = (s: string, status = 200) => new Response(s, { status, headers: { "Content-Type": "text/plain" } });

function parse(raw: string): Record<string, unknown> {
  const t = raw.trim();
  if (t.startsWith("{")) return JSON.parse(t);
  const out: Record<string, unknown> = {};
  const re = /<(\w+)>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([^<]*))<\/\1>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) out[m[1]] = m[2] ?? m[3] ?? "";
  const suggest = /<suggest>(?:<!\[CDATA\[)?(\w+)/.exec(t)?.[1];
  const label = /<label>(\d+)/.exec(t)?.[1];
  if (suggest) out.result = { suggest, label: Number(label) };
  return out;
}

export async function GET(req: NextRequest) {
  const q = sig(req);
  if (!checkPushSignature(mpConfig().msgToken, q)) return text("invalid signature", 403);
  return text(q.echostr ?? "");
}

export async function POST(req: NextRequest) {
  const c = mpConfig();
  const q = sig(req);
  if (!checkPushSignature(c.msgToken, q)) return text("invalid signature", 403);
  let msg: Record<string, unknown>;
  try {
    msg = parse(await req.text());
    if (msg.Encrypt) {
      if (!c.msgAesKey) return text("aes key not configured", 400);
      const enc = String(msg.Encrypt);
      if (q.msgSignature && msgSignature(c.msgToken, q.timestamp!, q.nonce!, enc) !== q.msgSignature) return text("invalid msg_signature", 403);
      msg = parse(decryptPush(c.msgAesKey, enc, c.appId));
    }
  } catch {
    return text("bad message", 400);
  }
  if (msg.Event === "wxa_media_check" && msg.trace_id) {
    const r = (msg.result ?? {}) as { suggest?: string; label?: number };
    const suggest = r.suggest === "risky" || r.suggest === "review" ? r.suggest : "pass";
    const found = await applyMediaResult(String(msg.trace_id), suggest, r.label);
    if (!found) console.warn("[wx] 收到未知 trace_id 的检测结果", msg.trace_id);
  }
  return text("success");
}
