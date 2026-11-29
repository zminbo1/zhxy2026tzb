import { route } from "@/server/http";
import { badRequest, notFound } from "@/server/errors";
import { requireRole } from "@/server/auth/actor";
import { rateLimit } from "@/server/auth/rate-limit";
import { prisma } from "@/server/db";
import { getStorage } from "@/server/storage";
import { getWechat } from "@/server/miniprogram/wechat";

/**
 * 小程序码（P1，FR-MP-805 / 806）：确权码 scene = 编号，村落码 scene = u:{slug}。
 * 先查缓存，同一参数不重复生成。入口在工作台确权记录页的溯源二维码旁。
 */
export const GET = route(async (req, { actor }) => {
  const a = requireRole(actor, "designer", "operator", "town_reviewer", "admin");
  const sp = req.nextUrl.searchParams;
  const type = sp.get("type");
  const key = (sp.get("key") ?? "").trim();
  let scene: string;
  let page: string;
  if (type === "trace") {
    const code = key.toUpperCase();
    const b = await prisma.binding.findUnique({ where: { code } });
    if (!b || !["active", "disabled"].includes(b.status)) throw notFound("确权编号不存在");
    scene = code;
    page = "pages/trace/index";
  } else if (type === "unit") {
    if (!/^[a-z0-9-]+$/.test(key) || !(await prisma.unit.findUnique({ where: { slug: key } }))) throw notFound("村落不存在");
    scene = `u:${key}`;
    page = "pkg-public/unit/index";
  } else {
    throw badRequest("TYPE_INVALID", "type 只能是 trace 或 unit");
  }
  if (scene.length > 32) throw badRequest("SCENE_TOO_LONG", "scene 超过 32 个字符（村落代号请用更短的英文或拼音）");
  const storage = getStorage();
  const cached = await prisma.wxaCode.findUnique({ where: { type_key: { type, key: scene } } });
  let buf: Buffer | null = null;
  if (cached) buf = await storage.getBuffer(cached.fileKey).catch(() => null);
  if (!buf) {
    rateLimit(`wxacode:${a.id}`, 30, 60 * 1000);
    buf = await getWechat().getUnlimitedQRCode({ scene, page });
    const fileKey = `wxacode/${type}-${scene.replace(/[^A-Za-z0-9-]/g, "_")}.png`;
    await storage.putBuffer(fileKey, buf, "image/png");
    await prisma.wxaCode.upsert({ where: { type_key: { type, key: scene } }, create: { type, key: scene, fileKey }, update: { fileKey } });
  }
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "image/png", "Content-Disposition": `attachment; filename="wxacode-${type}-${encodeURIComponent(key)}.png"` },
  });
});
