"use client";
// FR-201 / FR-202 / FR-203：四步提交素材（每步自动保存草稿）
import { useCallback, useEffect, useRef, useState } from "react";
import { api, errText } from "@/lib/api-client";
import { Button, Field, Input, Notice, Select, Textarea, cx } from "./ui";
import { Uploader, type UploadedFile } from "./uploader";
import { ATTRIBUTIONS, MATERIAL_TYPES } from "@/lib/labels";
import { formatBp, parsePercentToBp } from "@/lib/format";

export interface WizardContributor {
  userId?: string | null;
  communityUnitId?: string | null;
  name: string;
  percent: string; // 用户输入的百分比
}

export interface WizardDraft {
  id: string;
  unitId: string;
  type: string;
  title: string;
  description: string;
  sourceNote: string;
  licenseLevel: "L1" | "L2" | "L3";
  attribution: "real" | "alias" | "village";
  contributors: WizardContributor[];
  files: UploadedFile[];
  proxyEvidence: UploadedFile | null;
  agreed: boolean;
  lastReviewReason?: string | null;
}

export interface WizardProps {
  mode: "self" | "proxy" | "public";
  units: { id: string; name: string }[];
  allUnits: { id: string; name: string }[];
  me: { id: string; name: string };
  agreement: { version: string; title: string; html: string };
  draft?: WizardDraft | null;
  doneHref: string;
}

const STEPS = ["类型与村落", "内容", "文件", "授权"];

const LEVELS = [
  { v: "L1", t: "本村自用", d: "只用于本村的品牌建设" },
  { v: "L2", t: "跨村复用", d: "经审批后，同一片区的其他村也可以使用（推荐）" },
  { v: "L3", t: "对外许可", d: "经审批后，可以授权企业等外部主体商用" },
] as const;

export function MaterialWizard({ mode, units, allUnits, me, agreement, draft, doneHref }: WizardProps) {
  const [step, setStep] = useState(0);
  const [id, setId] = useState<string | null>(draft?.id ?? null);
  const [f, setF] = useState<Omit<WizardDraft, "id">>(() => ({
    unitId: draft?.unitId ?? units[0]?.id ?? "",
    type: draft?.type ?? "story",
    title: draft?.title ?? "",
    description: draft?.description ?? "",
    sourceNote: draft?.sourceNote ?? "",
    licenseLevel: mode === "public" ? "L3" : (draft?.licenseLevel ?? "L2"),
    attribution: draft?.attribution ?? "real",
    contributors:
      draft?.contributors ??
      (mode === "self" ? [{ userId: me.id, name: me.name, percent: "100" }] : mode === "public" ? [{ communityUnitId: units[0]?.id, name: units[0]?.name ?? "", percent: "100" }] : []),
    files: draft?.files ?? [],
    proxyEvidence: draft?.proxyEvidence ?? null,
    agreed: draft?.agreed ?? false,
  }));
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showAgreement, setShowAgreement] = useState(false);
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const anyUploading = Object.values(uploading).some(Boolean);
  const dirty = useRef(false);
  const fRef = useRef(f);
  fRef.current = f;

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    dirty.current = true;
    setF((x) => ({ ...x, [k]: v }));
  };

  const payload = useCallback(() => {
    const x = fRef.current;
    return {
      type: x.type,
      title: x.title,
      description: x.description,
      sourceNote: x.sourceNote,
      licenseLevel: x.licenseLevel,
      attribution: x.attribution,
      contributors: x.contributors
        .filter((c) => c.userId || c.communityUnitId)
        .map((c) => ({ userId: c.userId ?? null, communityUnitId: c.communityUnitId ?? null, sharePercent: parsePercentToBp(c.percent) ?? 0 }))
        .filter((c) => c.sharePercent > 0),
      fileIds: x.files.map((y) => y.id),
      proxyEvidenceFileId: x.proxyEvidence?.id ?? null,
      agreed: x.agreed,
    };
  }, []);

  const save = useCallback(async (): Promise<string | null> => {
    let curId = id;
    try {
      setSaving("saving");
      if (!curId) {
        const m = await api<{ id: string }>("/materials", {
          body: { unitId: fRef.current.unitId, type: fRef.current.type, isPublicSymbol: mode === "public", isProxyEntry: mode === "proxy" },
        });
        curId = m.id;
        setId(m.id);
        try {
          window.history.replaceState(null, "", `${window.location.pathname}?id=${m.id}`);
        } catch {}
      }
      await api(`/materials/${curId}`, { method: "PATCH", body: { unitId: fRef.current.unitId, ...payload() } });
      dirty.current = false;
      setSaving("saved");
      setSavedAt(new Date().toTimeString().slice(0, 5));
      return curId;
    } catch (e) {
      setSaving("error");
      setErr(errText(e));
      return null;
    }
  }, [id, mode, payload]);

  // 自动保存（有草稿后，停止输入 2 秒保存一次）
  useEffect(() => {
    if (!id || !dirty.current) return;
    const t = setTimeout(() => save(), 2000);
    return () => clearTimeout(t);
  }, [f, id, save]);

  // 本地备份，防止弱网下丢失
  useEffect(() => {
    try {
      localStorage.setItem(`material-draft:${id ?? "new"}`, JSON.stringify(f));
    } catch {}
  }, [f, id]);

  const sumBp = f.contributors.reduce((s, c) => s + (parsePercentToBp(c.percent) ?? 0), 0);

  function stepError(s: number): string | null {
    if (s === 0 && !f.unitId) return "请选择所属村落";
    if (s === 1) {
      if (!f.title.trim()) return "请填写标题";
      if (!f.description.trim()) return "请填写描述";
      if (!f.sourceNote.trim()) return "请填写来源说明";
    }
    return null;
  }

  async function next() {
    const e = stepError(step);
    if (e) return setErr(e);
    setErr(null);
    setBusy(true);
    const ok = await save();
    setBusy(false);
    if (ok) setStep(step + 1);
  }

  async function submit() {
    setErr(null);
    if (!f.agreed) return setErr("请阅读并勾选同意授权协议");
    if (sumBp !== 10000) return setErr(`贡献人占比合计必须等于 100%（当前 ${formatBp(sumBp)}）`);
    if (mode === "proxy" && !f.proxyEvidence) return setErr("代录入必须上传纸质授权书照片或录音");
    setBusy(true);
    const curId = await save();
    if (!curId) return setBusy(false);
    try {
      await api(`/materials/${curId}/submit`, { method: "POST" });
      try {
        localStorage.removeItem(`material-draft:${curId}`);
        localStorage.removeItem("material-draft:new");
      } catch {}
      window.location.href = doneHref.replace(":id", curId);
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
    }
  }

  // 代录入：选择或新建贡献人
  const [people, setPeople] = useState<{ id: string; realName: string }[]>([]);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  useEffect(() => {
    if (mode !== "proxy" || !f.unitId) return;
    api<{ items: { id: string; realName: string }[] }>(`/units/${f.unitId}/people`).then((r) => setPeople(r.items)).catch(() => {});
  }, [mode, f.unitId]);

  async function addProfile() {
    setErr(null);
    try {
      const p = await api<{ id: string; realName: string }>("/contributor-profiles", { body: { realName: newName, phone: newPhone, unitId: f.unitId } });
      addContributor(p.id, p.realName);
      setNewName("");
      setNewPhone("");
    } catch (e) {
      setErr(errText(e));
    }
  }

  function addContributor(userId: string, name: string) {
    if (f.contributors.some((c) => c.userId === userId)) return;
    const list = [...f.contributors, { userId, name, percent: "0" }];
    // 自动均分（整数百分比，最后一位补齐）
    const n = list.length;
    const base = Math.floor(100 / n);
    set("contributors", list.map((c, i) => ({ ...c, percent: String(i === n - 1 ? 100 - base * (n - 1) : base) })));
  }

  const unitName = units.find((u) => u.id === f.unitId)?.name ?? "";

  return (
    <div>
      <ol className="mb-5 grid grid-cols-4 gap-1" aria-label="提交步骤">
        {STEPS.map((s, i) => (
          <li key={s} className={cx("rounded-lg px-2 py-2 text-center text-sm", i === step ? "bg-brand-600 font-bold text-white" : i < step ? "bg-brand-100 text-brand-700" : "bg-[#eef0f2] text-muted")} aria-current={i === step ? "step" : undefined}>
            <span className="block text-xs">第 {i + 1} 步</span>
            {s}
          </li>
        ))}
      </ol>

      {draft?.lastReviewReason && <Notice tone="red" className="mb-4">上次被退回的原因：{draft.lastReviewReason}</Notice>}
      {mode === "proxy" && <Notice tone="blue" className="mb-4">代录入：替不会用手机的村民提交，必须上传纸质授权书照片或录音作为凭证。</Notice>}
      {mode === "public" && <Notice tone="blue" className="mb-4">公共文化符号：无法确定个人贡献人的素材（如鸡公狮、客家山歌），按 CC BY-SA 4.0 登记，贡献人为来源社区，授权级别固定为 L3。</Notice>}

      <div className="rounded-xl border border-line bg-white p-4 sm:p-6">
        {step === 0 && (
          <>
            <Field label="所属村落" htmlFor="unit" required hint={units.length === 1 ? "素材归属于您所在的村落" : undefined}>
              <Select id="unit" value={f.unitId} disabled={units.length <= 1 || !!id} onChange={(e) => set("unitId", e.target.value)}>
                {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </Select>
            </Field>
            <fieldset>
              <legend className="mb-2 font-medium">素材类型 <span className="text-[#a3362b]">*</span></legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {Object.entries(MATERIAL_TYPES).map(([k, v]) => (
                  <label key={k} className={cx("flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border px-3", f.type === k ? "border-brand-600 bg-brand-50 font-bold" : "border-line")}>
                    <input type="radio" name="type" value={k} checked={f.type === k} onChange={() => set("type", k)} className="h-5 w-5" />
                    {v}
                  </label>
                ))}
              </div>
            </fieldset>
          </>
        )}

        {step === 1 && (
          <>
            <Field label="标题" htmlFor="title" required hint={`${f.title.length}/40 字`}>
              <Input id="title" value={f.title} maxLength={40} onChange={(e) => set("title", e.target.value)} placeholder="如：麻竹笋采收视频" />
            </Field>
            <Field label="描述" htmlFor="desc" required hint={`${f.description.length}/2000 字。可以写这份素材讲了什么、背后的故事。`}>
              <Textarea id="desc" rows={6} value={f.description} maxLength={2000} onChange={(e) => set("description", e.target.value)} />
            </Field>
            <Field label="来源说明" htmlFor="source" required hint={`${f.sourceNote.length}/200 字。如：本人拍摄；祖辈口述；村史馆藏`}>
              <Input id="source" value={f.sourceNote} maxLength={200} onChange={(e) => set("sourceNote", e.target.value)} />
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <p className="mb-3">可以直接拍照、录像、录音，或从手机里选择文件（最多 20 个；视频单个不超过 500 MB）。网络不好也没关系，中断后会从断点继续上传。</p>
            <Uploader value={f.files} onChange={(v) => set("files", v)} onBusyChange={(b) => setUploading((u) => ({ ...u, files: b }))} captures={["photo", "video", "audio"]} label="从相册 / 文件选择" hint="支持 jpg、png、heic、webp、mp4、mov、mp3、m4a、amr、wav、pdf" />
          </>
        )}

        {step === 3 && (
          <>
            <div className="mb-5 rounded-lg border border-line bg-paper p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold">《{agreement.title}》（{agreement.version}）</div>
                <Button type="button" variant="ghost" onClick={() => setShowAgreement(!showAgreement)}>{showAgreement ? "收起协议" : "阅读协议全文"}</Button>
              </div>
              {showAgreement && <div className="prose-zh mt-2 max-h-80 overflow-y-auto rounded bg-white p-3" dangerouslySetInnerHTML={{ __html: agreement.html }} />}
            </div>

            {mode !== "public" ? (
              <fieldset className="mb-5">
                <legend className="mb-2 font-medium">授权级别（高级别包含低级别）</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {LEVELS.map((l) => (
                    <label key={l.v} className={cx("cursor-pointer rounded-lg border p-3", f.licenseLevel === l.v ? "border-brand-600 bg-brand-50" : "border-line")}>
                      <span className="flex items-center gap-2 font-bold">
                        <input type="radio" name="level" checked={f.licenseLevel === l.v} onChange={() => set("licenseLevel", l.v)} className="h-5 w-5" />
                        {l.v} {l.t}
                      </span>
                      <span className="mt-1 block text-sm text-muted">{l.d}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : (
              <Notice tone="gray" className="mb-5">授权级别：L3 对外许可（公共文化符号固定）· 许可方式：CC BY-SA 4.0</Notice>
            )}

            {mode !== "public" && (
              <fieldset className="mb-5">
                <legend className="mb-2 font-medium">署名方式</legend>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(ATTRIBUTIONS).map(([k, v]) => (
                    <label key={k} className={cx("flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3", f.attribution === k ? "border-brand-600 bg-brand-50 font-bold" : "border-line")}>
                      <input type="radio" name="attr" checked={f.attribution === k} onChange={() => set("attribution", k as WizardDraft["attribution"])} className="h-5 w-5" />
                      {v}
                      {k === "village" && <span className="text-sm font-normal text-muted">（显示“{unitName}村民”）</span>}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <fieldset className="mb-5">
              <legend className="mb-2 font-medium">{mode === "public" ? "来源社区及占比" : "贡献人及占比"}（合计 100%）</legend>
              <ul className="space-y-2">
                {f.contributors.map((c, i) => (
                  <li key={i} className="flex items-center gap-2">
                    {mode === "public" ? (
                      <Select aria-label="来源社区" value={c.communityUnitId ?? ""} onChange={(e) => set("contributors", f.contributors.map((x, j) => (j === i ? { ...x, communityUnitId: e.target.value, name: allUnits.find((u) => u.id === e.target.value)?.name ?? "" } : x)))}>
                        {allUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                      </Select>
                    ) : (
                      <span className="min-w-0 flex-1 truncate">{c.name}{c.userId === me.id && "（我）"}</span>
                    )}
                    <Input aria-label="占比" className="w-24 shrink-0 text-right" inputMode="decimal" value={c.percent} onChange={(e) => set("contributors", f.contributors.map((x, j) => (j === i ? { ...x, percent: e.target.value } : x)))} />
                    <span className="shrink-0">%</span>
                    {f.contributors.length > 1 && (
                      <Button type="button" variant="ghost" className="shrink-0" onClick={() => set("contributors", f.contributors.filter((_, j) => j !== i))}>删除</Button>
                    )}
                  </li>
                ))}
              </ul>
              <p className={cx("mt-2 text-sm", sumBp === 10000 ? "text-brand-700" : "text-[#a3362b]")}>当前合计：{formatBp(sumBp)}</p>

              {mode === "public" && (
                <Button type="button" variant="secondary" className="mt-2" onClick={() => set("contributors", [...f.contributors, { communityUnitId: allUnits[0]?.id, name: allUnits[0]?.name ?? "", percent: "0" }])}>添加来源社区</Button>
              )}
              {mode === "proxy" && people.length > 0 && (
                <div className="mt-3">
                  <label className="mb-1 block text-sm">从本村已有档案中选择</label>
                  <Select value="" onChange={(e) => { const p = people.find((x) => x.id === e.target.value); if (p) addContributor(p.id, p.realName); }}>
                    <option value="">选择贡献人…</option>
                    {people.map((p) => <option key={p.id} value={p.id}>{p.realName}</option>)}
                  </Select>
                </div>
              )}
              {mode !== "public" && (
                <div className="mt-3 rounded-lg border border-dashed border-line p-3">
                  <div className="mb-2 text-sm font-medium">{mode === "proxy" ? "新建贡献人档案" : "添加共同贡献人"}</div>
                  <div className="flex flex-wrap gap-2">
                    <Input aria-label="贡献人姓名" className="min-w-32 flex-1" placeholder="姓名（必填）" value={newName} maxLength={30} onChange={(e) => setNewName(e.target.value)} />
                    <Input aria-label="贡献人手机号" className="min-w-32 flex-1" placeholder="手机号（选填）" inputMode="numeric" value={newPhone} maxLength={11} onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, ""))} />
                    <Button type="button" variant="secondary" disabled={!newName.trim()} onClick={addProfile}>添加</Button>
                  </div>
                  <p className="mt-1 text-xs text-muted">填写手机号后，贡献人以后用该手机号登录即可看到这些素材和收益。</p>
                </div>
              )}
            </fieldset>

            {mode === "proxy" && (
              <fieldset className="mb-5">
                <legend className="mb-2 font-medium">授权凭证 <span className="text-[#a3362b]">*</span></legend>
                <p className="mb-2 text-sm text-muted">拍下村民签字的纸质授权书，或录下村民口头同意授权的录音。</p>
                <Uploader value={f.proxyEvidence ? [f.proxyEvidence] : []} onChange={(v) => set("proxyEvidence", v[0] ?? null)} onBusyChange={(b) => setUploading((u) => ({ ...u, ev: b }))} max={1} captures={["photo", "audio"]} accept="image/*,audio/*,.heic,.amr,.m4a,application/pdf" />
              </fieldset>
            )}

            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-brand-600 bg-brand-50 p-3">
              <input type="checkbox" className="mt-1 h-6 w-6 shrink-0" checked={f.agreed} onChange={(e) => set("agreed", e.target.checked)} />
              <span>{mode === "public" ? "我确认这是来源社区共有的公共文化符号，并代表村委会 / 镇文化站同意按 CC BY-SA 4.0 登记。" : "我确认这是我（或我们）的素材，并同意《文化资源数字化采集与使用授权协议》。"}</span>
            </label>
          </>
        )}

        {err && <Notice tone="red" className="mt-4">{err}</Notice>}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {step > 0 && <Button type="button" variant="secondary" onClick={() => { setErr(null); setStep(step - 1); }}>上一步</Button>}
          {step < 3 ? (
            <Button type="button" onClick={next} disabled={busy || anyUploading}>{busy ? "保存中…" : anyUploading ? "文件上传中…" : "下一步"}</Button>
          ) : (
            <Button type="button" onClick={submit} disabled={busy || anyUploading}>{busy ? "提交中…" : anyUploading ? "文件上传中…" : "提交审核"}</Button>
          )}
          <span className="text-sm text-muted" aria-live="polite">
            {saving === "saving" ? "正在保存草稿…" : saving === "saved" ? `草稿已自动保存 ${savedAt}` : saving === "error" ? "草稿保存失败，网络恢复后会重试" : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
