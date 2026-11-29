// 端到端：按演示脚本走完“提交 → 审核 → 绑定 → 登记收益 → 结算 → 公示 → 异议 → 确认 → 付款”
import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

const E2E_DB = process.env.E2E_DATABASE_URL ?? "postgresql://lianc:lianc@localhost:5432/lianc_e2e?schema=public";

// 1×1 以上的合法 PNG（纯色 64×64）
function png(seed: number): Buffer {
  // 用 sharp 生成更稳妥，这里直接构造一个最小合法 PNG
  const zlib = require("node:zlib") as typeof import("node:zlib");
  const w = 64, h = 64;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = (x * 4 + seed) & 255; raw[o + 1] = (y * 4) & 255; raw[o + 2] = seed & 255;
    }
  }
  const crc = (b: Buffer) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t: string, d: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

async function login(page: Page, phone: string, next = "/me") {
  await page.context().clearCookies();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("手机号").fill(phone);
  await page.getByLabel("验证码").fill("123456");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

test.describe.configure({ mode: "serial" });

let materialId = "";
let settlementUrl = "";
const title = `麻竹笋采收视频${Date.now() % 10000}`;

test("1 贡献者手机上四步提交素材（含拍照上传）", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await login(page, "13800000007", "/me/materials/new");
  await expect(page.getByRole("heading", { name: "提交素材" })).toBeVisible();
  await page.getByText("技艺", { exact: true }).click();
  await page.getByRole("button", { name: "下一步" }).click();
  await page.getByLabel("标题").fill(title);
  await page.getByLabel("描述").fill("采收、剥壳、晾晒的全过程，以及老人口述的种植故事。");
  await page.getByLabel("来源说明").fill("本人拍摄");
  await page.getByRole("button", { name: "下一步" }).click();
  await expect(page.getByRole("button", { name: /拍照/ })).toBeVisible();
  await page.getByTestId("file-input").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: png(7) });
  await expect(page.getByText("photo.png")).toBeVisible();
  await expect(page.getByRole("button", { name: "移除" })).toBeVisible(); // 上传完成
  await page.getByRole("button", { name: "下一步" }).click();
  // 第 4 步：授权
  await expect(page.getByText("L2 跨村复用")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0); // AC-27 无横向滚动
  await page.getByText("我确认这是我（或我们）的素材").click();
  await page.getByRole("button", { name: "提交审核" }).click();
  await page.waitForURL(/\/me\/materials\/[^/?]+\?submitted=1/);
  materialId = new URL(page.url()).pathname.split("/").pop()!;
  await expect(page.getByText("提交成功")).toBeVisible();
  await ctx.close();
});

test("2 村级初审 → 3 镇级终审入库", async ({ page }) => {
  await login(page, "13800000005", `/console/materials/${materialId}`);
  await page.goto(`/console/materials/${materialId}`);
  await page.getByRole("button", { name: "退回" }).click();
  await expect(page.getByText("退回原因必填")).toBeVisible(); // AC-08
  await page.getByRole("button", { name: "通过" }).click();
  await expect(page.getByText("待镇级终审").first()).toBeVisible();

  await login(page, "13800000002", `/console/materials/${materialId}`);
  await page.goto(`/console/materials/${materialId}`);
  await page.getByRole("button", { name: "通过" }).click();
  await expect(page.getByText("已入库").first()).toBeVisible();
});

test("4 设计师上传元素并发起绑定 → 5 镇级确认生成 BD-009", async ({ page }) => {
  await login(page, "13800000004", "/console/elements/new");
  await page.goto("/console/elements/new");
  await page.getByLabel("元素名称").fill("“笋娃”IP 形象（演示）");
  await page.getByPlaceholder("搜索已入库素材").fill(title);
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await page.getByTestId("file-input").first().setInputFiles({ name: "design.png", mimeType: "image/png", buffer: png(99) });
  await expect(page.getByRole("button", { name: "移除" })).toBeVisible(); // 上传完成
  await page.getByRole("button", { name: "保存元素" }).click();
  await page.waitForURL(/\/console\/elements\/(?!new)/);
  await page.getByRole("button", { name: "发起绑定" }).click();
  await expect(page.getByText("待确认").first()).toBeVisible();

  await login(page, "13800000002", "/console/bindings?status=pending");
  await page.goto("/console/bindings?status=pending");
  await page.getByRole("link", { name: "待生成" }).first().click();
  await page.getByRole("button", { name: "确认绑定并生成编号" }).click();
  await expect(page.getByRole("heading", { name: /BD-009/ })).toBeVisible();

  await page.goto("/trace/bd-009");
  await expect(page).toHaveURL(/\/trace\/BD-009$/);
  await expect(page.getByText("“笋娃”IP 形象（演示）").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /楼下村/ }).first()).toBeVisible();
  await expect(page.getByText("不具有著作权或商标登记效力").first()).toBeVisible();
});

test("6 运营登记使用 → 7 生成结算单（与表 7-10 一致）并出单", async ({ page }) => {
  page.on("dialog", (d) => d.accept());
  await login(page, "13800000003", "/console/usages");
  await page.goto("/console/usages");
  await page.getByRole("button", { name: "登记使用" }).click();
  await expect(page.getByText("已登记")).toBeVisible();

  await page.goto("/console/settlements");
  await page.getByLabel("季度").selectOption("2026Q4");
  await page.getByRole("button", { name: /一键生成/ }).click();
  await page.waitForURL(/\/console\/settlements\/.+/);
  settlementUrl = new URL(page.url()).pathname;
  await expect(page.getByText("¥80,000.00").first()).toBeVisible();
  await expect(page.getByText("¥32,000.00").first()).toBeVisible();
  await expect(page.getByText("¥3,200.00").first()).toBeVisible();
  await expect(page.getByText("¥28,800.00").first()).toBeVisible();
  await expect(page.getByText("¥24,000.00").first()).toBeVisible();
  await page.getByRole("button", { name: "出单并公示" }).click();
  await expect(page.getByText("公示中").first()).toBeVisible();

  const x = await page.request.get(`/api/v1${settlementUrl.replace("/console", "")}/export?format=xlsx`);
  expect(x.status()).toBe(200);
  expect(x.headers()["content-type"]).toContain("spreadsheetml");
  const p = await page.request.get(`/api/v1${settlementUrl.replace("/console", "")}/export?format=pdf`);
  expect(p.status()).toBe(200);
  expect((await p.body()).subarray(0, 4).toString()).toBe("%PDF");
});

test("8 公示栏只有汇总，没有个人姓名、金额和手机号（AC-05 / AC-06）", async ({ page }) => {
  await page.goto("/notices");
  await expect(page.getByText("¥80,000.00").first()).toBeVisible();
  const html = await page.content();
  expect(html).not.toContain("待补录");
  expect(html).not.toMatch(/1[3-9]\d{9}/);
  for (const path of ["/", "/trace/BD-005", "/units/louxia?tab=materials", "/api/v1/public/trace/BD-005", "/api/v1/public/notices", "/api/v1/public/works"]) {
    const r = await page.request.get(path);
    expect(await r.text()).not.toMatch(/1[3-9]\d{9}/);
  }
});

test("9 异议 → 处理 → 公示期满 → 确认 → 付款", async ({ page }) => {
  await login(page, "13800000005", settlementUrl);
  await page.goto(settlementUrl);
  await page.getByRole("button", { name: "提出异议" }).first().click();
  await page.getByLabel("异议内容").fill("请核对礼盒授权收入的凭证");
  await page.getByRole("button", { name: "提交异议" }).click();
  await expect(page.getByText("异议已提交")).toBeVisible();

  await login(page, "13800000002", settlementUrl);
  await page.goto(settlementUrl);
  await expect(page.getByRole("button", { name: /确认结算单（还有 1 条异议未处理）/ })).toBeDisabled(); // AC-18

  await login(page, "13800000003", "/console/objections");
  await page.goto("/console/objections");
  await page.getByLabel("回复内容").fill("凭证已在结算单附件中，金额无误");
  await page.getByRole("button", { name: "回复并标记已处理" }).click();
  await expect(page.getByText("没有异议")).toBeVisible();

  // 模拟公示期满
  const db = new PrismaClient({ datasourceUrl: E2E_DB });
  await db.settlement.update({ where: { id: settlementUrl.split("/").pop()! }, data: { publicityEndsAt: new Date(Date.now() - 1000) } });
  await db.$disconnect();

  await login(page, "13800000002", settlementUrl);
  await page.goto(settlementUrl);
  await page.getByRole("button", { name: "确认结算单" }).click();
  await expect(page.getByText("已确认").first()).toBeVisible();

  await login(page, "13800000003", settlementUrl);
  await page.goto(settlementUrl);
  await page.getByRole("button", { name: /全选未付/ }).click();
  await page.getByRole("button", { name: /登记已付款/ }).click();
  await expect(page.getByText("已付款").first()).toBeVisible();
});

test("10 无权限：湖洋村管理员调用接口审核楼下村素材 → 403（AC-09）", async ({ page }) => {
  await login(page, "13800000006", "/console");
  const r = await page.request.post(`/api/v1/materials/${materialId}/village-review`, { data: { decision: "approve" }, headers: { Origin: "http://localhost:3100" } });
  expect(r.status()).toBe(403);
  const anon = await page.request.post(`/api/v1/materials/${materialId}/village-review`, { data: { decision: "approve" }, headers: { Cookie: "" } });
  expect([401, 403]).toContain(anon.status());
});
