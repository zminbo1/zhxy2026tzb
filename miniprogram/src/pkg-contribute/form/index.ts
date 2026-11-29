/**
 * 提交素材 · 四步表单（FR-MP-301 ~ 306、FR-MP-403、FR-MP-405）
 *   1 说说这是什么   2 拍照片、录声音   3 谁提供的、怎么署名   4 授权（代录入时为“授权凭证”）
 * - 每步自动保存：本地一份；第 1 步完成时建服务端草稿，之后每次切换步骤都 PATCH。断网时以本地为准，恢复后同步。
 * - 文件选定后立即在后台上传；全部上传完、勾选同意、贡献人占比 100% 时“提交”才可点。
 * - 点“提交”时先请求订阅消息，再调用提交接口。
 *
 * 入口参数：
 *   （无）                       新建，本人提交
 *   draft=draft:xxx              继续本地草稿
 *   id=123                       修改服务端素材（被退回、未提交草稿）
 *   mode=proxy&contributorId=&contributorName=   村级管理员代录入
 *   mode=public_symbol           村级管理员登记公共文化符号
 */
import type { Material, MaterialDetail, Me } from '../../shared/types';
import { ATTRIBUTION_OPTIONS, LICENSE_OPTIONS, MATERIAL_TYPE_OPTIONS, SOURCE_NOTE_CHIPS } from '../../shared/labels';
import { adminUnitId, adminUnitName, currentUser, go, refreshMe, requireLogin, setCurrentUser, whenReady } from '../../utils/auth';
import {
  allUploaded,
  canSubmit,
  draftFromMaterial,
  emptyDraft,
  LIMITS,
  findDraftByMaterial,
  loadDraft,
  patchBody,
  removeDraft,
  saveDraft,
  stepProblems,
  type Draft,
  type DraftMode,
} from '../../utils/draft';
import { pickMedia } from '../../utils/media';
import { applyFont, fontData } from '../../utils/page';
import { errorMessage, get, isApiError, patch, post, type ApiError } from '../../utils/request';
import { preloadTemplates, requestSubscribe } from '../../utils/subscribe';
import { TEXT } from '../../utils/texts';
import { newItem, uploadItem, type UploadItem } from '../../utils/uploader';

type ListKey = 'files' | 'evidence';

Page({
  data: {
    ...fontData(),
    ready: false,
    d: null as Draft | null,
    stepTitles: TEXT.steps,
    categories: MATERIAL_TYPE_OPTIONS,
    authLevels: LICENSE_OPTIONS,
    attributions: ATTRIBUTION_OPTIONS,
    sourceChips: SOURCE_NOTE_CHIPS,
    limits: LIMITS,
    problems: [] as string[],
    submittable: false,
    uploadingCount: 0,
    offline: false,
    syncing: false,
    submitting: false,
    submittedText: '',
    texts: TEXT,
    agreementTitle: '',
    agreementVersion: '',
  },
  netHandler: null as null | ((r: { isConnected: boolean }) => void),
  pumping: false,
  syncChain: null as Promise<boolean> | null,

  query: {} as Record<string, string | undefined>,
  initializing: false,

  onLoad(q: Record<string, string | undefined>) {
    this.query = q;
  },

  /** 未登录时先去登录（或完善信息），回来后在 onShow 里再初始化 */
  async onShow() {
    applyFont(this);
    if (this.data.ready || this.initializing) return;
    await whenReady();
    if (!requireLogin()) return;
    this.initializing = true;
    try {
      await this.init(this.query);
    } finally {
      this.initializing = false;
    }
  },

  async init(q: Record<string, string | undefined>) {
    const me = currentUser()!;
    preloadTemplates('submit_material');
    get<{ title: string; version: string }>('/agreements/current')
      .then((r) => this.setData({ agreementTitle: r.title, agreementVersion: r.version }))
      .catch(() => {});

    let d: Draft | null = null;
    if (q.draft) d = loadDraft(decodeURIComponent(q.draft));
    else if (q.id) d = await this.loadServer(q.id, me);
    if (!d) d = this.newDraft(me, q);
    this.setData({ d, ready: true, stepTitles: d.mode === 'proxy' ? TEXT.proxySteps : TEXT.steps });
    wx.setNavigationBarTitle({ title: d.mode === 'proxy' ? '代录入' : d.mode === 'public_symbol' ? '登记公共文化符号' : '交素材' });
    this.refresh();
    saveDraft(d);

    this.netHandler = (r) => {
      this.setData({ offline: !r.isConnected });
      if (r.isConnected) {
        this.sync();
        this.pump();
      }
    };
    wx.onNetworkStatusChange(this.netHandler);
    wx.getNetworkType({ success: (r) => this.setData({ offline: r.networkType === 'none' }) });
    // 恢复中断的上传（如上次退出时没传完）
    this.mutate((x) => {
      for (const f of [...x.files, ...x.evidence, ...(x.descriptionAudio ? [x.descriptionAudio] : [])]) if (f.status === 'uploading') f.status = 'pending';
    });
    this.pump();
    // 已有服务端草稿且本地有未同步的修改时，补同步；新草稿在第 1 步完成时才建服务端草稿
    if (d.materialId && d.dirty) this.sync();
  },
  onUnload() {
    if (this.netHandler) wx.offNetworkStatusChange(this.netHandler as unknown as WechatMiniprogram.OffNetworkStatusChangeCallback);
    if (this.data.d && !this.data.submittedText) saveDraft(this.data.d);
  },

  newDraft(me: Me, q: Record<string, string | undefined>): Draft {
    const mode = (q.mode as DraftMode) || 'self';
    // 所属村落：贡献者只能为自己的村提交；代录入、公共文化符号为管理员管辖的村（网站 FR-201 / 202 / 203）
    if (mode === 'proxy') {
      return emptyDraft('proxy', {
        ownerId: me.id,
        unitId: adminUnitId(),
        unitName: adminUnitName(),
        proxyContributor: q.contributorId ? { userId: q.contributorId, name: decodeURIComponent(q.contributorName ?? '') } : null,
      });
    }
    if (mode === 'public_symbol') return emptyDraft('public_symbol', { ownerId: me.id, unitId: adminUnitId(), unitName: adminUnitName() });
    return emptyDraft('self', { ownerId: me.id, unitId: me.unitId, unitName: me.unitName ?? '', alias: me.alias ?? '' });
  },

  async loadServer(id: string, me: Me): Promise<Draft | null> {
    const local = findDraftByMaterial(id);
    try {
      const d = await get<MaterialDetail>(`/materials/${id}`);
      if (d.material.status !== 'draft') {
        wx.showModal({ title: '提示', content: '这条素材已经提交，现在不能修改。', showCancel: false, success: () => wx.navigateBack() });
        return null;
      }
      // 本地有未同步的修改时以本地为准
      if (local && local.dirty) return { ...local, returnReason: d.material.lastReviewReason };
      return { ...draftFromMaterial(d, me.id), alias: me.alias ?? '' };
    } catch (e) {
      if (local) return local;
      wx.showModal({ title: '打不开', content: errorMessage(e), showCancel: false, success: () => wx.navigateBack() });
      return null;
    }
  },

  // ---------------------------------------------------------------- 状态更新

  /** 修改草稿：保存到本地并刷新界面 */
  mutate(fn: (d: Draft) => void, opts: { dirty?: boolean } = {}) {
    const d = this.data.d;
    if (!d) return;
    fn(d);
    if (opts.dirty !== false) d.dirty = true;
    saveDraft(d);
    this.setData({ d });
    this.refresh();
  },

  refresh() {
    const d = this.data.d;
    if (!d) return;
    const all = [...d.files, ...d.evidence, ...(d.descriptionAudio ? [d.descriptionAudio] : [])];
    this.setData({
      submittable: canSubmit(d),
      uploadingCount: all.filter((f) => f.status !== 'done').length,
    });
  },

  /** 同步到服务端：没有服务端草稿就新建，否则 PATCH。多次调用按顺序执行，不会重复新建 */
  sync(): Promise<boolean> {
    const prev = this.syncChain ?? Promise.resolve(true);
    const next = prev.catch(() => false).then(() => this.doSync());
    this.syncChain = next;
    return next;
  },

  async doSync(): Promise<boolean> {
    const d = this.data.d;
    if (!d) return false;
    this.setData({ syncing: true });
    try {
      if (!d.materialId) {
        if (!d.unitId || !d.type) return false; // 第 1 步完成（选了类型）才建服务端草稿
        const created = await post<Material>('/materials', { unitId: d.unitId, type: d.type, isPublicSymbol: d.mode === 'public_symbol', isProxyEntry: d.mode === 'proxy' });
        d.materialId = created.id;
      }
      await patch(`/materials/${d.materialId}`, patchBody(d));
      // 化名保存在账号上（署名“写我的化名”时用）
      const me = currentUser();
      if (d.mode === 'self' && d.attribution === 'alias' && me && d.alias.trim() && d.alias.trim() !== (me.alias ?? '')) {
        const r = await patch<{ user: Me }>('/me', { alias: d.alias.trim() });
        setCurrentUser(r.user);
      }
      d.dirty = false;
      saveDraft(d);
      this.setData({ d, offline: false });
      return true;
    } catch (e) {
      const err = e as ApiError;
      if (err.network) {
        this.setData({ offline: true });
      } else if (err.status === 400 && err.code === 'CONTENT_RISKY') {
        wx.showModal({ title: '请修改内容', content: err.message, showCancel: false });
      } else if (err.status >= 400) {
        wx.showToast({ title: err.message, icon: 'none' });
      }
      return false;
    } finally {
      this.setData({ syncing: false });
    }
  },

  // ---------------------------------------------------------------- 上传队列（一次传一个）

  async pump() {
    if (this.pumping) return;
    this.pumping = true;
    try {
      for (;;) {
        const d = this.data.d;
        if (!d) break;
        const next = this.findPending(d);
        if (!next) break;
        const { list, index } = next;
        const item = list === 'description' ? d.descriptionAudio! : d[list][index];
        const path = list === 'description' ? 'd.descriptionAudio' : `d.${list}[${index}]`;
        try {
          await uploadItem(item, (p) => {
            Object.assign(item, p);
            // 只更新这一项，减少 setData 数据量
            this.setData({ [path]: item });
            if (p.status || p.received) saveDraft(d);
          });
          saveDraft(d);
          this.refresh();
          if (d.materialId) this.sync();
        } catch (e) {
          saveDraft(d);
          this.refresh();
          if ((e as ApiError).network) {
            item.status = 'pending'; // 断网：保持等待，有网后自动继续
            this.setData({ [path]: item, offline: true });
            saveDraft(d);
            break;
          }
        }
      }
    } finally {
      this.pumping = false;
    }
  },

  findPending(d: Draft): { list: ListKey | 'description'; index: number } | null {
    for (const list of ['files', 'evidence'] as ListKey[]) {
      const i = d[list].findIndex((f) => f.status === 'pending');
      if (i >= 0) return { list, index: i };
    }
    if (d.descriptionAudio?.status === 'pending') return { list: 'description', index: 0 };
    return null;
  },

  addItems(list: ListKey, items: UploadItem[]) {
    const d = this.data.d!;
    if (list === 'files' && d.files.length + items.length > LIMITS.files) {
      wx.showModal({ title: '文件太多了', content: '一条素材最多 20 个文件，多出来的可以再交一条。', showCancel: false });
      items = items.slice(0, Math.max(0, 20 - d.files.length));
    }
    if (!items.length) return;
    this.mutate((x) => {
      x[list] = x[list].concat(items);
    });
    this.pump();
  },

  // ---------------------------------------------------------------- 第 1 步

  pickCategory(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.mutate((d) => (d.type = e.detail.value));
  },
  onTitle(e: WechatMiniprogram.Input) {
    this.mutate((d) => (d.title = e.detail.value));
  },
  onDesc(e: WechatMiniprogram.Input) {
    this.mutate((d) => (d.description = e.detail.value));
  },
  recordDescription() {
    wx.navigateTo({
      url: '/pkg-contribute/recorder/index?single=1',
      events: {
        recorded: (r: { path: string; durationSec: number; size: number }) => {
          const item = newItem({ path: r.path, kind: 'audio', size: r.size, name: `desc-${Date.now()}.mp3`, durationSec: r.durationSec, purpose: 'description' });
          this.mutate((d) => (d.descriptionAudio = item));
          this.pump();
        },
      },
    });
  },
  removeDescriptionAudio() {
    this.mutate((d) => (d.descriptionAudio = null));
  },

  // ---------------------------------------------------------------- 第 2 步

  async takePhoto() {
    const files = await pickMedia({ source: 'camera', type: 'image', count: 1 });
    this.addItems('files', files.map((f) => newItem({ ...f, purpose: 'material' })));
  },
  async takeVideo() {
    const files = await pickMedia({ source: 'camera', type: 'video', count: 1 });
    this.addItems('files', files.map((f) => newItem({ ...f, previewPath: f.thumbPath, purpose: 'material' })));
  },
  async fromAlbum() {
    const left = 20 - (this.data.d?.files.length ?? 0);
    if (left <= 0) return wx.showToast({ title: '最多 20 个文件', icon: 'none' });
    const files = await pickMedia({ source: 'album', type: 'mix', count: Math.min(9, left) });
    this.addItems('files', files.map((f) => newItem({ ...f, previewPath: f.thumbPath, purpose: 'material' })));
  },
  recordAudio() {
    wx.navigateTo({
      url: '/pkg-contribute/recorder/index',
      events: {
        recorded: (r: { path: string; durationSec: number; size: number }) => {
          this.addItems('files', [newItem({ path: r.path, kind: 'audio', size: r.size, name: `audio-${Date.now()}.mp3`, durationSec: r.durationSec, purpose: 'material' })]);
        },
      },
    });
  },
  retryFile(e: WechatMiniprogram.CustomEvent<{ localId: string }>) {
    this.mutate(
      (d) => {
        for (const list of [d.files, d.evidence, d.descriptionAudio ? [d.descriptionAudio] : []]) {
          const f = list.find((x) => x.localId === e.detail.localId);
          if (f) {
            f.status = 'pending';
            f.error = undefined;
          }
        }
      },
      { dirty: false },
    );
    this.pump();
  },
  removeFile(e: WechatMiniprogram.CustomEvent<{ localId: string }>) {
    this.mutate((d) => {
      d.files = d.files.filter((f) => f.localId !== e.detail.localId);
      d.evidence = d.evidence.filter((f) => f.localId !== e.detail.localId);
    });
    if (this.data.d?.materialId) this.sync();
  },

  // ---------------------------------------------------------------- 第 3 步

  pickAttribution(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.mutate((d) => (d.attribution = e.detail.value as Draft['attribution']));
  },
  onAlias(e: WechatMiniprogram.Input) {
    this.mutate((d) => (d.alias = e.detail.value));
  },
  onSource(e: WechatMiniprogram.Input) {
    this.mutate((d) => (d.sourceNote = e.detail.value));
  },
  pickSource(e: WechatMiniprogram.TouchEvent) {
    const v = e.currentTarget.dataset.v as string;
    this.mutate((d) => (d.sourceNote = d.sourceNote.trim() ? `${d.sourceNote.trim()}；${v}` : v));
  },

  // ---------------------------------------------------------------- 第 4 步

  pickAuth(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.mutate((d) => (d.licenseLevel = e.detail.value as Draft['licenseLevel']));
  },
  toggleAgree() {
    this.mutate((d) => (d.agreed = !d.agreed));
  },
  openAgreement() {
    go('/pkg-contribute/agreement/index');
  },
  async evidencePhoto() {
    const files = await pickMedia({ source: 'camera', type: 'image', count: 1 });
    if (!files.length) return;
    this.setEvidence('photo', newItem({ ...files[0], purpose: 'evidence' }));
  },
  async evidenceAlbum() {
    const files = await pickMedia({ source: 'album', type: 'image', count: 1 });
    if (!files.length) return;
    this.setEvidence('photo', newItem({ ...files[0], purpose: 'evidence' }));
  },
  /** 网站只保存一个授权凭证文件：新拍的替换旧的 */
  setEvidence(type: 'photo' | 'audio', item: UploadItem) {
    this.mutate((d) => {
      d.evidenceType = type;
      d.evidence = [item];
    });
    this.pump();
  },
  evidenceAudio() {
    wx.navigateTo({
      url: '/pkg-contribute/recorder/index?single=1',
      events: {
        recorded: (r: { path: string; durationSec: number; size: number }) => {
          this.setEvidence('audio', newItem({ path: r.path, kind: 'audio', size: r.size, name: `consent-${Date.now()}.mp3`, durationSec: r.durationSec, purpose: 'evidence' }));
        },
      },
    });
  },

  // ---------------------------------------------------------------- 翻页与提交

  async next() {
    const d = this.data.d!;
    const problems = stepProblems(d, d.step);
    if (problems.length) {
      wx.showModal({ title: '还差一点', content: problems.join('\n'), showCancel: false, confirmText: '知道了' });
      return;
    }
    this.mutate((x) => (x.step = Math.min(4, x.step + 1)), { dirty: d.dirty });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    const ok = await this.sync();
    if (!ok && this.data.offline) wx.showToast({ title: TEXT.savedOffline, icon: 'none' });
  },
  prev() {
    this.mutate((x) => (x.step = Math.max(1, x.step - 1)), { dirty: this.data.d!.dirty });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    this.sync();
  },
  goStep(e: WechatMiniprogram.TouchEvent) {
    const s = Number(e.currentTarget.dataset.step);
    if (s < this.data.d!.step) this.mutate((x) => (x.step = s), { dirty: this.data.d!.dirty });
  },

  submit() {
    const d = this.data.d!;
    if (this.data.submitting) return;
    if (!allUploaded(d)) return wx.showToast({ title: '还有文件没传完，请稍等', icon: 'none' });
    const problems = [1, 2, 3, 4].flatMap((s) => stepProblems(d, s));
    if (problems.length) return wx.showModal({ title: '还差一点', content: problems.join('\n'), showCancel: false });
    // FR-MP-305 / 501：点击时先请求订阅（审核结果、设计使用、结算公示），再提交
    requestSubscribe('submit_material').finally(() => this.doSubmit());
  },

  async doSubmit() {
    const d = this.data.d!;
    this.setData({ submitting: true });
    wx.showLoading({ title: '正在提交', mask: true });
    try {
      d.dirty = true;
      if (!(await this.sync())) throw { status: 0, network: this.data.offline, message: this.data.offline ? TEXT.savedOffline : '保存没成功，请重试' } as ApiError;
      const m = await post<Material>(`/materials/${d.materialId}/submit`);
      wx.hideLoading();
      removeDraft(d);
      const text =
        m.status === 'village_approved'
          ? m.villageReviewSkipped
            ? '已提交，等镇里审核（本村仅一名管理员，已跳过村级初审）'
            : '已提交，等镇里审核'
          : TEXT.submitted;
      this.setData({ submittedText: text, d: { ...d, materialId: m.id } });
      wx.setNavigationBarTitle({ title: '提交成功' });
    } catch (e) {
      wx.hideLoading();
      const err = e as ApiError;
      // 网站返回的校验错误：details = [{ field, message }]
      const list = isApiError(err) && Array.isArray(err.details) ? (err.details as { message?: string }[]).map((x) => x.message).filter(Boolean) : [];
      wx.showModal({ title: err.network ? '网络不太好' : '没有提交成功', content: list.length ? list.join('\n') : err.message, showCancel: false });
    } finally {
      this.setData({ submitting: false });
    }
  },

  again() {
    go(this.data.d?.mode === 'proxy' ? '/pkg-village/proxy/index' : '/pkg-contribute/form/index', true);
  },
  viewMine() {
    const d = this.data.d!;
    go(d.mode === 'self' ? `/pkg-account/material/index?id=${d.materialId}` : '/pkg-village/materials/index', true);
  },
  noop() {},
});
