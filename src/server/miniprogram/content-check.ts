/**
 * 内容安全（小程序 SRS 5.4）
 * - 文字（msgSecCheck，同步）：素材提交、异议提交、姓名和化名修改时检测；risky 拒绝，review 允许但标“建议重点核对”。
 * - 图片 / 音频（mediaCheckAsync，异步）：素材提交后发起；结果经消息推送回调回填；risky 文件打码，素材不能入库，直到删除该文件。
 * - 视频不走机器检测（审核页提示“视频未经机器检测，请完整观看”）。
 * - 检测接口需要 openid：用提交人的（代录入时即村级管理员本人）；网站提交没有 openid，记为“未经机器检测”，交人工审核。
 * - 微信接口出错按“待确认”处理，不阻断业务。
 */
import { prisma, type Db } from "../db";
import { badRequest } from "../errors";
import { notify } from "../notify";
import { mpConfig } from "./config";
import { mpFile, kindOfMime } from "./media";
import { getWechat, WechatError } from "./wechat";

export type TextResult = "pass" | "review" | "risky" | "pending";

export async function openidOf(userId: string): Promise<string | null> {
  const row = await prisma.wechatIdentity.findFirst({ where: { userId, appId: mpConfig().appId } });
  return row?.openid ?? null;
}

async function record(targetType: string, targetId: string, kind: string, result: string, traceId: string | null = null, label: string | null = null) {
  await prisma.contentCheck.create({ data: { targetType, targetId, kind, result, traceId, label } });
}

/** 场景值：1 资料；2 评论 */
export async function checkText(p: { userId: string; text: string; targetType: string; targetId: string; scene?: 1 | 2 }): Promise<TextResult> {
  const text = p.text.trim();
  if (!text) return "pass";
  const openid = await openidOf(p.userId);
  if (!openid) {
    await record(p.targetType, p.targetId, "text", "pending", null, "no_openid");
    return "pending";
  }
  let worst: TextResult = "pass";
  const chars = [...text];
  for (let i = 0; i < chars.length; i += 2500) {
    let r: TextResult;
    let label: string | null = null;
    let traceId: string | null = null;
    try {
      const res = await getWechat().msgSecCheck({ openid, content: chars.slice(i, i + 2500).join(""), scene: p.scene ?? 1 });
      r = res.suggest;
      label = res.label !== undefined ? String(res.label) : null;
      traceId = res.traceId ?? null;
    } catch (e) {
      r = "review";
      label = e instanceof WechatError ? `err_${e.errcode}` : "error";
    }
    await record(p.targetType, p.targetId, "text", r, traceId, label);
    if (r === "risky") return "risky";
    if (r === "review") worst = "review";
  }
  return worst;
}

/** FR-MP-901：风险内容拒绝提交 */
export async function assertTextOk(p: Parameters<typeof checkText>[0]) {
  const r = await checkText(p);
  if (r === "risky") throw badRequest("CONTENT_RISKY", "内容可能不合规，请修改后再提交");
  return r;
}

const MATERIAL_FILE_OWNERS = ["material", "proxy_evidence"];

/** 素材相关的全部文件（附件 + 代录入凭证） */
export function materialFilesWhere(materialId: string) {
  return { ownerType: { in: MATERIAL_FILE_OWNERS }, ownerId: materialId };
}

/** FR-MP-902：素材提交后，对每张图片、每段音频发起异步检测（在事务提交之后调用） */
export async function startMediaChecks(materialId: string, submitterId: string) {
  try {
    const files = await prisma.file.findMany({ where: materialFilesWhere(materialId) });
    const openid = await openidOf(submitterId);
    for (const f of files) {
      const kind = kindOfMime(f.mime);
      if (kind === "video" || kind === "document") {
        if (!f.secResult) await prisma.file.update({ where: { id: f.id }, data: { secResult: "not_applicable" } });
        continue;
      }
      if (f.secResult && !["pending", "unchecked"].includes(f.secResult)) continue; // 已检测过（如退回后重新提交）
      if (!openid) {
        await prisma.file.update({ where: { id: f.id }, data: { secResult: "unchecked" } });
        await record("file", f.id, kind, "pending", null, "no_openid");
        continue;
      }
      try {
        // 微信服务器需能访问：签名地址有效 24 小时；图片优先用缩略图（体积小，满足接口限制）
        const urls = await mpFile(f, { ttlSec: 24 * 3600 });
        const mediaUrl = kind === "image" ? (urls.previewUrl ?? urls.url!) : urls.url!;
        const { traceId } = await getWechat().mediaCheckAsync({ openid, mediaUrl, mediaType: kind === "audio" ? 1 : 2, scene: 1 });
        await prisma.file.update({ where: { id: f.id }, data: { secResult: "pending" } });
        await record("file", f.id, kind, "pending", traceId);
        if (getWechat().name === "mock" && mpConfig().demoMediaAutoPass) await applyMediaResult(traceId, "pass", 100);
      } catch (e) {
        await prisma.file.update({ where: { id: f.id }, data: { secResult: "review" } });
        await record("file", f.id, kind, "review", null, e instanceof WechatError ? `err_${e.errcode}` : "error");
      }
    }
    await recomputeSecFlag(prisma, materialId);
  } catch (e) {
    console.error("[sec] 发起媒体检测失败", e);
  }
}

/** 回填异步检测结果；risky 时通知本村管理员 */
export async function applyMediaResult(traceId: string, suggest: "pass" | "review" | "risky", label?: number) {
  const check = await prisma.contentCheck.findFirst({ where: { traceId, targetType: "file" }, orderBy: { checkedAt: "desc" } });
  if (!check) return false;
  await prisma.contentCheck.create({ data: { targetType: "file", targetId: check.targetId, kind: check.kind, traceId, result: suggest, label: label !== undefined ? String(label) : null } });
  const f = await prisma.file.findUnique({ where: { id: check.targetId } });
  if (!f) return true;
  await prisma.file.update({ where: { id: f.id }, data: { secResult: suggest } });
  if (f.ownerId && f.ownerType && MATERIAL_FILE_OWNERS.includes(f.ownerType)) {
    await recomputeSecFlag(prisma, f.ownerId);
    if (suggest === "risky") {
      const m = await prisma.material.findUnique({ where: { id: f.ownerId } });
      if (m) {
        const admins = await prisma.roleAssignment.findMany({ where: { role: "village_admin", unitId: m.unitId } });
        await notify(prisma, admins.map((a) => a.userId), {
          type: "material.sec_risky",
          title: `素材「${m.title}」有文件被判为风险`,
          body: "已在审核页打码，请核对并删除该文件后再继续审核",
          link: `/console/materials/${m.id}`,
        });
      }
    }
  }
  return true;
}

export async function recomputeSecFlag(db: Db, materialId: string) {
  const files = await db.file.findMany({ where: materialFilesWhere(materialId), select: { secResult: true } });
  const text = await db.contentCheck.findFirst({ where: { targetType: "material", targetId: materialId, kind: "text" }, orderBy: { checkedAt: "desc" } });
  let flag = "none";
  if (files.some((f) => f.secResult === "risky")) flag = "risky";
  else if (files.some((f) => f.secResult === "review") || text?.result === "review") flag = "review";
  await db.material.update({ where: { id: materialId }, data: { secFlag: flag } });
  return flag;
}

/** 审核页显示的机器检测提示 */
export async function secHints(materialId: string) {
  const files = await prisma.file.findMany({ where: materialFilesWhere(materialId), select: { mime: true, secResult: true } });
  const text = await prisma.contentCheck.findFirst({ where: { targetType: "material", targetId: materialId, kind: "text" }, orderBy: { checkedAt: "desc" } });
  const hints: { text: string; level: "danger" | "warn" | "info" }[] = [];
  if (files.some((f) => f.secResult === "risky")) hints.push({ text: "有文件被机器检测判为风险，已打码；删除该文件后才能入库", level: "danger" });
  if (text?.result === "review" || files.some((f) => f.secResult === "review")) hints.push({ text: "建议重点核对", level: "warn" });
  if (text?.result === "pending") hints.push({ text: "文字未经机器检测", level: "info" });
  if (files.some((f) => f.secResult === "unchecked")) hints.push({ text: "图片、录音未经机器检测（网站提交），请人工核对", level: "info" });
  if (files.some((f) => kindOfMime(f.mime) === "video")) hints.push({ text: "视频未经机器检测，请完整观看", level: "info" });
  if (files.some((f) => ["image", "audio"].includes(kindOfMime(f.mime)) && f.secResult === "pending")) hints.push({ text: "部分图片或录音还在检测中", level: "info" });
  return hints;
}
