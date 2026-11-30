import { createHmac } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile, copyFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

/** 对象存储接口（SRS 6.3）：本地磁盘 / 兼容 S3 的存储（阿里云 OSS、腾讯云 COS、MinIO） */
export interface StorageProvider {
  putFile(key: string, localPath: string, mime: string): Promise<void>;
  putBuffer(key: string, buf: Buffer, mime: string): Promise<void>;
  getBuffer(key: string): Promise<Buffer>;
  /** range 仅本地磁盘支持（视频、录音拖动播放） */
  getStream(key: string, range?: { start: number; end: number }): Promise<{ stream: ReadableStream; size?: number }>;
  delete(key: string): Promise<void>;
  /** 返回直连签名地址；返回 null 表示由应用自身代理下载 */
  presignedUrl(key: string, ttlSec: number, filename: string, mime: string): Promise<string | null>;
}

class LocalStorage implements StorageProvider {
  constructor(private root: string) {}
  private p(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(path.resolve(this.root))) throw new Error("非法存储路径");
    return full;
  }
  async putFile(key: string, localPath: string) {
    const f = this.p(key);
    await mkdir(path.dirname(f), { recursive: true });
    await copyFile(localPath, f);
  }
  async putBuffer(key: string, buf: Buffer) {
    const f = this.p(key);
    await mkdir(path.dirname(f), { recursive: true });
    await writeFile(f, buf);
  }
  async getBuffer(key: string) {
    return readFile(this.p(key));
  }
  async getStream(key: string, range?: { start: number; end: number }) {
    const f = this.p(key);
    const s = await stat(f);
    return { stream: Readable.toWeb(createReadStream(f, range)) as ReadableStream, size: s.size };
  }
  async delete(key: string) {
    await rm(this.p(key), { force: true });
  }
  async presignedUrl() {
    return null;
  }
}

class S3Storage implements StorageProvider {
  // 延迟加载 SDK，本地磁盘模式下不需要
  private clientP: Promise<{ client: import("@aws-sdk/client-s3").S3Client; sdk: typeof import("@aws-sdk/client-s3") }>;
  constructor(private bucket: string) {
    this.clientP = (async () => {
      const sdk = await import("@aws-sdk/client-s3");
      const client = new sdk.S3Client({
        region: process.env.S3_REGION ?? "auto",
        endpoint: process.env.S3_ENDPOINT || undefined,
        forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
        credentials: {
          accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
          secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
        },
      });
      return { client, sdk };
    })();
  }
  async putFile(key: string, localPath: string, mime: string) {
    const { client, sdk } = await this.clientP;
    const s = await stat(localPath);
    await client.send(
      new sdk.PutObjectCommand({ Bucket: this.bucket, Key: key, Body: createReadStream(localPath), ContentType: mime, ContentLength: s.size }),
    );
  }
  async putBuffer(key: string, buf: Buffer, mime: string) {
    const { client, sdk } = await this.clientP;
    await client.send(new sdk.PutObjectCommand({ Bucket: this.bucket, Key: key, Body: buf, ContentType: mime }));
  }
  async getBuffer(key: string) {
    const { client, sdk } = await this.clientP;
    const r = await client.send(new sdk.GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return Buffer.from(await r.Body!.transformToByteArray());
  }
  async getStream(key: string) {
    const { client, sdk } = await this.clientP;
    const r = await client.send(new sdk.GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return { stream: r.Body!.transformToWebStream(), size: r.ContentLength };
  }
  async delete(key: string) {
    const { client, sdk } = await this.clientP;
    await client.send(new sdk.DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
  async presignedUrl(key: string, ttlSec: number, filename: string, mime: string) {
    const { client, sdk } = await this.clientP;
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
    return getSignedUrl(
      client,
      new sdk.GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentType: mime,
        ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      }),
      { expiresIn: ttlSec },
    );
  }
}

let storage: StorageProvider | null = null;

export function getStorage(): StorageProvider {
  if (!storage) {
    if (process.env.STORAGE_DRIVER === "s3") {
      storage = new S3Storage(process.env.S3_BUCKET ?? "");
    } else {
      storage = new LocalStorage(path.resolve(process.env.STORAGE_LOCAL_DIR ?? "./data/storage"));
    }
  }
  return storage;
}

export function uploadTmpDir() {
  return path.resolve(process.env.UPLOAD_TMP_DIR ?? "./data/uploads");
}

// ───── 应用代理下载的短时效签名（本地磁盘模式） ─────

function secret() {
  return process.env.SESSION_SECRET ?? "dev-secret";
}

export type FileVariant = "original" | "thumb" | "preview";

export function signFileUrl(fileId: string, variant: FileVariant, ttlSec = 600, expOverride?: number) {
  const exp = expOverride ?? Math.floor(Date.now() / 1000) + ttlSec;
  const sig = createHmac("sha256", secret()).update(`${fileId}:${variant}:${exp}`).digest("base64url");
  return `/api/v1/files/${fileId}/download?exp=${exp}&sig=${sig}${variant === "original" ? "" : `&variant=${variant}`}`;
}

export function verifyFileSig(fileId: string, variant: string, exp: string | null, sig: string | null) {
  if (!exp || !sig) return false;
  if (parseInt(exp, 10) < Math.floor(Date.now() / 1000)) return false;
  const want = createHmac("sha256", secret()).update(`${fileId}:${variant}:${exp}`).digest("base64url");
  return want === sig;
}
