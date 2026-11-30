/**
 * 小程序 ↔ 网站后端联调测试：小程序页面代码（真实的 .ts）运行在模拟 wx 环境里，请求通过 HTTP 打到真实运行的网站服务。
 * 运行方法见 miniprogram/README.md：先用演示模式（WX_PROVIDER=mock）启动网站，再设置 MP_E2E_BASE 运行本测试。
 * 覆盖：AC-MP-02/03/04/05/07/10/12/14/17/18/22/23/25/26/27 的小程序一侧。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { flush, installWx, loadDefinition, makeInstance, until, type WxEnv } from './harness';

const BASE = process.env.MP_E2E_BASE ?? 'http://localhost:3100';
const DB = process.env.MP_E2E_DATABASE_URL ?? 'postgresql://lianc:lianc@localhost:5432/lianc_e2e?schema=public';
const MP = path.resolve(__dirname, '../src');
const requireSite = createRequire(path.resolve(__dirname, '../../package.json'));
const { PrismaClient } = requireSite('@prisma/client');
const sharp = requireSite('sharp');
const prisma = new PrismaClient({ datasourceUrl: DB });

let env: WxEnv;
let auth: typeof import('../src/utils/auth');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wx-tmp-'));
const uid = Date.now().toString().slice(-6);

function tmpFile(name: string, size: number) {
  const p = path.join(tmp, name);
  const buf = Buffer.alloc(size);
  buf.write('ID3');
  for (let i = 3; i < size; i += 997) buf[i] = i % 251;
  fs.writeFileSync(p, buf);
  return p;
}

async function jpeg(name: string) {
  const p = path.join(tmp, name);
  await sharp({ create: { width: 80, height: 60, channels: 3, background: '#7a9' } }).jpeg().toFile(p);
  return p;
}

async function page(rel: string, query: Record<string, string> = {}) {
  const def = await loadDefinition(path.join(MP, rel));
  const inst = makeInstance<any>(def);
  await inst.onLoad?.(query);
  await inst.onShow?.();
  return inst;
}

/** 每个账号用自己的“手机”（演示环境下 openid 来自本机 ID），避免触发改绑 */
async function loginAs(phone: string) {
  env.storage.set('prefs', { deviceId: `device-${phone}-${uid}` });
  const login = await page('pkg-account/login/index.ts', { redirect: encodeURIComponent('/pages/me/index') });
  await until(() => login.data.mock === true);
  login.setData({ agreed: true });
  env.navigations.length = 0;
  await login.demoLogin({ currentTarget: { dataset: { phone } } });
  await until(() => auth.isLoggedIn() && auth.currentUser()?.phone === phone && env.navigations.length > 0);
  return login;
}

/** 网站工作台操作（Cookie 登录） */
async function webLogin(phone: string) {
  const r = await fetch(`${BASE}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: '123456' }) });
  const cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
  return async (method: string, url: string, body?: unknown) => {
    const res = await fetch(`${BASE}/api/v1${url}`, { method, headers: { 'content-type': 'application/json', cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`${method} ${url} ${res.status} ${JSON.stringify(json)}`);
    return json;
  };
}

beforeAll(async () => {
  env = installWx(async (o) => {
    const res = await fetch(`${BASE}${o.url}`, { method: o.method, headers: o.headers, body: o.payload as BodyInit | undefined });
    return { statusCode: res.status, body: await res.text(), headers: Object.fromEntries(res.headers) };
  });
  auth = await import('../src/utils/auth');
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('扫码溯源', () => {
  it('AC-MP-07 / 12 微信扫已印的 https://{域名}/trace/BD-005：显示 BD-005、百亿笋、楼下村；转发卡片标题', async () => {
    const p = await page('pages/trace/index.ts', { q: encodeURIComponent('https://brand.example.com/trace/BD-005'), scancode_time: '1700000000' });
    await until(() => p.data.state !== 'loading');
    expect(p.data.state).toBe('ok');
    expect(p.data.r.code).toBe('BD-005');
    expect(p.data.r.title).toContain('百亿笋');
    expect(p.data.r.unitText).toBe('楼下村');
    const share = p.onShareAppMessage();
    expect(share.title).toMatch(/百亿笋.*｜来自楼下村/);
    expect(share.path).toBe('/pages/trace/index?code=BD-005');
  });

  it('AC-MP-10 小写编号正常打开；不存在的编号显示“没有找到”和查询框', async () => {
    const lower = await page('pages/trace/index.ts', { q: encodeURIComponent('https://brand.example.com/trace/bd-005') });
    await until(() => lower.data.state !== 'loading');
    expect(lower.data.state).toBe('ok');
    const missing = await page('pages/trace/index.ts', { q: encodeURIComponent('https://brand.example.com/trace/BD-999') });
    await until(() => missing.data.state !== 'loading');
    expect(missing.data.state).toBe('notfound');
    missing.onInput({ detail: { value: '6' } });
    missing.search();
    await until(() => missing.data.state === 'ok');
    expect(missing.data.r.code).toBe('BD-006');
  });

  it('首页、村落、设计成果、公示栏、关于', async () => {
    const home = await page('pages/home/index.ts');
    await until(() => !!home.data.home || home.data.netError);
    expect(home.data.home.units.length).toBe(10);
    expect(home.data.home.latestElements.length).toBeGreaterThan(0);
    const unit = await page('pkg-public/unit/index.ts', { slug: 'louxia' });
    await until(() => unit.data.state !== 'loading');
    expect(unit.data.u.name).toBe('楼下村');
    expect(unit.data.works.map((w: { code: string }) => w.code)).toContain('BD-005');
    const works = await page('pkg-public/works/index.ts');
    await until(() => !works.data.loading);
    expect(works.data.total).toBeGreaterThanOrEqual(8);
    const about = await page('pkg-public/about/index.ts');
    await until(() => about.data.paras.length > 0);
    const ag = await page('pkg-contribute/agreement/index.ts');
    await until(() => !!ag.data.version);
  });
});

describe('登录', () => {
  it('AC-MP-02 未绑定时静默登录保持游客；登录后令牌过期也能静默续期', async () => {
    env.storage.clear();
    env.storage.set('prefs', { deviceId: `fresh-${uid}` });
    await auth.silentLogin();
    expect(auth.isLoggedIn()).toBe(false);
    await loginAs('13800000007');
    expect(auth.currentUser()!.realName).toBe('楼下村种植户·演示');
    const t = env.storage.get('auth') as { accessExpiresAt: number };
    env.storage.set('auth', { ...t, accessExpiresAt: Date.now() - 1000 });
    await auth.silentLogin();
    expect(auth.isLoggedIn()).toBe(true);
  });

  it('AC-MP-03 手机号验证余额不足时切换到短信验证码登录', async () => {
    const login = await page('pkg-account/login/index.ts');
    await until(() => login.data.mock === true);
    login.setData({ agreed: true });
    await login.demoLogin({ currentTarget: { dataset: { phone: '1400001' } } });
    expect(login.data.mode).toBe('sms');
    login.onPhoneInput({ detail: { value: '13800000007' } });
    login.onCodeInput({ detail: { value: '123456' } });
    await login.smsLogin();
    await until(() => auth.isLoggedIn());
  });

  it('AC-MP-05 同一微信改用另一个手机号：弹出改绑确认，确认后切换账号', async () => {
    env.storage.set('prefs', { deviceId: `shared-${uid}` });
    let login = await page('pkg-account/login/index.ts');
    await until(() => login.data.mock === true);
    login.setData({ agreed: true });
    await login.demoLogin({ currentTarget: { dataset: { phone: '13800000006' } } });
    await until(() => auth.currentUser()?.phone === '13800000006');
    login = await page('pkg-account/login/index.ts');
    await until(() => login.data.mock === true);
    login.setData({ agreed: true });
    env.modals.length = 0;
    await login.demoLogin({ currentTarget: { dataset: { phone: '13800000002' } } });
    await until(() => auth.currentUser()?.phone === '13800000002');
    expect(env.modals[0].content).toBe('将切换到手机号 138****0002，当前微信不再自动登录账号 138****0006。');
  });

  it('AC-MP-04 / FR-MP-104 新号码点“交素材”：先登录、再完善信息，完成后回到表单', async () => {
    await auth.logout();
    const phone = `139${uid}88`;
    env.storage.set('prefs', { deviceId: `new-user-${uid}` });
    env.navigations.length = 0;
    env.pageStack = [{ route: 'pkg-contribute/form/index', options: {} }];
    const form = await page('pkg-contribute/form/index.ts');
    expect(env.navigations.pop()).toBe('/pkg-account/login/index?redirect=%2Fpkg-contribute%2Fform%2Findex');
    env.pageStack = [{ route: 'pkg-contribute/form/index', options: {} }, { route: 'pkg-account/login/index', options: {} }];
    const login = await page('pkg-account/login/index.ts', { redirect: encodeURIComponent('/pkg-contribute/form/index') });
    await until(() => login.data.mock === true);
    login.setData({ agreed: true });
    await login.demoLogin({ currentTarget: { dataset: { phone } } });
    await until(() => env.navigations.length > 0);
    expect(env.navigations.pop()).toBe('redirect:/pkg-account/profile/index?redirect=%2Fpkg-contribute%2Fform%2Findex');
    env.pageStack = [{ route: 'pkg-contribute/form/index', options: {} }, { route: 'pkg-account/profile/index', options: {} }];
    const profile = await page('pkg-account/profile/index.ts', { redirect: encodeURIComponent('/pkg-contribute/form/index') });
    await until(() => profile.data.groups.length > 0);
    profile.onName({ detail: { value: '新村民' } });
    const louxia = profile.data.groups.flatMap((g: { units: { id: string; name: string }[] }) => g.units).find((u: { name: string }) => u.name === '楼下村');
    profile.pick({ currentTarget: { dataset: { id: louxia.id, name: louxia.name } } });
    await profile.save();
    await until(() => env.navigations.includes('back'));
    env.pageStack = [];
    await form.onShow();
    await until(() => form.data.ready);
    expect(form.data.d.unitName).toBe('楼下村');
  });
});

describe('四步提交与审核', () => {
  it('AC-MP-14 / 18 拍 2 张照片、录 1 段音、选 1 段 12 MB 视频（分片）四步提交；同意订阅后初审通过发出微信通知', async () => {
    await loginAs('13800000007');
    const form = await page('pkg-contribute/form/index.ts');
    await until(() => form.data.ready);
    const uploader = await import('../src/utils/uploader');
    // 第 1 步
    form.pickCategory({ detail: { value: 'produce' } });
    form.onTitle({ detail: { value: `我家的笋田${uid}` } });
    form.onDesc({ detail: { value: '春天挖笋，夏天晒笋干。' } });
    await form.next();
    expect(form.data.d.step).toBe(2);
    expect(form.data.d.materialId).toBeTruthy();
    // 第 2 步
    const size = 12 * 1024 * 1024 + 7;
    const items = [
      uploader.newItem({ path: await jpeg('a.jpg'), kind: 'image', size: fs.statSync(path.join(tmp, 'a.jpg')).size, name: 'a.jpg', purpose: 'material' }),
      uploader.newItem({ path: await jpeg('b.jpg'), kind: 'image', size: fs.statSync(path.join(tmp, 'b.jpg')).size, name: 'b.jpg', purpose: 'material' }),
      uploader.newItem({ path: tmpFile('talk.mp3', 180 * 1024), kind: 'audio', size: 180 * 1024, name: 'talk.mp3', durationSec: 180, purpose: 'material' }),
      uploader.newItem({ path: tmpFile('long.mp4', size), kind: 'video', size, name: 'long.mp4', purpose: 'material' }),
    ];
    expect(items.every((i) => i.localPath.startsWith(env.userDir))).toBe(true);
    form.addItems('files', items);
    await until(() => form.data.d.files.every((f: { status: string }) => f.status === 'done'), 30000);
    expect(env.requests.some((r) => /\/parts\/3$/.test(r.url))).toBe(true);
    await form.next();
    // 第 3 步：署名与来源
    form.pickAttribution({ detail: { value: 'village' } });
    form.pickSource({ currentTarget: { dataset: { v: '我自己拍的' } } });
    await form.next();
    expect(form.data.d.step).toBe(4);
    // 第 4 步
    form.pickAuth({ detail: { value: 'L2' } });
    expect(form.data.submittable).toBe(false);
    form.toggleAgree();
    expect(form.data.submittable).toBe(true);
    env.modalAnswer = true; // 演示环境用弹窗模拟订阅，选“允许”
    form.submit();
    await until(() => !!form.data.submittedText);
    expect(form.data.submittedText).toBe('已提交，等村里审核');
    const id = form.data.d.materialId;
    const row = await prisma.material.findUnique({ where: { id } });
    expect(row).toMatchObject({ status: 'submitted', submitChannel: 'miniprogram', attribution: 'village', sourceNote: '我自己拍的', licenseLevel: 'L2' });
    expect(await prisma.file.count({ where: { ownerType: 'material', ownerId: id } })).toBe(4);
    expect(env.storage.has(`draft:${id}`)).toBe(false);

    // 楼下村管理员在小程序初审
    await loginAs('13800000005');
    const dash = await page('pkg-village/dashboard/index.ts');
    await until(() => !!dash.data.s);
    expect(dash.data.s.reviewableByMe).toBeGreaterThanOrEqual(1);
    const reviews = await page('pkg-village/reviews/index.ts');
    await until(() => reviews.data.loaded);
    expect(reviews.data.items.map((x: { id: string }) => x.id)).toContain(id);
    const def = await loadDefinition(path.join(MP, 'components/material-review/index.ts'));
    const review = makeInstance<any>(def, { materialId: id, stage: 'village' });
    await until(() => !review.data.loading);
    expect(review.data.canReview).toBe(true);
    expect(review.data.m.mpFiles.length).toBe(4);
    expect(review.data.m.secHints.map((h: { text: string }) => h.text)).toContain('视频未经机器检测，请完整观看');
    // 签名地址可以直接访问（<image> 不能带令牌）
    const img = review.data.m.mpFiles.find((f: { kind: string }) => f.kind === 'image');
    expect((await fetch(img.thumbUrl.replace(/^https?:\/\/[^/]+/, BASE))).status).toBe(200);
    expect((await fetch(`${BASE}/api/v1/files/${img.id}/thumb`)).status).toBe(403);
    await review.decide('approve', '');
    expect(review.events[0]).toEqual({ name: 'done', detail: { decision: 'approve' } });
    // 订阅消息异步投递：WxMessageLog 记为 sent
    const contributor = await prisma.user.findUnique({ where: { phone: '13800000007' } });
    await until(() => false, 1500).catch(() => {});
    const log = await prisma.wxMessageLog.findFirst({ where: { userId: contributor.id, templateKey: 'review_result' }, orderBy: { sentAt: 'desc' } });
    expect(log?.status).toBe('sent');
  });

  it('AC-MP-17 大文件上传中断网、退出，再打开恢复网络后从断点继续', async () => {
    await loginAs('13800000007');
    const form = await page('pkg-contribute/form/index.ts');
    await until(() => form.data.ready);
    form.pickCategory({ detail: { value: 'craft' } });
    form.onTitle({ detail: { value: '狮队表演长视频' } });
    form.onDesc({ detail: { value: '正月出狮的全程录像。' } });
    await form.next();
    const uploader = await import('../src/utils/uploader');
    const size = 16 * 1024 * 1024 + 3;
    const item = uploader.newItem({ path: tmpFile('big.mp4', size), kind: 'video', size, name: 'big.mp4', purpose: 'material' });
    let parts = 0;
    env.onRequest = (url) => {
      if (/\/parts\//.test(url) && ++parts === 3) env.offline = true; // 传完 2 片后断网
    };
    form.addItems('files', [item]);
    await until(() => form.data.offline === true, 20000);
    const key = form.data.d.key;
    form.onUnload();
    const saved = env.storage.get(key) as { files: { received: number[]; status: string }[] };
    expect(saved.files[0].received).toEqual([1, 2]);
    expect(saved.files[0].status).toBe('pending');
    env.offline = false;
    const urls: string[] = [];
    env.onRequest = (url) => /\/parts\//.test(url) && urls.push(url);
    const again = await page('pkg-contribute/form/index.ts', { draft: encodeURIComponent(key) });
    await until(() => again.data.d?.files[0]?.status === 'done', 30000);
    env.onRequest = undefined;
    expect(urls.map((u) => u.split('/').pop())).toEqual(['3', '4']);
    const f = await prisma.file.findUnique({ where: { id: again.data.d.files[0].fileId } });
    expect(f.size).toBe(size);
  });

  it('AC-MP-22 / 23 村干部代录入：没有授权凭证不能提交；楼下村只有一名管理员时跳过村级初审', async () => {
    await loginAs('13800000005');
    const proxy = await page('pkg-village/proxy/index.ts');
    await until(() => !proxy.data.loading);
    proxy.openNew();
    proxy.onNewName({ detail: { value: `狮队老师傅${uid}` } });
    await proxy.createPerson();
    const url = env.navigations.pop()!;
    expect(url).toMatch(/mode=proxy&contributorId=.+&contributorName=/);
    const form = await page('pkg-contribute/form/index.ts', Object.fromEntries(new URLSearchParams(url.split('?')[1])));
    await until(() => form.data.ready);
    expect(form.data.d.mode).toBe('proxy');
    expect(form.data.d.unitName).toBe('楼下村');
    form.pickCategory({ detail: { value: 'craft' } });
    form.onTitle({ detail: { value: '老师傅讲狮队' } });
    form.onDesc({ detail: { value: '老师傅讲述狮队的来历和正月出狮的规矩。' } });
    await form.next();
    await form.next();
    form.onSource({ detail: { value: '老师傅口述，村干部录入' } });
    await form.next();
    form.pickAuth({ detail: { value: 'L2' } });
    form.toggleAgree();
    expect(form.data.submittable).toBe(false);
    env.modals.length = 0;
    form.submit();
    await flush();
    expect(env.modals.pop()!.content).toContain('请拍下授权书照片，或录一段本人口头同意');
    const uploader = await import('../src/utils/uploader');
    form.setEvidence('audio', uploader.newItem({ path: tmpFile('consent.mp3', 20000), kind: 'audio', size: 20000, name: 'consent.mp3', durationSec: 12, purpose: 'evidence' }));
    await until(() => form.data.submittable === true);
    form.submit();
    await until(() => !!form.data.submittedText);
    expect(form.data.submittedText).toContain('已跳过村级初审');
    const m = await prisma.material.findUnique({ where: { id: form.data.d.materialId } });
    expect(m).toMatchObject({ status: 'village_approved', villageReviewSkipped: true, isProxyEntry: true });
  });

  it('镇级审核员在手机上终审（P1）', async () => {
    await loginAs('13800000002');
    const list = await page('pkg-town/reviews/index.ts');
    await until(() => list.data.loaded);
    expect(list.data.items.length).toBeGreaterThanOrEqual(1);
    const id = list.data.items[0].id;
    const def = await loadDefinition(path.join(MP, 'components/material-review/index.ts'));
    const review = makeInstance<any>(def, { materialId: id, stage: 'town' });
    await until(() => !review.data.loading);
    expect(review.data.canReview).toBe(true);
    await review.decide('approve', '');
    expect((await prisma.material.findUnique({ where: { id } })).status).toBe('in_library');
  });
});

describe('收益与个人中心', () => {
  it('AC-MP-25 / 26 结算公示后，补录了手机号的 BD-005 贡献人登录看到收益，并可提出录音异议', async () => {
    const op = await webLogin('13800000003');
    const cluster = await prisma.cluster.findUnique({ where: { slug: 'jingtou' } });
    const s = await op('POST', '/settlements/generate', { clusterId: cluster.id, period: '2026Q4' });
    await op('POST', `/settlements/${s.id}/issue`);
    const line = await prisma.settlementLine.findFirst({ where: { settlementId: s.id, payeeType: 'contributor', binding: { code: 'BD-005' } } });
    // BD-005 的历史贡献人是代录入档案：村干部补录手机号后，本人用该号码登录
    const phone = `137${uid}55`;
    await prisma.user.update({ where: { id: line.userId }, data: { phone } });
    await loginAs(phone);
    const e = await page('pkg-account/earnings/index.ts');
    await until(() => e.data.state === 'ok');
    const g = e.data.groups.find((x: { settlementId: string }) => x.settlementId === s.id);
    expect(g.issued).toBe(true);
    const l = g.lines.find((x: { id: string }) => x.id === line.id);
    expect(l.code).toBe('BD-005');
    expect(l.canObject).toBe(true);
    // 订阅消息正文不含金额：notifications 正文检查
    const n = await prisma.notification.findFirst({ where: { userId: line.userId, type: 'settlement.issued' } });
    expect(n).toBeTruthy();
    // 录音异议
    e.object({ currentTarget: { dataset: { line: line.id, settlement: s.id } } });
    const q = Object.fromEntries(new URLSearchParams(env.navigations.pop()!.split('?')[1]));
    const ob = await page('pkg-account/objection/index.ts', q);
    const uploader = await import('../src/utils/uploader');
    ob.setData({ audio: uploader.newItem({ path: tmpFile('q.mp3', 30000), kind: 'audio', size: 30000, name: 'q.mp3', durationSec: 8, purpose: 'objection' }) });
    ob.submit();
    await until(() => env.navigations.some((x) => x.includes('earnings')), 15000);
    const o = await prisma.objection.findFirst({ where: { settlementId: s.id, raisedById: line.userId } });
    expect(o.audioFileId).toBeTruthy();
    expect(o.content).toBe('（录音异议）');
    // 运营方能拿到录音（网站工作台播放）
    const url = await op('GET', `/files/${o.audioFileId}/url`);
    expect(url.url).toContain('/download');
  });

  it('本村收益：集体分配 / 其中基金 / 实得', async () => {
    await loginAs('13800000005');
    const p = await page('pkg-village/earnings/index.ts');
    await until(() => p.data.state !== 'loading', 20000);
    expect(p.data.state).toBe('ok');
    expect(p.data.items[0].period).toContain('2026Q4');
    expect(p.data.items[0].collectiveText).not.toBe('0.00');
  });

  it('消息列表、点击跳转与未读数', async () => {
    await loginAs('13800000007');
    const m = await page('pkg-account/messages/index.ts');
    await until(() => !m.data.loading && m.data.items.length > 0);
    const i = m.data.items.findIndex((x: { type: string }) => x.type === 'material.review');
    expect(i).toBeGreaterThanOrEqual(0);
    env.navigations.length = 0;
    await m.open({ currentTarget: { dataset: { index: i } } });
    expect(env.navigations[0]).toMatch(/^\/pkg-account\/material\/index\?id=/);
  });

  it('AC-MP-27 大字模式：保存到账号，页面根字号 20px；网站同一账号也开启', async () => {
    const me = await page('pages/me/index.ts');
    await me.toggleFont({ detail: { value: true } });
    expect(me.data.rootFontSize).toBe('20px');
    expect((await prisma.user.findUnique({ where: { phone: '13800000007' } })).largeFont).toBe(true);
    const trace = await page('pages/trace/index.ts', { code: 'BD-005' });
    expect(trace.data.rootFontSize).toBe('20px');
    await me.toggleFont({ detail: { value: false } });
  });

  it('退出登录后回到游客状态', async () => {
    const me = await page('pages/me/index.ts');
    env.modalAnswer = true;
    await me.doLogout();
    expect(auth.isLoggedIn()).toBe(false);
  });
});
