/** 小程序纯逻辑单元测试：溯源编号解析、扫码结果判断、格式、草稿校验、链接映射、Markdown 转段落 */
import { beforeAll, describe, expect, it } from 'vitest';
import { installWx } from './harness';

let trace: typeof import('../src/utils/trace');
let format: typeof import('../src/utils/format');
let draft: typeof import('../src/utils/draft');
let links: typeof import('../src/utils/links');
let md: typeof import('../src/utils/markdown');

beforeAll(async () => {
  installWx(async () => ({ statusCode: 500, body: '{}', headers: {} }));
  trace = await import('../src/utils/trace');
  format = await import('../src/utils/format');
  draft = await import('../src/utils/draft');
  links = await import('../src/utils/links');
  md = await import('../src/utils/markdown');
});

describe('FR-MP-202 溯源页入口解析', () => {
  it('q（扫普通链接二维码）：decode 后从 /trace/{code} 取编号，统一大写', () => {
    const q = encodeURIComponent('https://brand.example.com/trace/bd-005');
    expect(trace.parseTraceQuery({ q, scancode_time: '1700000000' }).code).toBe('BD-005');
    expect(trace.parseTraceQuery({ q: encodeURIComponent('https://brand.example.com/trace/BD-0123?from=box') }).code).toBe('BD-0123');
  });
  it('scene（小程序码）与 code（内部跳转、分享卡片）', () => {
    expect(trace.parseTraceQuery({ scene: encodeURIComponent('BD-005') }).code).toBe('BD-005');
    expect(trace.parseTraceQuery({ code: 'bd-008' }).code).toBe('BD-008');
  });
  it('优先级 q > scene > code；不合法返回 null，不抛错', () => {
    expect(trace.parseTraceQuery({ q: encodeURIComponent('https://x.com/trace/BD-001'), scene: 'BD-002', code: 'BD-003' }).code).toBe('BD-001');
    expect(trace.parseTraceQuery({ code: 'BD-5' }).code).toBeNull();
    expect(trace.parseTraceQuery({ q: '%E0%A4%A' }).code).toBeNull();
    expect(trace.parseTraceQuery({}).code).toBeNull();
  });
});

describe('FR-MP-204 小程序内扫码', () => {
  const hosts = ['brand.example.com'];
  it('本平台溯源网址 / 村落网址 / 小程序码', () => {
    expect(trace.parseScanResult({ result: 'https://brand.example.com/trace/BD-005' }, hosts)).toEqual({ type: 'trace', code: 'BD-005' });
    expect(trace.parseScanResult({ result: 'https://brand.example.com/units/louxia' }, hosts)).toEqual({ type: 'unit', slug: 'louxia' });
    expect(trace.parseScanResult({ path: 'pages/trace/index?scene=BD-005', result: '' }, hosts)).toEqual({ type: 'trace', code: 'BD-005' });
    expect(trace.parseScanResult({ path: 'pkg-public/unit/index?scene=u%3Alouxia' }, hosts)).toEqual({ type: 'unit', slug: 'louxia' });
  });
  it('AC-MP-11 商品条形码、其他网站 → 不是本平台的码', () => {
    expect(trace.parseScanResult({ result: '6901234567892', scanType: 'EAN_13' }, hosts).type).toBe('invalid');
    expect(trace.parseScanResult({ result: 'https://evil.example.org/trace/BD-005' }, hosts).type).toBe('invalid');
  });
});

describe('格式与网站一致（NFR-MP-15）', () => {
  it('金额与北京时间', () => {
    expect(format.formatYuan(1_200_000)).toBe('12,000.00');
    expect(format.formatYuan(-123456)).toBe('-1,234.56');
    expect(format.formatTime('2026-11-29T07:30:00.000Z')).toBe('2026-11-29 15:30');
  });
});

describe('草稿（与网站 FR-201 规则一致的前端提示）', () => {
  it('每步提示与提交条件', () => {
    const d = draft.emptyDraft('self', { ownerId: 'u1', unitId: 'unit1', unitName: '楼下村' });
    expect(draft.stepProblems(d, 1)).toContain('请选一个素材类型');
    d.type = 'produce';
    d.title = '笋田';
    expect(draft.stepProblems(d, 1)).toEqual(['请说一说这是什么：打几个字，或者直接录一段音']);
    d.descriptionAudio = { localId: 'a', purpose: 'description', kind: 'audio', name: 'a.mp3', size: 10, localPath: '', status: 'done', progress: 100, fileId: 'f-audio' };
    expect(draft.stepProblems(d, 1)).toEqual([]);
    expect(draft.stepProblems(d, 3)).toContain('请说明来源（点一下下面的常用说法也可以）');
    d.sourceNote = '我自己拍的';
    expect(draft.stepProblems(d, 4)).toEqual(['请选择授权级别', '请阅读并勾选同意授权协议']);
    d.licenseLevel = 'L2';
    d.agreed = true;
    expect(draft.canSubmit(d)).toBe(true);
    // 只录音没打字：描述自动填写，录音作为附件提交
    const body = draft.patchBody(d);
    expect(body.description).toBe(draft.AUDIO_ONLY_DESCRIPTION);
    expect(body.fileIds).toEqual(['f-audio']);
    expect(body).not.toHaveProperty('contributors');
  });
  it('代录入：贡献人万分比 10000；授权凭证只取最后一个', () => {
    const d = draft.emptyDraft('proxy', { ownerId: 'u1', proxyContributor: { userId: 'p1', name: '老师傅' } });
    const ev = (id: string) => ({ localId: id, purpose: 'evidence' as const, kind: 'image' as const, name: 'e.jpg', size: 1, localPath: '', status: 'done' as const, progress: 100, fileId: id });
    d.evidence = [ev('e1'), ev('e2')];
    const body = draft.patchBody(d);
    expect(body.contributors).toEqual([{ userId: 'p1', sharePercent: 10000 }]);
    expect(body.proxyEvidenceFileId).toBe('e2');
    d.evidence = [];
    d.licenseLevel = 'L1';
    d.agreed = true;
    expect(draft.stepProblems(d, 4)).toEqual(['请拍下授权书照片，或录一段本人口头同意']);
  });
  it('公共文化符号授权级别固定为 L3，不发送 licenseLevel', () => {
    const d = draft.emptyDraft('public_symbol', { ownerId: 'u1' });
    expect(d.licenseLevel).toBe('L3');
    expect(draft.patchBody(d).licenseLevel).toBeUndefined();
  });
  it('本地存储键与账号隔离', () => {
    const d = draft.emptyDraft('self', { ownerId: 'u7' });
    draft.saveDraft(d);
    d.materialId = 'm42';
    draft.saveDraft(d);
    expect(d.key).toBe('draft:m42');
    expect(draft.listDrafts('u7').map((x) => x.key)).toEqual(['draft:m42']);
    expect(draft.listDrafts('u8')).toEqual([]);
  });
});

describe('通知链接 → 小程序页面', () => {
  it('与后端 mpPathFromLink 一致', () => {
    expect(links.mpPathFromLink('/me/materials/abc')).toBe('/pkg-account/material/index?id=abc');
    expect(links.mpPathFromLink('/me/earnings')).toBe('/pkg-account/earnings/index');
    expect(links.mpPathFromLink('/trace/BD-005')).toBe('/pages/trace/index?code=BD-005');
    expect(links.mpPathFromLink('/console/materials/x', 'material.submitted')).toBe('/pkg-village/review/index?id=x');
    expect(links.mpPathFromLink('/console/materials/x', 'material.village_approved')).toBe('/pkg-town/review/index?id=x');
    expect(links.mpPathFromLink(null)).toBe('/pages/me/index');
  });
});

describe('Markdown → 段落', () => {
  it('标题、列表、链接、加粗', () => {
    const p = md.markdownToParas('# 标题\n\n第一段 **加粗** [链接](https://x)\n\n- 一\n1. 二\n---\n| a | b |\n|---|---|\n| 1 | 2 |');
    expect(p).toEqual([
      { kind: 'h', text: '标题' },
      { kind: 'p', text: '第一段 加粗 链接' },
      { kind: 'li', text: '一' },
      { kind: 'li', text: '二' },
      { kind: 'p', text: 'a　b' },
      { kind: 'p', text: '1　2' },
    ]);
  });
});
