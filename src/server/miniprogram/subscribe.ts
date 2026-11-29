/**
 * 微信订阅消息（小程序 SRS 5.5）
 * - 额度：用户在小程序里同意订阅后上报，按“用户 × 模板”累加；每次发送成功减 1，为 0 时不发（FR-MP-502）。
 * - 发送：由站内通知触发（FR-MP-503）——notify() 先写站内消息并标记 wxState=pending，
 *   事务提交后由 dispatchWx() 异步投递；发送失败不影响业务；每次结果写 WxMessageLog。
 * - 个人金额不写进订阅消息正文；模板字段按类型截断（FR-MP-504）；模板 ID 与字段映射在后端配置。
 */
import { prisma } from "../db";
import { formatDateTime } from "@/lib/format";
import { mpConfig, SUBSCRIBE_SCENES, TEMPLATE_KEYS, type TemplateKey } from "./config";
import { getWechat, WechatError } from "./wechat";

/** 站内通知类型 → 订阅模板 */
export const NOTIFICATION_TEMPLATE: Record<string, TemplateKey> = {
  "material.review": "review_result",
  "binding.confirmed": "material_used",
  "settlement.issued": "settlement_notice",
  "objection.resolved": "objection_reply",
  "payment.registered": "payment",
  "material.submitted": "review_reminder",
};

/** 各模板的固定说明文字（不含金额） */
const REMARK: Record<TemplateKey, string> = {
  review_result: "点击查看审核详情",
  material_used: "你的素材已被设计使用",
  settlement_notice: "您有一笔分配已公示，点击查看",
  objection_reply: "运营方已回复，点击查看",
  payment: "收益已登记付款，点击查看",
  review_reminder: "本村有新素材等你初审",
};

/**
 * 模板字段映射：申请到模板后，按模板详情里的字段名配置（可用环境变量 WX_TPL_FIELDS_JSON 覆盖）。
 * {title} 通知标题、{result} 审核结果、{remark} 说明、{time} 时间。
 */
const DEFAULT_FIELDS: Record<TemplateKey, Record<string, string>> = {
  review_result: { thing1: "{title}", phrase2: "{result}", thing3: "{remark}", time4: "{time}" },
  material_used: { thing1: "{title}", thing2: "{remark}", time3: "{time}" },
  settlement_notice: { thing1: "{title}", thing2: "{remark}", time3: "{time}" },
  objection_reply: { thing1: "{title}", thing2: "{remark}", time3: "{time}" },
  payment: { thing1: "{title}", thing2: "{remark}", time3: "{time}" },
  review_reminder: { thing1: "{title}", thing2: "{remark}", time3: "{time}" },
};

function fieldConfig(): Record<TemplateKey, Record<string, string>> {
  const raw = mpConfig().templateFieldsJson;
  if (!raw) return DEFAULT_FIELDS;
  try {
    return { ...DEFAULT_FIELDS, ...JSON.parse(raw) };
  } catch {
    console.warn("[wx] WX_TPL_FIELDS_JSON 不是合法 JSON，使用默认字段映射");
    return DEFAULT_FIELDS;
  }
}

const LIMITS: [RegExp, number][] = [
  [/^thing\d+$/, 20],
  [/^short_thing\d+$/, 5],
  [/^phrase\d+$/, 5],
  [/^name\d+$/, 10],
  [/^character_string\d+$/, 32],
  [/^number\d+$/, 32],
  [/^letter\d+$/, 32],
  [/^symbol\d+$/, 5],
];

export function truncateField(field: string, value: string) {
  const limit = LIMITS.find(([re]) => re.test(field))?.[1];
  const chars = [...value];
  if (!limit || chars.length <= limit) return value;
  return chars.slice(0, limit - 1).join("") + "…";
}

export function buildTemplateData(key: TemplateKey, vars: Record<string, string>) {
  const out: Record<string, { value: string }> = {};
  for (const [field, tpl] of Object.entries(fieldConfig()[key] ?? {})) {
    let v = tpl.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
    if (!v) v = "-";
    out[field] = { value: truncateField(field, v) };
  }
  return out;
}

/** 网站链接 → 小程序页面路径（订阅消息点击直达；与小程序 utils/links.ts 一致） */
export function mpPathFromLink(link: string | null | undefined, type?: string): string {
  if (!link) return "pages/me/index";
  let m: RegExpExecArray | null;
  if ((m = /^\/me\/materials\/([^/?#]+)/.exec(link))) return `pkg-account/material/index?id=${m[1]}`;
  if (/^\/me\/earnings/.test(link)) return "pkg-account/earnings/index";
  if (/^\/me\/messages/.test(link)) return "pkg-account/messages/index";
  if ((m = /^\/trace\/([^/?#]+)/.exec(link))) return `pages/trace/index?code=${m[1]}`;
  if ((m = /^\/console\/materials\/([^/?#]+)/.exec(link))) {
    return type === "material.village_approved" ? `pkg-town/review/index?id=${m[1]}` : `pkg-village/review/index?id=${m[1]}`;
  }
  return "pages/me/index";
}

// ───────── 额度 ─────────

export async function templatesForScene(scene: string) {
  const keys = SUBSCRIBE_SCENES[scene];
  if (!keys) return null;
  const c = mpConfig();
  return keys.map((k) => ({ templateKey: k, templateId: c.templates[k] || (c.provider === "mock" ? `mock-${k}` : "") })).filter((x) => x.templateId);
}

/** 上报订阅弹窗结果：accept 累加 1；reject / ban 不计入 */
export async function addQuota(userId: string, results: Record<string, string>) {
  const accepted: string[] = [];
  for (const [key, r] of Object.entries(results)) {
    if (!TEMPLATE_KEYS.includes(key as TemplateKey) || r !== "accept") continue;
    await prisma.subscriptionQuota.upsert({
      where: { userId_templateKey: { userId, templateKey: key } },
      create: { userId, templateKey: key, remaining: 1 },
      update: { remaining: { increment: 1 } },
    });
    accepted.push(key);
  }
  const quotas = await prisma.subscriptionQuota.findMany({ where: { userId } });
  return { accepted, quotas: Object.fromEntries(quotas.map((q) => [q.templateKey, q.remaining])) };
}

// ───────── 投递 ─────────

let running: Promise<number> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** notify() 写入后调用：稍后（事务已提交）投递 */
export function scheduleWxDispatch(delayMs = 300) {
  if (process.env.WX_DISPATCH_DISABLED === "true") return;
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    dispatchWx().catch((e) => console.error("[wx] 投递订阅消息失败", e));
  }, delayMs);
  timer.unref?.();
}

/** 投递所有待发的订阅消息；返回处理条数。并发安全（行锁 SKIP LOCKED） */
export function dispatchWx(): Promise<number> {
  if (running) return running;
  running = (async () => {
    let total = 0;
    try {
      for (;;) {
        const batch = await prisma.$queryRaw<{ id: string; userId: string; type: string; title: string; body: string; link: string | null; createdAt: Date }[]>`
          UPDATE "Notification" SET "wxState" = 'processing'
          WHERE id IN (SELECT id FROM "Notification" WHERE "wxState" = 'pending' ORDER BY "createdAt" LIMIT 50 FOR UPDATE SKIP LOCKED)
          RETURNING id, "userId", type, title, body, link, "createdAt"`;
        if (!batch.length) break;
        for (const n of batch) {
          await deliver(n).catch((e) => console.error("[wx] 投递异常", e));
          await prisma.notification.update({ where: { id: n.id }, data: { wxState: "done" } });
          total++;
        }
      }
    } finally {
      running = null;
    }
    return total;
  })();
  return running;
}

async function deliver(n: { id: string; userId: string; type: string; title: string; body: string; link: string | null; createdAt: Date }) {
  const key = NOTIFICATION_TEMPLATE[n.type];
  if (!key) return;
  const c = mpConfig();
  const log = (status: string, errCode?: number, errMsg?: string) =>
    prisma.wxMessageLog.create({ data: { userId: n.userId, templateKey: key, notificationId: n.id, status, errCode: errCode ?? null, errMsg: errMsg ?? null } });
  const identity = await prisma.wechatIdentity.findFirst({ where: { userId: n.userId, appId: c.appId } });
  if (!identity) return log("skipped_no_openid");
  // FR-MP-407：同一管理员每天最多提醒一次
  if (key === "review_reminder") {
    const since = new Date(Date.now() - 24 * 3600 * 1000);
    const sent = await prisma.wxMessageLog.count({ where: { userId: n.userId, templateKey: key, status: "sent", sentAt: { gte: since } } });
    if (sent > 0) return log("skipped_daily_limit");
  }
  const templateId = c.templates[key] || (c.provider === "mock" ? `mock-${key}` : "");
  if (!templateId) return log("skipped_no_template");
  // 先原子扣减额度，再发送
  const dec = await prisma.subscriptionQuota.updateMany({ where: { userId: n.userId, templateKey: key, remaining: { gt: 0 } }, data: { remaining: { decrement: 1 } } });
  if (dec.count === 0) return log("skipped_no_quota");
  const result = n.type === "material.review" ? (/退回|未通过|驳回/.test(n.title) ? "需修改" : "已通过") : "";
  const remark = n.type === "material.review" && n.body ? n.body : REMARK[key];
  try {
    await getWechat().sendSubscribeMessage({
      openid: identity.openid,
      templateId,
      page: mpPathFromLink(n.link, n.type),
      data: buildTemplateData(key, { title: n.title, result, remark, time: formatDateTime(n.createdAt) }),
    });
    await log("sent");
  } catch (e) {
    const code = e instanceof WechatError ? e.errcode : -1;
    // 43101：用户已拒绝或额度用完——额度清零；其他错误把额度退回
    await prisma.subscriptionQuota.update({ where: { userId_templateKey: { userId: n.userId, templateKey: key } }, data: code === 43101 ? { remaining: 0 } : { remaining: { increment: 1 } } });
    await log("failed", code, e instanceof Error ? e.message.slice(0, 200) : String(e));
  }
}
