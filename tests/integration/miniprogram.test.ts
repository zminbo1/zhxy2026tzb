/**
 * 微信小程序新增后端能力的集成测试（小程序 SRS 第 9 节、10.4 交付物要求至少覆盖
 * AC-MP-03、05、06、19、21、23、24）。微信接口使用模拟实现。
 */
import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { loadActor } from "@/server/auth/actor";
import { createDraft, getMaterial, removeRiskyFile, submitMaterial, townReview, updateDraft, villageReview, createContributorProfile } from "@/server/services/materials";
import { simpleUpload } from "@/server/services/files";
import { getMe, patchMe } from "@/server/services/me";
import { grantRole } from "@/server/services/admin";
import { confirmRebind, issueTokens, refreshTokens, userIdFromAccessToken, wxPhoneLogin, wxSession, wxSmsLogin } from "@/server/miniprogram/auth";
import { addQuota, dispatchWx, mpPathFromLink, templatesForScene, truncateField } from "@/server/miniprogram/subscribe";
import { applyMediaResult } from "@/server/miniprogram/content-check";
import { searchContributors, setContributorPhone, villageSummary } from "@/server/miniprogram/village";
import { MockWechatProvider, setWechat } from "@/server/miniprogram/wechat";
import { notify } from "@/server/notify";
import { actorByPhone, expectAppError, PHONES, resetDb, unitId } from "./helpers";

let wx: MockWechatProvider;

beforeEach(async () => {
  await resetDb();
  wx = new MockWechatProvider();
  setWechat(wx);
  process.env.DEMO_MEDIA_AUTO_PASS = "false";
});

const jpeg = () => sharp({ create: { width: 64, height: 48, channels: 3, background: "#7a9" } }).jpeg().toBuffer();
const mp3 = () => Buffer.concat([Buffer.from("ID3"), Buffer.alloc(4096, 7)]);

/** 用小程序登录（模拟）：device 决定 openid */
async function mpLogin(phone: string, device = `dev-${phone}`) {
  const r = await wxPhoneLogin({ loginCode: `mock:${device}`, phoneCode: `mock:${phone}` });
  expect(r.tokens).toBeTruthy();
  return (await loadActor(r.user!.id))!;
}

/** 贡献者在小程序走完四步提交 */
async function contributorSubmits(opts: { description?: string } = {}) {
  const a = await mpLogin(PHONES.contributor);
  const louxia = await unitId("louxia");
  const d = await createDraft(a, { unitId: louxia, type: "produce" });
  const f1 = await simpleUpload(a, { filename: "a.jpg", data: await jpeg() });
  const f2 = await simpleUpload(a, { filename: "b.jpg", data: await jpeg() });
  const f3 = await simpleUpload(a, { filename: "talk.mp3", data: mp3(), durationSec: 180 });
  await updateDraft(a, d.id, {
    title: "笋田照片和口述",
    description: opts.description ?? "我家的笋田，春天挖笋。",
    sourceNote: "本人拍摄",
    licenseLevel: "L2",
    attribution: "real",
    fileIds: [f1.id, f2.id, f3.id],
    agreed: true,
  });
  const m = await submitMaterial(a, d.id, { channel: "miniprogram" });
  return { a, m, files: [f1, f2, f3] };
}

describe("小程序登录与令牌", () => {
  it("AC-MP-01 网站已有的楼下村管理员用微信手机号登录：角色与网站一致", async () => {
    const r = await wxPhoneLogin({ loginCode: "mock:a", phoneCode: `mock:${PHONES.louxiaAdmin}` });
    expect(r.user!.roles.some((x) => x.role === "village_admin" && x.unitName === "楼下村")).toBe(true);
    expect(r.user!.phone).toBe(PHONES.louxiaAdmin);
    expect(await userIdFromAccessToken(r.tokens!.accessToken)).toBe(r.user!.id);
  });

  it("AC-MP-02 / FR-MP-103 静默登录：已绑定直接返回令牌，未绑定保持游客", async () => {
    expect(await wxSession({ loginCode: "mock:new-device" })).toEqual({ bound: false });
    await mpLogin(PHONES.contributor, "phone-x");
    const s = await wxSession({ loginCode: "mock:phone-x" });
    expect(s.bound).toBe(true);
    expect(s.user!.phone).toBe(PHONES.contributor);
  });

  it("AC-MP-03 手机号验证返回 1400001：提示改用短信，短信验证码可完成登录", async () => {
    expect(await wxPhoneLogin({ loginCode: "mock:b", phoneCode: "mock:1400001" })).toEqual({ fallback: "sms" });
    await expectAppError(wxSmsLogin({ loginCode: "mock:b", phone: "13900001111", smsCode: "000000" }), 400, "INVALID_CODE");
    const ok = await wxSmsLogin({ loginCode: "mock:b", phone: "13900001111", smsCode: "123456" });
    expect(ok.tokens!.accessToken).toBeTruthy();
    expect(ok.needProfile).toBe(true);
  });

  it("AC-MP-05 同一微信改用另一个手机号：先确认，确认后改绑并写审计日志，原账号不再自动登录", async () => {
    await mpLogin(PHONES.contributor, "shared");
    const r = await wxPhoneLogin({ loginCode: "mock:shared", phoneCode: "mock:13900003333" });
    expect(r.needRebind).toBe(true);
    expect(r.tokens).toBeUndefined();
    expect(r.currentPhoneMasked).toBe("138****0007");
    expect(r.newPhoneMasked).toBe("139****3333");
    expect((await wxSession({ loginCode: "mock:shared" })).user!.phone).toBe(PHONES.contributor);
    const c = await confirmRebind(r.rebindTicket!);
    expect(c.user!.phone).toBe("13900003333");
    expect(await prisma.auditLog.count({ where: { action: "wechat.rebind" } })).toBe(1);
    expect((await wxSession({ loginCode: "mock:shared" })).user!.phone).toBe("13900003333");
    await expectAppError(confirmRebind(r.rebindTicket!), 400, "TICKET_INVALID");
  });

  it("一个账号只绑定一个 openid：换手机登录同一号码后，旧手机不再静默登录", async () => {
    await mpLogin(PHONES.contributor, "old");
    await mpLogin(PHONES.contributor, "new");
    expect((await wxSession({ loginCode: "mock:old" })).bound).toBe(false);
    expect((await wxSession({ loginCode: "mock:new" })).bound).toBe(true);
  });

  it("刷新令牌每次换新并作废旧的；旧令牌重放吊销全部；角色变更后访问令牌失效", async () => {
    const a = await mpLogin(PHONES.contributor);
    const t1 = await issueTokens(a.id);
    const t2 = await refreshTokens(t1.refreshToken);
    expect(t2.refreshToken).not.toBe(t1.refreshToken);
    await expectAppError(refreshTokens(t1.refreshToken), 401);
    await expectAppError(refreshTokens(t2.refreshToken), 401);
    expect(await userIdFromAccessToken(t2.accessToken)).toBeNull();
    const t3 = await issueTokens(a.id);
    expect(await userIdFromAccessToken(t3.accessToken)).toBe(a.id);
    const admin = await actorByPhone(PHONES.admin);
    await grantRole(admin, { userId: a.id, role: "designer" });
    expect(await userIdFromAccessToken(t3.accessToken)).toBeNull();
  });

  it("AC-MP-06 登录结果不含 session_key / openid / AppSecret；他人手机号脱敏", async () => {
    const r = await wxPhoneLogin({ loginCode: "mock:z", phoneCode: `mock:${PHONES.louxiaAdmin}` });
    const json = JSON.stringify(r);
    expect(json).not.toMatch(/session_key|openid|secret/i);
    expect(json).not.toMatch(/mock_[0-9a-f]{24}/);
    const admin = (await loadActor(r.user!.id))!;
    const list = await searchContributors(admin, { q: "" });
    const s = JSON.stringify(list);
    expect(s).toContain("138****0007");
    expect(s).not.toMatch(/(?<!\d)1\d{10}(?!\d)/);
  });
});

describe("素材、内容安全与审核", () => {
  it("AC-MP-14 小程序提交：submitChannel = miniprogram；文件有签名地址", async () => {
    const { m } = await contributorSubmits();
    expect(m.status).toBe("submitted");
    expect(m.submitChannel).toBe("miniprogram");
    const admin = await mpLogin(PHONES.louxiaAdmin);
    const d = await getMaterial(admin, m.id);
    expect(d.mpFiles.length).toBe(3);
    expect(d.mpFiles[0].thumbUrl).toMatch(/\/api\/v1\/files\/.+\/download\?exp=\d+&sig=.+&variant=thumb/);
    expect(d.mpFiles[2].kind).toBe("audio");
    expect(d.mpFiles[2].durationSec).toBe(180);
    expect(wx.mediaRequests.length).toBe(3); // 2 张图 + 1 段音频
  });

  it("AC-MP-20 违规文本提交被拒；待确认文本允许提交并标“建议重点核对”", async () => {
    const a = await mpLogin(PHONES.contributor);
    const louxia = await unitId("louxia");
    const d = await createDraft(a, { unitId: louxia, type: "story" });
    await updateDraft(a, d.id, { title: "测试", description: "这里有违规测试文本", sourceNote: "本人", agreed: true });
    const e = await expectAppError(submitMaterial(a, d.id), 400, "CONTENT_RISKY");
    expect(e.message).toBe("内容可能不合规，请修改后再提交");
    expect((await prisma.material.findUniqueOrThrow({ where: { id: d.id } })).status).toBe("draft");
    await updateDraft(a, d.id, { description: "这里有待确认测试文本" });
    const m = await submitMaterial(a, d.id);
    expect(m.secFlag).toBe("review");
  });

  it("AC-MP-21 图片被判为风险：审核页打码；终审通过被拒，删除该文件后才能通过", async () => {
    const { m, files } = await contributorSubmits();
    const admin = await mpLogin(PHONES.louxiaAdmin);
    await villageReview(admin, m.id, { decision: "approve" });
    const check = await prisma.contentCheck.findFirstOrThrow({ where: { targetType: "file", targetId: files[0].id, traceId: { not: null } } });
    expect(await applyMediaResult(check.traceId!, "risky", 20002)).toBe(true);
    const reviewer = await actorByPhone(PHONES.reviewer);
    const d = await getMaterial(reviewer, m.id);
    expect(d.material.secFlag).toBe("risky");
    const risky = d.mpFiles.find((f) => f.id === files[0].id)!;
    expect(risky.masked).toBe(true);
    expect(risky.url).toBeNull();
    expect(d.secHints[0].level).toBe("danger");
    expect(await prisma.notification.count({ where: { type: "material.sec_risky", userId: admin.id } })).toBe(1);
    await expectAppError(townReview(reviewer, m.id, { decision: "approve" }), 409, "RISKY_FILE");
    await expectAppError(removeRiskyFile(reviewer, m.id, files[1].id), 403);
    await removeRiskyFile(reviewer, m.id, files[0].id);
    const ok = await townReview(reviewer, m.id, { decision: "approve" });
    expect(ok.status).toBe("in_library");
  });

  it("AC-MP-22 代录入没有授权凭证不能提交", async () => {
    const admin = await mpLogin(PHONES.louxiaAdmin);
    const louxia = await unitId("louxia");
    const p = await createContributorProfile(admin, { realName: "狮队老师傅", unitId: louxia });
    const d = await createDraft(admin, { unitId: louxia, type: "craft", isProxyEntry: true });
    await updateDraft(admin, d.id, { title: "老师傅讲狮队", description: "狮队的来历", sourceNote: "老师傅口述", contributors: [{ userId: p.id, sharePercent: 10000 }], agreed: true });
    const e = await expectAppError(submitMaterial(admin, d.id), 400, "SUBMIT_VALIDATION_FAILED");
    expect(e.message).toContain("代录入必须上传");
    const ev = await simpleUpload(admin, { filename: "consent.mp3", data: mp3() });
    await updateDraft(admin, d.id, { proxyEvidenceFileId: ev.id });
    expect((await submitMaterial(admin, d.id)).status).toBe("village_approved");
  });

  it("AC-MP-23 / FR-MP-404 本村只有一名管理员时代录入跳过村级初审；有第二名时只有第二名可初审", async () => {
    const admin = await mpLogin(PHONES.louxiaAdmin);
    const louxia = await unitId("louxia");
    const make = async () => {
      const p = await createContributorProfile(admin, { realName: `老人${Math.random().toString(36).slice(2, 6)}`, unitId: louxia });
      const d = await createDraft(admin, { unitId: louxia, type: "story", isProxyEntry: true });
      const ev = await simpleUpload(admin, { filename: "paper.jpg", data: await jpeg() });
      await updateDraft(admin, d.id, { title: "代录入的口述", description: "老人讲的老故事", sourceNote: "口述", contributors: [{ userId: p.id, sharePercent: 10000 }], proxyEvidenceFileId: ev.id, agreed: true });
      return submitMaterial(admin, d.id, { channel: "miniprogram" });
    };
    const one = await make();
    expect(one.status).toBe("village_approved");
    expect(one.villageReviewSkipped).toBe(true);
    const rec = await prisma.reviewRecord.findFirstOrThrow({ where: { targetId: one.id } });
    expect(rec).toMatchObject({ stage: "village", decision: "skipped", reason: "本村仅一名管理员，已跳过村级初审" });
    // 增加第二名村级管理员
    const sysAdmin = await actorByPhone(PHONES.admin);
    const second = await prisma.user.create({ data: { phone: "13800000099", realName: "楼下村第二管理员", unitId: louxia } });
    await grantRole(sysAdmin, { userId: second.id, role: "village_admin", unitId: louxia });
    const two = await make();
    expect(two.status).toBe("submitted");
    expect(two.villageReviewSkipped).toBe(false);
    await expectAppError(villageReview(admin, two.id, { decision: "approve" }), 403);
    const secondActor = (await loadActor(second.id))!;
    expect((await villageReview(secondActor, two.id, { decision: "approve" })).status).toBe("village_approved");
  });

  it("AC-MP-24 湖洋村管理员打开楼下村待审素材：403；村级接口限本村", async () => {
    const { m } = await contributorSubmits();
    const huyang = await mpLogin(PHONES.huyangAdmin);
    await expectAppError(getMaterial(huyang, m.id), 403);
    await expectAppError(villageReview(huyang, m.id, { decision: "approve" }), 403);
    await expectAppError(villageSummary(huyang, await unitId("louxia")), 403);
    await expectAppError(searchContributors(huyang, { unitId: await unitId("louxia") }), 403);
    const contributor = await actorByPhone(PHONES.contributor);
    await expectAppError(villageSummary(contributor), 403);
  });

  it("村级工作台概览与补录手机号", async () => {
    await contributorSubmits();
    const admin = await mpLogin(PHONES.louxiaAdmin);
    const s = await villageSummary(admin);
    expect(s.unitName).toBe("楼下村");
    expect(s.pendingReview).toBe(1);
    expect(s.reviewableByMe).toBe(1);
    const p = await createContributorProfile(admin, { realName: "无手机老人", unitId: await unitId("louxia") });
    const r = await setContributorPhone(admin, p.id, { phone: "13911112222" });
    expect(r.phoneMasked).toBe("139****2222");
    await expectAppError(setContributorPhone(admin, p.id, { phone: "13911113333" }), 409);
  });

  it("姓名修改也做文字检测", async () => {
    const a = await mpLogin(PHONES.contributor);
    await expectAppError(patchMe(a, { realName: "违规测试文本" }), 400, "CONTENT_RISKY");
    await patchMe(a, { largeFont: true });
    expect((await getMe(a))!.largeFont).toBe(true);
  });
});

describe("订阅消息", () => {
  it("AC-MP-18 / 19 同意订阅后初审通过发送微信通知；额度用完只写站内消息并记 skipped_no_quota", async () => {
    const { a, m } = await contributorSubmits();
    await addQuota(a.id, { review_result: "accept", material_used: "reject", settlement_notice: "ban" });
    const admin = await mpLogin(PHONES.louxiaAdmin);
    await villageReview(admin, m.id, { decision: "approve" });
    await dispatchWx();
    expect(wx.sent.length).toBe(1);
    expect(wx.sent[0].page).toBe(`pkg-account/material/index?id=${m.id}`);
    const second = await contributorSubmits();
    await villageReview(admin, second.m.id, { decision: "return", reason: "照片不清楚" });
    await dispatchWx();
    expect(wx.sent.length).toBe(1);
    const logs = await prisma.wxMessageLog.findMany({ where: { userId: a.id, templateKey: "review_result" }, orderBy: { sentAt: "asc" } });
    expect(logs.map((l) => l.status)).toEqual(["sent", "skipped_no_quota"]);
    expect(await prisma.notification.count({ where: { userId: a.id, type: "material.review" } })).toBe(2);
  });

  it("没有绑定微信的用户记 skipped_no_openid；投递不重复", async () => {
    const contributor = await actorByPhone(PHONES.contributor);
    await notify(prisma, [contributor.id], { type: "payment.registered", title: "收益已登记付款", link: "/me/earnings" });
    expect(await dispatchWx()).toBe(1);
    expect(await dispatchWx()).toBe(0);
    expect((await prisma.wxMessageLog.findFirstOrThrow({ where: { userId: contributor.id } })).status).toBe("skipped_no_openid");
  });

  it("模板场景、字段截断、链接映射", async () => {
    expect((await templatesForScene("submit_material"))!.map((t) => t.templateKey)).toEqual(["review_result", "material_used", "settlement_notice"]);
    expect(await templatesForScene("nope")).toBeNull();
    expect([...truncateField("thing1", "一二三四五六七八九十一二三四五六七八九十一二三")].length).toBe(20);
    expect(truncateField("phrase2", "初审通过了吗")).toBe("初审通过…");
    expect(mpPathFromLink("/trace/BD-005")).toBe("pages/trace/index?code=BD-005");
    expect(mpPathFromLink("/console/materials/x1", "material.village_approved")).toBe("pkg-town/review/index?id=x1");
    expect(mpPathFromLink("/console/materials/x1", "material.submitted")).toBe("pkg-village/review/index?id=x1");
  });
});
