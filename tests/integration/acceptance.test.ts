// 集成测试：SRS 9.2 / 9.3 验收用例（使用独立测试库 lianc_test）
import { beforeAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { prisma } from "@/server/db";
import type { Actor } from "@/server/auth/actor";
import { actorByPhone, expectAppError, PHONES, resetDb, unitId } from "./helpers";
import {
  adminUnlockEdit,
  createDraft,
  submitMaterial,
  townReview,
  updateDraft,
  villageReview,
} from "@/server/services/materials";
import { confirmBinding, createElement, disableBinding, requestBinding } from "@/server/services/bindings";
import { storeBuffer, createUpload, putPart, getUploadStatus, completeUpload, PART_SIZE } from "@/server/services/files";
import { createUsage, updateRevenue } from "@/server/services/revenues";
import {
  confirmSettlement,
  generateSettlement,
  getSettlement,
  issueSettlement,
  raiseObjection,
  registerPayments,
  resolveObjection,
  voidSettlement,
  type SettlementTotalsJson,
} from "@/server/services/settlements";
import { listPublicNotices, getTrace, listPublicWorks, getPublicUnit } from "@/server/services/public";
import { DEMO_REVENUE_DESC, placeholderPng } from "@/server/seed";
import { getStory } from "@/server/services/story";
import { taskPipeline } from "@/server/services/tasks";

let admin: Actor, reviewer: Actor, operator: Actor, designer: Actor, louxiaAdmin: Actor, huyangAdmin: Actor, contributor: Actor;
let reviewer2: Actor;

beforeAll(async () => {
  await resetDb();
  [admin, reviewer, operator, designer, louxiaAdmin, huyangAdmin, contributor] = await Promise.all(
    [PHONES.admin, PHONES.reviewer, PHONES.operator, PHONES.designer, PHONES.louxiaAdmin, PHONES.huyangAdmin, PHONES.contributor].map(actorByPhone),
  );
  const u = await prisma.user.create({ data: { phone: "13800000099", realName: "第二审核员", status: "active", roles: { create: { role: "town_reviewer" } } } });
  reviewer2 = (await (await import("@/server/auth/actor")).loadActor(u.id))!;
});

/** 贡献者提交一份完整素材，返回素材 id */
async function submitAsContributor(opts: { title?: string; level?: "L1" | "L2" | "L3"; shares?: number } = {}) {
  const louxia = await unitId("louxia");
  const m = await createDraft(contributor, { unitId: louxia, type: "craft" });
  const img = await storeBuffer(prisma, await placeholderPng(`MAT ${Math.random()}`), "photo.png", { uploadedById: contributor.id });
  await updateDraft(contributor, m.id, {
    title: opts.title ?? "麻竹笋采收视频",
    description: "采收、剥壳、晾晒的全过程，以及老人口述的种植故事。",
    sourceNote: "本人拍摄",
    licenseLevel: opts.level ?? "L2",
    attribution: "real",
    contributors: [{ userId: contributor.id, sharePercent: opts.shares ?? 10000 }],
    fileIds: [img.id],
    agreed: true,
  });
  return m.id;
}

async function toLibrary(id: string) {
  await submitMaterial(contributor, id);
  await villageReview(louxiaAdmin, id, { decision: "approve" });
  await townReview(reviewer, id, { decision: "approve" });
}

async function newElement(materialIds: string[], level: "L1" | "L2" | "L3", fileBuf?: Buffer) {
  const f = await storeBuffer(prisma, fileBuf ?? (await placeholderPng(`EL ${Math.random()}`)), "design.png", { uploadedById: designer.id });
  return createElement(designer, { title: `测试元素 ${Math.random().toString(36).slice(2, 6)}`, kind: "ip", intendedLevel: level, sourceMaterialIds: materialIds, previewFileIds: [f.id] });
}

describe("9.2 素材与确权", () => {
  it("AC-07 提交 → 村级初审 → 镇级终审，状态依次流转，贡献者收到两条通知", async () => {
    const id = await submitAsContributor();
    await submitMaterial(contributor, id);
    expect((await prisma.material.findUniqueOrThrow({ where: { id } })).status).toBe("submitted");
    await villageReview(louxiaAdmin, id, { decision: "approve" });
    expect((await prisma.material.findUniqueOrThrow({ where: { id } })).status).toBe("village_approved");
    await townReview(reviewer, id, { decision: "approve" });
    const m = await prisma.material.findUniqueOrThrow({ where: { id } });
    expect(m.status).toBe("in_library");
    expect(m.lockedAt).not.toBeNull();
    expect(m.code).toMatch(/^M-\d{4}-\d{4}$/);
    const notes = await prisma.notification.count({ where: { userId: contributor.id, type: "material.review", link: `/me/materials/${id}` } });
    expect(notes).toBe(2);
  });

  it("AC-08 村级管理员退回时不填原因 → 失败", async () => {
    const id = await submitAsContributor();
    await submitMaterial(contributor, id);
    const e = await expectAppError(villageReview(louxiaAdmin, id, { decision: "return", reason: "" }), 400, "REASON_REQUIRED");
    expect(e.message).toContain("原因必填");
  });

  it("AC-09 湖洋村管理员审核楼下村素材 → 403", async () => {
    const id = await submitAsContributor();
    await submitMaterial(contributor, id);
    await expectAppError(villageReview(huyangAdmin, id, { decision: "approve" }), 403);
  });

  it("AC-10 贡献人占比合计 90% → 提交失败", async () => {
    const id = await submitAsContributor({ shares: 9000 });
    await expectAppError(submitMaterial(contributor, id), 400, "SUBMIT_VALIDATION_FAILED");
  });

  it("AC-11 入库后修改所属单元：非管理员被拒绝；管理员须填理由并产生审计日志", async () => {
    const id = await submitAsContributor();
    await toLibrary(id);
    const huyang = await unitId("huyang");
    await expectAppError(updateDraft(contributor, id, { unitId: huyang }), 403);
    await expectAppError(adminUnlockEdit(louxiaAdmin, id, { reason: "x", unitId: huyang }), 403);
    await expect(adminUnlockEdit(admin, id, { reason: "", unitId: huyang })).rejects.toThrow();
    await adminUnlockEdit(admin, id, { reason: "村名登记错误", unitId: huyang });
    const log = await prisma.auditLog.findFirst({ where: { entityId: id, action: "material.unlock_edit" } });
    expect(log).not.toBeNull();
  });

  it("AC-12 L1 素材为预期用途 L3 的元素发起绑定 → LICENSE_LEVEL_INSUFFICIENT", async () => {
    const id = await submitAsContributor({ level: "L1" });
    await toLibrary(id);
    const e = await newElement([id], "L3");
    await expectAppError(requestBinding(designer, e.id), 400, "LICENSE_LEVEL_INSUFFICIENT");
  });

  it("AC-13 导入历史台账后，确认第一条新绑定 → BD-009；AC-16 审计日志只增不改", async () => {
    const id = await submitAsContributor({ level: "L3" });
    await toLibrary(id);
    const e = await newElement([id], "L3");
    const { binding } = await requestBinding(designer, e.id);
    const b = await confirmBinding(reviewer, binding.id, { authMethod: "grower" });
    expect(b.code).toBe("BD-009");
    expect(b.contentHash).toMatch(/^[0-9a-f]{64}$/);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: binding.id, action: "binding.confirm" } });
    await expect(prisma.auditLog.update({ where: { id: log.id }, data: { action: "tampered" } })).rejects.toThrow();
    await expect(prisma.auditLog.delete({ where: { id: log.id } })).rejects.toThrow();
    // 溯源可查
    const t = await getTrace("bd-009");
    expect(t?.units[0].name).toBe("楼下村");
  });

  it("AC-14 两个镇级审核员同时确认两条绑定 → 编号不重复", async () => {
    const ids = await Promise.all([submitAsContributor({ level: "L2" }), submitAsContributor({ level: "L2" })]);
    for (const id of ids) await toLibrary(id);
    const els = [await newElement([ids[0]], "L2"), await newElement([ids[1]], "L2")];
    const reqs = [await requestBinding(designer, els[0].id), await requestBinding(designer, els[1].id)];
    const [a, b] = await Promise.all([
      confirmBinding(reviewer, reqs[0].binding.id, { authMethod: "grower" }),
      confirmBinding(reviewer2, reqs[1].binding.id, { authMethod: "grower" }),
    ]);
    expect(a.code).not.toBe(b.code);
  });

  it("AC-15 与 active 元素相同的文件 → 疑似重复；未勾选“已核对”不能确认", async () => {
    const id = await submitAsContributor({ level: "L2" });
    await toLibrary(id);
    const same = await placeholderPng("SAME FILE");
    const e1 = await newElement([id], "L2", same);
    const r1 = await requestBinding(designer, e1.id);
    await confirmBinding(reviewer, r1.binding.id, { authMethod: "grower" });
    const e2 = await newElement([id], "L2", same);
    const r2 = await requestBinding(designer, e2.id);
    expect(r2.duplicates.length).toBeGreaterThan(0);
    expect(r2.binding.duplicateWarning).toBe(true);
    await expectAppError(confirmBinding(reviewer, r2.binding.id, { authMethod: "grower" }), 400, "DUPLICATE_NOT_CHECKED");
    const ok = await confirmBinding(reviewer, r2.binding.id, { authMethod: "grower", duplicateChecked: true });
    expect(ok.status).toBe("active");
  });

  it("AC-17 停用绑定后登记使用 → 被拒绝；AC-04 溯源页保留并显示停用", async () => {
    const id = await submitAsContributor({ level: "L2" });
    await toLibrary(id);
    const e = await newElement([id], "L2");
    const r = await requestBinding(designer, e.id);
    const b = await confirmBinding(reviewer, r.binding.id, { authMethod: "grower" });
    await expectAppError(disableBinding(reviewer, b.id, { reason: "" }), 400, "REASON_REQUIRED");
    await disableBinding(reviewer, b.id, { reason: "贡献人撤回授权" });
    await expectAppError(createUsage(operator, { bindingId: b.id, purpose: "packaging", occurredAt: "2026-11-20", quantity: 1 }), 409, "BINDING_NOT_ACTIVE");
    const t = await getTrace(b.code!);
    expect(t?.status).toBe("disabled");
    expect(t?.disabledAt).not.toBeNull();
  });

  it("跨村共有：两份不同村素材 → isCrossUnit，默认均分", async () => {
    const huyang = await unitId("huyang");
    const louxiaId = await submitAsContributor({ level: "L2" });
    await toLibrary(louxiaId);
    const m = await createDraft(huyangAdmin, { unitId: huyang, type: "story", isProxyEntry: true });
    const ev = await storeBuffer(prisma, await placeholderPng("PROXY EVIDENCE"), "evidence.png", { uploadedById: huyangAdmin.id });
    const p = await (await import("@/server/services/materials")).createContributorProfile(huyangAdmin, { realName: "湖洋村老人甲", unitId: huyang });
    await updateDraft(huyangAdmin, m.id, {
      title: "围屋故事",
      description: "口述",
      sourceNote: "代录入",
      licenseLevel: "L2",
      contributors: [{ userId: p.id, sharePercent: 10000 }],
      agreed: true,
    });
    await expectAppError(submitMaterial(huyangAdmin, m.id), 400, "SUBMIT_VALIDATION_FAILED"); // 缺少代录入凭证
    await updateDraft(huyangAdmin, m.id, { proxyEvidenceFileId: ev.id });
    const s = await submitMaterial(huyangAdmin, m.id);
    expect(s.status).toBe("village_approved"); // 村管代录入跳过本人初审
    await townReview(reviewer, m.id, { decision: "approve" });
    const e = await newElement([louxiaId, m.id], "L2");
    const r = await requestBinding(designer, e.id);
    expect(r.binding.isCrossUnit).toBe(true);
    expect(r.binding.shares.map((x) => x.sharePercent).sort()).toEqual([5000, 5000]);
  });
});

describe("9.3 结算流程", () => {
  it("AC-20（数据库版）演示收益生成结算单，与表 7-10 一致", async () => {
    const jingtou = (await prisma.cluster.findUniqueOrThrow({ where: { slug: "jingtou" } })).id;
    const s = await generateSettlement(operator, { clusterId: jingtou, period: "2026Q4" });
    const t = (s.totalsJson as unknown as SettlementTotalsJson).totals;
    const louxia = await unitId("louxia");
    const u = t.perUnit.find((x) => x.unitId === louxia)!;
    expect(t.distributableCents).toBe(8_000_000);
    expect(u.collectiveCents).toBe(3_200_000);
    expect(u.fundCents).toBe(320_000);
    expect(u.netCents).toBe(2_880_000);
    expect(t.contributorCents).toBe(2_400_000);
    expect(t.operatorCents).toBe(2_400_000);
  });

  it("AC-18 存在未处理异议 → 确认返回 409；AC-19 issued 后改收益被拒绝，作废后得到 v2，v1 可查", async () => {
    const jingtou = (await prisma.cluster.findUniqueOrThrow({ where: { slug: "jingtou" } })).id;
    const s = await generateSettlement(operator, { clusterId: jingtou, period: "2026Q4" });
    await issueSettlement(operator, s.id);
    // 公示期内无法确认
    await expectAppError(confirmSettlement(reviewer, s.id), 409, "PUBLICITY_NOT_ENDED");
    // 楼下村管理员对本村行提出异议
    const detail = await getSettlement(louxiaAdmin, s.id);
    expect(detail.lines.length).toBeGreaterThan(0);
    const line = detail.lines.find((l) => l.payeeType === "collective")!;
    const o = await raiseObjection(louxiaAdmin, s.id, { lineId: line.id, content: "请核对礼盒授权收入金额" });
    // 湖洋村管理员不能对楼下村行提异议
    await expectAppError(raiseObjection(huyangAdmin, s.id, { lineId: line.id, content: "x" }), 403);
    const future = new Date(Date.now() + 8 * 24 * 3600 * 1000);
    await expectAppError(confirmSettlement(reviewer, s.id, future), 409, "OPEN_OBJECTIONS");

    // AC-19
    const rev = await prisma.revenue.findFirstOrThrow({ where: { description: DEMO_REVENUE_DESC }, include: { bindings: true } });
    await expectAppError(
      updateRevenue(operator, rev.id, {
        clusterId: rev.clusterId,
        category: rev.category,
        amount: "120000",
        occurredAt: "2026-11-15",
        description: rev.description,
        evidenceFileIds: rev.evidenceFileIds,
        bindings: rev.bindings.map((b) => ({ bindingId: b.bindingId })),
      }),
      409,
      "PERIOD_LOCKED",
    );
    await voidSettlement(operator, s.id, { reason: "收入金额需更正" });
    const s2 = await generateSettlement(operator, { clusterId: jingtou, period: "2026Q4" });
    expect(s2.version).toBe(2);
    const v1 = await prisma.settlement.findUniqueOrThrow({ where: { id: s.id } });
    expect(v1.status).toBe("void");
    expect((await prisma.objection.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("resolved");

    // 完整链路：出单 → 异议 → 处理 → 公示期满 → 确认 → 付款
    await issueSettlement(operator, s2.id);
    const o2 = await raiseObjection(louxiaAdmin, s2.id, { content: "请说明算式" });
    await resolveObjection(operator, o2.id, { response: "算式见明细第三层" });
    const confirmed = await confirmSettlement(reviewer, s2.id, future);
    expect(confirmed.status).toBe("confirmed");
    const fund = await prisma.fundLedger.findMany({ where: { settlementId: s2.id } });
    expect(fund.reduce((x, f) => x + f.amountCents, 0)).toBe(320_000);
    const lines = await prisma.settlementLine.findMany({ where: { settlementId: s2.id, payeeType: { not: "fund" } } });
    await registerPayments(operator, { lineIds: lines.map((l) => l.id), paidAt: "2026-12-20", method: "bank" });
    expect((await prisma.settlement.findUniqueOrThrow({ where: { id: s2.id } })).status).toBe("paid");
  });

  it("AC-05 / AC-06 公示与公开接口不出现个人姓名、个人金额和手机号", async () => {
    const notices = await listPublicNotices();
    expect(notices.length).toBeGreaterThan(0);
    const json = JSON.stringify(notices);
    const names = (await prisma.user.findMany({ where: { realName: { not: "" } } })).map((u) => u.realName);
    for (const n of names) expect(json).not.toContain(n);
    const pubJson = JSON.stringify([notices, await listPublicWorks(), await getTrace("BD-005"), await getPublicUnit("louxia")]);
    expect(pubJson).not.toMatch(/1[3-9]\d{9}/);
  });
});

describe("作品来龙去脉（首页 / 溯源页 / 小程序共用）", () => {
  it("BD-005：素材—元素—村落—应用—收益链完整，分配金额与结算引擎一致、合计相等，且不含个人姓名与手机号", async () => {
    const st = (await getStory("bd-005"))!;
    expect(st.trace.code).toBe("BD-005");
    expect(st.trace.units.map((u) => u.name)).toEqual(["楼下村"]);
    expect(st.applications.length).toBeGreaterThan(0);
    const s = st.split!;
    expect(s).not.toBeNull();
    expect(s.peers.map((p) => p.code)).toContain("BD-005");
    expect(s.peers.reduce((x, p) => x + p.amountCents, 0)).toBe(s.distributableCents);
    expect(s.collectiveCents + s.contributorCents + s.operatorCents).toBe(s.bindingCents);
    expect(s.collectiveNetCents + s.fundCents).toBe(s.collectiveCents);
    expect(s.fundCents).toBe(Math.round((s.collectiveCents * s.params.fundBp) / 10000));
    expect(s.units[0].name).toBe("楼下村");
    // 公开范围：只有汇总和人数，没有个人标识
    const json = JSON.stringify(st.split);
    expect(json).not.toMatch(/1[3-9]\d{9}/);
    expect(json).not.toContain("userId");
    const names = (await prisma.user.findMany({ where: { phone: { not: null } } })).map((u) => u.realName).filter(Boolean);
    for (const n of names) expect(json).not.toContain(n);
    expect(JSON.stringify(st)).not.toMatch(/1[3-9]\d{9}/);
  });

  it("没有收益的作品只给规则，不编造金额；不存在的编号返回 null", async () => {
    const st = (await getStory("BD-001"))!;
    expect(st.split).toBeNull();
    expect(st.params?.collectiveBp).toBe(4000);
    expect(await getStory("BD-999")).toBeNull();
  });

  it("任务流水线：村级管理员看到本村待初审，并能直接进入下一条", async () => {
    const id = await submitAsContributor({ title: "流水线测试素材" });
    await submitMaterial(contributor, id);
    const stages = await taskPipeline(louxiaAdmin);
    const v = stages.find((x) => x.key === "village")!;
    expect(v.todo).toBeGreaterThan(0);
    expect(v.mine).toBe(true);
    expect(v.nextHref).toMatch(/^\/console\/materials\//);
    expect((await taskPipeline(huyangAdmin)).find((x) => x.key === "village")!.todo).toBe(0);
  });
});

describe("隐私与权限补充", () => {
  it("BR-901 工作台接口返回的贡献人不含手机号", async () => {
    const id = await submitAsContributor();
    await toLibrary(id);
    const { getMaterial } = await import("@/server/services/materials");
    const json = JSON.stringify(await getMaterial(designer, id));
    expect(json).not.toContain(PHONES.contributor);
  });

  it("历史台账的公共文化符号草稿可由镇级审核员补全后提交，并须由另一人终审", async () => {
    const m = await prisma.material.findUniqueOrThrow({ where: { legacyKey: "P-03" } });
    await updateDraft(reviewer, m.id, { sourceNote: "镇文化站登记", description: "甲名耕读楼与鸡公狮资料", agreed: true });
    const s = await submitMaterial(reviewer, m.id);
    expect(s.status).toBe("village_approved");
    await expectAppError(townReview(reviewer, m.id, { decision: "approve" }), 403);
    const ok = await townReview(reviewer2, m.id, { decision: "approve" });
    expect(ok.status).toBe("in_library");
    expect(ok.licenseLevel).toBe("L3");
  });
});

describe("文件上传（AC-29 断点续传）", () => {
  it("中途中断后从断点继续上传，摘要正确", async () => {
    const size = PART_SIZE * 2 + 1234;
    const buf = Buffer.alloc(size, 7);
    buf.write("hello", 0);
    const up = await createUpload(contributor, { filename: "video.mp4", size });
    expect(up.totalParts).toBe(3);
    await putPart(contributor, up.id, 1, buf.subarray(0, PART_SIZE));
    // 模拟断网：第 2 片未发送；恢复后查询已收到的分片
    const st = await getUploadStatus(contributor, up.id);
    expect(st.receivedParts).toEqual([1]);
    await expectAppError(completeUpload(contributor, up.id), 409, "UPLOAD_INCOMPLETE");
    await putPart(contributor, up.id, 2, buf.subarray(PART_SIZE, PART_SIZE * 2));
    await putPart(contributor, up.id, 3, buf.subarray(PART_SIZE * 2));
    const f = await completeUpload(contributor, up.id);
    expect(f.sha256).toBe(createHash("sha256").update(buf).digest("hex"));
    expect(f.size).toBe(size);
  });

  it("白名单校验：不允许的类型与超大文件被拒绝", async () => {
    await expectAppError(createUpload(contributor, { filename: "a.exe", size: 10 }), 400, "FILE_TYPE_NOT_ALLOWED");
    await expectAppError(createUpload(contributor, { filename: "a.mp4", size: 600 * 1024 * 1024 }), 400, "FILE_TOO_LARGE");
  });
});
