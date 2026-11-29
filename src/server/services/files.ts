import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma, type Db } from "../db";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { hasRole, isVillageAdminOf, requireActor, type Actor } from "../auth/actor";
import { getStorage, uploadTmpDir } from "../storage";

export const PART_SIZE = 5 * 1024 * 1024; // 5 MB 一片；> 10 MB 的文件自然被分为多片
const MB = 1024 * 1024;

/** 上传白名单（FR-201 / NFR-09）：按扩展名判定类型，不信任客户端 MIME */
export const FILE_TYPES: Record<string, { mime: string; kind: "image" | "video" | "audio" | "document"; max: number }> = {
  jpg: { mime: "image/jpeg", kind: "image", max: 50 * MB },
  jpeg: { mime: "image/jpeg", kind: "image", max: 50 * MB },
  png: { mime: "image/png", kind: "image", max: 50 * MB },
  webp: { mime: "image/webp", kind: "image", max: 50 * MB },
  heic: { mime: "image/heic", kind: "image", max: 50 * MB },
  heif: { mime: "image/heif", kind: "image", max: 50 * MB },
  mp4: { mime: "video/mp4", kind: "video", max: 500 * MB },
  mov: { mime: "video/quicktime", kind: "video", max: 500 * MB },
  mp3: { mime: "audio/mpeg", kind: "audio", max: 200 * MB },
  m4a: { mime: "audio/mp4", kind: "audio", max: 200 * MB },
  amr: { mime: "audio/amr", kind: "audio", max: 200 * MB },
  wav: { mime: "audio/wav", kind: "audio", max: 200 * MB },
  pdf: { mime: "application/pdf", kind: "document", max: 100 * MB },
};

export function fileTypeOf(filename: string) {
  const ext = path.extname(filename).slice(1).toLowerCase();
  return FILE_TYPES[ext] ? { ext, ...FILE_TYPES[ext] } : null;
}

export async function createUpload(a: Actor | null, input: { filename: string; size: number }) {
  const actor = requireActor(a);
  const t = fileTypeOf(input.filename);
  if (!t) throw badRequest("FILE_TYPE_NOT_ALLOWED", "不支持的文件类型", { allowed: Object.keys(FILE_TYPES) });
  if (!Number.isInteger(input.size) || input.size <= 0) throw badRequest("FILE_SIZE_INVALID", "文件大小不合法");
  if (input.size > t.max) throw badRequest("FILE_TOO_LARGE", `文件过大，${t.kind === "video" ? "视频" : "该类型"}单个不超过 ${t.max / MB} MB`);
  const totalParts = Math.max(1, Math.ceil(input.size / PART_SIZE));
  cleanupStaleUploads().catch(() => {});
  const up = await prisma.upload.create({
    data: {
      userId: actor.id,
      filename: input.filename.slice(0, 200),
      mime: t.mime,
      size: input.size,
      partSize: PART_SIZE,
      totalParts,
    },
  });
  return { id: up.id, partSize: PART_SIZE, totalParts, receivedParts: [] as number[] };
}

async function getOwnUpload(actor: Actor, id: string) {
  const up = await prisma.upload.findUnique({ where: { id } });
  if (!up) throw notFound("上传任务不存在");
  if (up.userId !== actor.id) throw forbidden();
  return up;
}

export async function getUploadStatus(a: Actor | null, id: string) {
  const actor = requireActor(a);
  const up = await getOwnUpload(actor, id);
  return { id: up.id, partSize: up.partSize, totalParts: up.totalParts, receivedParts: up.receivedParts, status: up.status, fileId: up.fileId };
}

/** 接收一个分片（可重复上传同一片，幂等；支持断点续传） */
export async function putPart(a: Actor | null, id: string, n: number, data: Buffer) {
  const actor = requireActor(a);
  const up = await getOwnUpload(actor, id);
  if (up.status !== "uploading") throw conflict("UPLOAD_CLOSED", "上传任务已结束");
  if (!Number.isInteger(n) || n < 1 || n > up.totalParts) throw badRequest("PART_INVALID", "分片序号不合法");
  const expected = n < up.totalParts ? up.partSize : up.size - up.partSize * (up.totalParts - 1);
  if (data.length !== expected) throw badRequest("PART_SIZE_MISMATCH", `分片大小应为 ${expected} 字节`);
  const dir = path.join(uploadTmpDir(), up.id);
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `${n}.part.tmp`);
  await writeFile(tmp, data);
  const { rename } = await import("node:fs/promises");
  await rename(tmp, path.join(dir, `${n}.part`));
  await prisma.$executeRaw`
    UPDATE "Upload" SET "receivedParts" = ARRAY(SELECT DISTINCT x FROM unnest("receivedParts" || ${n}::int) AS x ORDER BY x),
    "updatedAt" = now() WHERE id = ${up.id}`;
  const fresh = await prisma.upload.findUniqueOrThrow({ where: { id: up.id } });
  return { receivedParts: fresh.receivedParts };
}

/** 合并分片：计算 SHA-256，图片生成缩略图与低清预览，写入对象存储 */
export async function completeUpload(a: Actor | null, id: string) {
  const actor = requireActor(a);
  const up = await getOwnUpload(actor, id);
  if (up.status === "completed" && up.fileId) return prisma.file.findUniqueOrThrow({ where: { id: up.fileId } });
  const missing: number[] = [];
  for (let i = 1; i <= up.totalParts; i++) if (!up.receivedParts.includes(i)) missing.push(i);
  if (missing.length) throw conflict("UPLOAD_INCOMPLETE", "还有分片未上传", { missing });

  const dir = path.join(uploadTmpDir(), up.id);
  const merged = path.join(dir, "merged");
  const hash = createHash("sha256");
  const out = createWriteStream(merged);
  const { readFile } = await import("node:fs/promises");
  for (let i = 1; i <= up.totalParts; i++) {
    const buf = await readFile(path.join(dir, `${i}.part`));
    hash.update(buf);
    if (!out.write(buf)) await new Promise<void>((r) => out.once("drain", () => r()));
  }
  await new Promise<void>((resolve, reject) => out.end((err?: Error | null) => (err ? reject(err) : resolve())));
  const st = await stat(merged);
  if (st.size !== up.size) throw conflict("UPLOAD_SIZE_MISMATCH", "合并后文件大小不一致");
  const sha256 = hash.digest("hex");
  const file = await storeLocalFile(actor, merged, { filename: up.filename, mime: up.mime, size: up.size, sha256, keyId: up.id });
  await prisma.upload.update({ where: { id: up.id }, data: { status: "completed", fileId: file.id } });
  await rm(dir, { recursive: true, force: true });
  return file;
}

/** 把本地临时文件写入对象存储并登记 File（分片合并、单次上传共用）；图片生成缩略图与低清预览 */
async function storeLocalFile(actor: Actor, localPath: string, p: { filename: string; mime: string; size: number; sha256: string; keyId: string; durationSec?: number | null }) {
  const t = fileTypeOf(p.filename)!;
  const datePrefix = new Date().toISOString().slice(0, 7);
  const storageKey = `files/${datePrefix}/${p.keyId}.${t.ext}`;
  const storage = getStorage();
  await storage.putFile(storageKey, localPath, p.mime);
  let thumbKey: string | null = null;
  let previewKey: string | null = null;
  if (t.kind === "image") {
    try {
      const sharp = (await import("sharp")).default;
      const thumb = await sharp(localPath).rotate().resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer();
      const preview = await sharp(localPath).rotate().resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
      thumbKey = `thumbs/${datePrefix}/${p.keyId}.jpg`;
      previewKey = `previews/${datePrefix}/${p.keyId}.jpg`;
      await storage.putBuffer(thumbKey, thumb, "image/jpeg");
      await storage.putBuffer(previewKey, preview, "image/jpeg");
    } catch (e) {
      console.warn(`[files] 无法为 ${p.filename} 生成缩略图：${(e as Error).message}`);
    }
  }
  return prisma.file.create({
    data: {
      storageKey,
      originalName: p.filename,
      mime: p.mime,
      size: p.size,
      sha256: p.sha256,
      thumbKey,
      previewKey,
      durationSec: p.durationSec ?? null,
      uploadedById: actor.id,
    },
  });
}

export const SIMPLE_UPLOAD_MAX = 10 * MB;

/** 小程序：≤ 10 MB 的文件单次上传（multipart）；更大的文件用分片接口（小程序 SRS 6.2） */
export async function simpleUpload(a: Actor | null, p: { filename: string; data: Buffer; durationSec?: number | null }) {
  const actor = requireActor(a);
  const t = fileTypeOf(p.filename);
  if (!t) throw badRequest("FILE_TYPE_NOT_ALLOWED", "不支持的文件类型", { allowed: Object.keys(FILE_TYPES) });
  if (!p.data.length) throw badRequest("FILE_SIZE_INVALID", "文件是空的");
  if (p.data.length > SIMPLE_UPLOAD_MAX) throw badRequest("FILE_TOO_LARGE", "超过 10 MB 的文件请用分片上传");
  const { randomUUID } = await import("node:crypto");
  const id = randomUUID();
  const dir = uploadTmpDir();
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `${id}.simple`);
  await writeFile(tmp, p.data);
  try {
    const sha256 = createHash("sha256").update(p.data).digest("hex");
    return await storeLocalFile(actor, tmp, { filename: p.filename.slice(0, 200), mime: t.mime, size: p.data.length, sha256, keyId: id, durationSec: p.durationSec });
  } finally {
    await rm(tmp, { force: true });
  }
}

/** 直接写入一个文件（种子脚本 / 系统生成的占位图使用） */
export async function storeBuffer(db: Db, buf: Buffer, filename: string, opts: { uploadedById?: string | null; isPublicPreview?: boolean } = {}) {
  const t = fileTypeOf(filename);
  if (!t) throw new Error(`不支持的文件类型：${filename}`);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const key = `files/seed/${sha256}.${t.ext}`;
  const storage = getStorage();
  await storage.putBuffer(key, buf, t.mime);
  let thumbKey: string | null = null;
  let previewKey: string | null = null;
  if (t.kind === "image") {
    try {
      const sharp = (await import("sharp")).default;
      thumbKey = `thumbs/seed/${sha256}.jpg`;
      previewKey = `previews/seed/${sha256}.jpg`;
      await storage.putBuffer(thumbKey, await sharp(buf).resize({ width: 480, height: 480, fit: "inside" }).jpeg({ quality: 80 }).toBuffer(), "image/jpeg");
      await storage.putBuffer(previewKey, await sharp(buf).resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer(), "image/jpeg");
    } catch {
      thumbKey = previewKey = null;
    }
  }
  return db.file.create({
    data: {
      storageKey: key,
      originalName: filename,
      mime: t.mime,
      size: buf.length,
      sha256,
      thumbKey,
      previewKey,
      uploadedById: opts.uploadedById ?? null,
      isPublicPreview: opts.isPublicPreview ?? false,
    },
  });
}

/** 把已上传的文件挂到业务对象上（只能挂自己上传、尚未挂载的文件） */
export async function attachFiles(
  db: Db,
  actor: Actor,
  fileIds: string[],
  owner: { ownerType: string; ownerId: string; purpose?: string },
) {
  const ids = [...new Set(fileIds)];
  if (!ids.length) return [];
  const files = await db.file.findMany({ where: { id: { in: ids } } });
  if (files.length !== ids.length) throw badRequest("FILE_NOT_FOUND", "部分文件不存在，请重新上传");
  for (const f of files) {
    const mine = f.uploadedById === actor.id || hasRole(actor, "admin");
    const free = !f.ownerType || (f.ownerType === owner.ownerType && f.ownerId === owner.ownerId);
    if (!mine || !free) throw forbidden("只能使用自己上传的文件");
  }
  await Promise.all(
    ids.map((id, i) =>
      db.file.update({
        where: { id },
        data: { ownerType: owner.ownerType, ownerId: owner.ownerId, purpose: owner.purpose ?? null, sortOrder: i },
      }),
    ),
  );
  return files;
}

/** 原始文件访问权限（FR-206：原始文件只对有权限的角色开放） */
export async function canReadOriginal(actor: Actor | null, fileId: string): Promise<boolean> {
  if (!actor) return false;
  const f = await prisma.file.findUnique({ where: { id: fileId } });
  if (!f) return false;
  if (f.uploadedById === actor.id) return true;
  if (hasRole(actor, "admin", "town_reviewer")) return true;
  switch (f.ownerType) {
    case "material":
    case "proxy_evidence": {
      const m = await prisma.material.findUnique({ where: { id: f.ownerId! }, include: { contributors: true } });
      if (!m) return false;
      if (isVillageAdminOf(actor, m.unitId)) return true;
      if (m.contributors.some((c) => c.userId === actor.id) || m.submittedById === actor.id) return true;
      if (f.ownerType === "material" && hasRole(actor, "designer") && m.status === "in_library") return true;
      if (f.ownerType === "material" && hasRole(actor, "operator") && m.status === "in_library") return true;
      return false;
    }
    case "element": {
      if (hasRole(actor, "designer", "operator")) return true;
      return false;
    }
    case "objection":
      return hasRole(actor, "operator");
    case "revenue":
    case "cost":
    case "payment":
    case "binding_evidence":
      return hasRole(actor, "operator");
    default:
      return false;
  }
}

export async function getFileOrThrow(id: string) {
  const f = await prisma.file.findUnique({ where: { id } });
  if (!f) throw notFound("文件不存在");
  return f;
}

let lastCleanup = 0;
/** 清理 7 天未完成的分片上传（临时文件与会话） */
export async function cleanupStaleUploads() {
  if (Date.now() - lastCleanup < 3600 * 1000) return;
  lastCleanup = Date.now();
  const stale = await prisma.upload.findMany({ where: { status: "uploading", updatedAt: { lt: new Date(Date.now() - 7 * 24 * 3600 * 1000) } }, take: 200 });
  for (const u of stale) {
    await rm(path.join(uploadTmpDir(), u.id), { recursive: true, force: true });
    await prisma.upload.update({ where: { id: u.id }, data: { status: "aborted" } });
  }
}
