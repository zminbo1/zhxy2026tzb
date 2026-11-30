/**
 * 草稿（FR-MP-301 / 小程序 SRS 7.3）：键 draft:{materialId 或 local-uuid}。
 * 本地一份、服务端一份：断网时以本地为准，恢复后同步到服务端。
 * 字段、字数限制与网站 FR-201 一致：标题 ≤ 40 字、描述 ≤ 2000 字（必填）、来源说明 ≤ 200 字（必填）、最多 20 个文件。
 */
import type { MaterialDetail } from '../shared/types';
import { getItem, keys, removeItem, setItem, uuid } from './storage';
import { removeLocal, type UploadItem } from './uploader';

export type DraftMode = 'self' | 'proxy' | 'public_symbol';

/** 只录了音、没打字时，描述栏自动填写的文字（网站要求描述必填） */
export const AUDIO_ONLY_DESCRIPTION = '（口述录音，见附件）';

export const LIMITS = { title: 40, description: 2000, sourceNote: 200, files: 20 };

export interface Draft {
  key: string;
  /** 草稿属于哪个账号（同一台手机换账号时不串） */
  ownerId: string;
  materialId: string | null;
  mode: DraftMode;
  step: number;
  /** 本地改动尚未同步到服务端 */
  dirty: boolean;
  unitId: string | null;
  unitName: string;
  type: string;
  title: string;
  description: string;
  descriptionAudio: UploadItem | null;
  files: UploadItem[];
  sourceNote: string;
  attribution: 'real' | 'alias' | 'village';
  alias: string;
  /** 代录入：贡献人档案 */
  proxyContributor: { userId: string; name: string } | null;
  licenseLevel: 'L1' | 'L2' | 'L3' | '';
  agreed: boolean;
  evidenceType: 'photo' | 'audio' | null;
  /** 代录入授权凭证（网站只保存一个文件，取最后一个） */
  evidence: UploadItem[];
  returnReason: string | null;
  updatedAt: number;
}

export function emptyDraft(mode: DraftMode, init: Partial<Draft> = {}): Draft {
  return {
    key: `draft:local-${uuid()}`,
    ownerId: '',
    materialId: null,
    mode,
    step: 1,
    dirty: true,
    unitId: null,
    unitName: '',
    type: '',
    title: '',
    description: '',
    descriptionAudio: null,
    files: [],
    sourceNote: '',
    attribution: 'real',
    alias: '',
    proxyContributor: null,
    licenseLevel: mode === 'public_symbol' ? 'L3' : '',
    agreed: false,
    evidenceType: null,
    evidence: [],
    returnReason: null,
    updatedAt: Date.now(),
    ...init,
  };
}

export function saveDraft(d: Draft) {
  if (d.materialId && d.key !== `draft:${d.materialId}`) {
    removeItem(d.key);
    d.key = `draft:${d.materialId}`;
  }
  d.updatedAt = Date.now();
  setItem(d.key, d);
}

export function loadDraft(key: string): Draft | null {
  return getItem<Draft>(key);
}

export function listDrafts(ownerId: string): Draft[] {
  return keys()
    .filter((k) => k.startsWith('draft:'))
    .map((k) => getItem<Draft>(k))
    .filter((d): d is Draft => !!d && d.ownerId === ownerId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function findDraftByMaterial(materialId: string) {
  return loadDraft(`draft:${materialId}`);
}

/** 提交成功或用户主动删除时清理（含本地文件副本） */
export function removeDraft(d: Draft) {
  for (const f of [...d.files, ...d.evidence, ...(d.descriptionAudio ? [d.descriptionAudio] : [])]) {
    removeLocal(f.localPath);
    if (f.previewPath && f.previewPath !== f.localPath) removeLocal(f.previewPath);
  }
  removeItem(d.key);
}

/** 由服务端素材（被退回、未提交的草稿）生成本地草稿 */
export function draftFromMaterial(d: MaterialDetail, ownerId: string): Draft {
  const m = d.material;
  const mode: DraftMode = m.isPublicSymbol ? 'public_symbol' : m.isProxyEntry ? 'proxy' : 'self';
  const toItem = (f: MaterialDetail['mpFiles'][number], purpose: UploadItem['purpose']): UploadItem => ({
    localId: `srv-${f.id}`,
    purpose,
    kind: f.kind,
    name: f.name,
    size: f.size,
    durationSec: f.durationSec ?? undefined,
    localPath: '',
    status: 'done',
    progress: 100,
    fileId: f.id,
    url: f.url ?? undefined,
    thumbUrl: f.thumbUrl ?? undefined,
  });
  const pc = m.contributors.find((c) => c.user);
  return emptyDraft(mode, {
    key: `draft:${m.id}`,
    ownerId,
    materialId: m.id,
    dirty: false,
    unitId: m.unitId,
    unitName: m.unit.name,
    type: m.type,
    title: m.title,
    description: m.description === AUDIO_ONLY_DESCRIPTION ? '' : m.description,
    files: d.mpFiles.map((f) => toItem(f, 'material')),
    sourceNote: m.sourceNote,
    attribution: m.attribution,
    proxyContributor: mode === 'proxy' && pc?.user ? { userId: pc.user.id, name: pc.user.realName } : null,
    licenseLevel: m.licenseLevel,
    agreed: !!m.agreedAt,
    evidenceType: d.mpEvidence ? (d.mpEvidence.kind === 'audio' ? 'audio' : 'photo') : null,
    evidence: d.mpEvidence ? [toItem(d.mpEvidence, 'evidence')] : [],
    returnReason: m.status === 'draft' ? m.lastReviewReason : null,
  });
}

const doneIds = (xs: UploadItem[]) => xs.filter((x) => x.status === 'done' && x.fileId).map((x) => x.fileId!);

/** 发给网站 PATCH /materials/{id} 的内容（只含已上传完成的文件）。占比为万分比 */
export function patchBody(d: Draft) {
  const files = doneIds([...(d.descriptionAudio ? [d.descriptionAudio] : []), ...d.files]);
  const description = d.description.trim() || (d.descriptionAudio ? AUDIO_ONLY_DESCRIPTION : '');
  const evidence = doneIds(d.evidence);
  return {
    type: d.type || undefined,
    title: d.title.trim(),
    description,
    sourceNote: d.sourceNote.trim(),
    licenseLevel: d.mode === 'public_symbol' ? undefined : d.licenseLevel || undefined,
    attribution: d.attribution,
    fileIds: files,
    agreed: d.agreed,
    ...(d.mode === 'proxy' && d.proxyContributor ? { contributors: [{ userId: d.proxyContributor.userId, sharePercent: 10000 }] } : {}),
    ...(d.mode === 'proxy' ? { proxyEvidenceFileId: evidence.length ? evidence[evidence.length - 1] : null } : {}),
  };
}

const len = (s: string) => [...s.trim()].length;

/** 前端提前提示（以后端校验为准） */
export function stepProblems(d: Draft, step: number): string[] {
  const p: string[] = [];
  if (step === 1) {
    if (!d.type) p.push('请选一个素材类型');
    if (len(d.title) < 2) p.push('请写一个标题（至少 2 个字）');
    if (len(d.title) > LIMITS.title) p.push(`标题不超过 ${LIMITS.title} 字`);
    if (!d.unitId) p.push('还没有所属村落，请先在“我的”里完善信息');
    if (!len(d.description) && !d.descriptionAudio) p.push('请说一说这是什么：打几个字，或者直接录一段音');
    if (len(d.description) > LIMITS.description) p.push(`描述不超过 ${LIMITS.description} 字`);
  }
  if (step === 2) {
    if (d.files.length > LIMITS.files) p.push(`一条素材最多 ${LIMITS.files} 个文件`);
  }
  if (step === 3) {
    if (!len(d.sourceNote)) p.push('请说明来源（点一下下面的常用说法也可以）');
    if (len(d.sourceNote) > LIMITS.sourceNote) p.push(`来源说明不超过 ${LIMITS.sourceNote} 字`);
    if (d.mode === 'self' && d.attribution === 'alias' && !d.alias.trim()) p.push('请填写化名');
    if (d.mode === 'proxy' && !d.proxyContributor) p.push('请选择替谁录入');
  }
  if (step === 4) {
    if (!d.licenseLevel) p.push('请选择授权级别');
    if (!d.agreed) p.push(d.mode === 'proxy' ? '请确认已向本人说明授权协议' : '请阅读并勾选同意授权协议');
    if (d.mode === 'proxy' && !d.evidence.some((e) => e.status === 'done' || e.status === 'uploading' || e.status === 'pending')) p.push('请拍下授权书照片，或录一段本人口头同意');
  }
  return p;
}

export function allUploaded(d: Draft) {
  const all = [...d.files, ...d.evidence, ...(d.descriptionAudio ? [d.descriptionAudio] : [])];
  return all.every((f) => f.status === 'done');
}

export function canSubmit(d: Draft) {
  return allUploaded(d) && [1, 2, 3, 4].every((s) => stepProblems(d, s).length === 0);
}
