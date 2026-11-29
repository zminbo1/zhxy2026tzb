// AC-27 / AC-28 / AC-30 / NFR-05：四档宽度无横向滚动；大字模式正文 ≥ 18px；二维码可下载
import { expect, test } from "@playwright/test";

const widths = [360, 768, 1280, 1920];
const pages = ["/", "/units", "/units/louxia", "/works", "/trace/BD-005", "/notices", "/about", "/login"];

for (const w of widths) {
  test(`宽度 ${w}px 无横向滚动`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: w >= 1280 ? 1080 : 800 } });
    const page = await ctx.newPage();
    for (const p of pages) {
      await page.goto(p);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${p} @${w}px`).toBeLessThanOrEqual(0);
    }
    await ctx.close();
  });
}

test("大字模式：正文 ≥ 18px，布局不错位", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "大字模式" }).click();
  for (const p of ["/", "/trace/BD-005", "/login"]) {
    await page.goto(p);
    const size = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
    expect(size).toBeGreaterThanOrEqual(18);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  }
});

test("AC-01 / AC-02 / AC-03 溯源页、404 与二维码", async ({ page }) => {
  await page.goto("/trace/bd-005");
  await expect(page).toHaveURL(/BD-005$/);
  await expect(page.getByText("BD-005").first()).toBeVisible();
  await expect(page.getByText("“百亿笋”IP 视觉形象").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /楼下村/ }).first()).toBeVisible();
  await expect(page.getByText("种植户授权", { exact: true })).toBeVisible();
  await expect(page.getByText("本记录为设计确权记录").first()).toBeVisible();

  const r = await page.goto("/trace/BD-999");
  expect(r?.status()).toBe(404);
  await expect(page.getByPlaceholder("输入确权编号，如 BD-005")).toBeVisible();

  const qr = await page.request.get("/api/v1/public/trace/BD-005/qrcode?format=png");
  expect(qr.headers()["content-type"]).toBe("image/png");
  const svg = await page.request.get("/api/v1/public/trace/BD-005/qrcode?format=svg");
  expect(await svg.text()).toContain("<svg");
});

test("投屏 1920×1080 截图（首页 / 溯源页）", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  await page.goto("/");
  await page.screenshot({ path: "test-results/home-1920.png" });
  await page.goto("/trace/BD-005");
  await page.screenshot({ path: "test-results/trace-1920.png" });
  await ctx.close();
});
