import Link from "next/link";
import type { getMaterial } from "@/server/services/materials";
import { attributionText } from "@/lib/attribution";
import { ATTRIBUTIONS, LICENSE_LEVELS, MATERIAL_TYPES, label } from "@/lib/labels";
import { formatBp, formatDateTime } from "@/lib/format";
import { Badge, Card, Notice } from "./ui";
import { BindingStatus, MaterialStatus } from "./status";
import { FileList } from "./file-list";

type D = Awaited<ReturnType<typeof getMaterial>>;

export function MaterialDetail({ d, showPeople = true, canRemoveRisky = false }: { d: D; showPeople?: boolean; canRemoveRisky?: boolean }) {
  const m = d.material;
  const secByFile = Object.fromEntries(d.mpFiles.map((f) => [f.id, f.secResult]));
  return (
    <div className="space-y-4">
      {d.secHints.map((h) => (
        <Notice key={h.text} tone={h.level === "danger" ? "red" : h.level === "warn" ? "amber" : "blue"}>
          机器检测：{h.text}
        </Notice>
      ))}
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <MaterialStatus s={m.status} />
          <Badge>{label(MATERIAL_TYPES, m.type)}</Badge>
          <Badge tone="green">{label(LICENSE_LEVELS, m.licenseLevel)}</Badge>
          {m.isPublicSymbol && <Badge tone="amber">公共文化符号 · CC BY-SA 4.0</Badge>}
          {m.isProxyEntry && <Badge tone="blue">代录入</Badge>}
          {m.isLegacy && <Badge tone="blue">历史台账</Badge>}
          {m.submitChannel === "miniprogram" && <Badge>小程序提交</Badge>}
          {m.villageReviewSkipped && <Badge tone="amber">已跳过村级初审</Badge>}
        </div>
        <h2 className="mt-2 text-xl font-bold">{m.title || "（未填写标题）"}</h2>
        <dl className="mt-3 grid grid-cols-[6rem_1fr] gap-x-3 gap-y-1.5">
          <dt className="text-muted">素材编号</dt><dd>{m.code ?? "提交后生成"}</dd>
          <dt className="text-muted">所属村落</dt><dd>{m.unit.name}{m.lockedAt && <span className="ml-2 text-sm text-muted">🔒 入库已锁定</span>}</dd>
          <dt className="text-muted">来源说明</dt><dd>{m.sourceNote || "—"}</dd>
          <dt className="text-muted">署名方式</dt><dd>{m.isPublicSymbol ? "来源社区" : label(ATTRIBUTIONS, m.attribution)}：{attributionText(m)}</dd>
          {showPeople && (<><dt className="text-muted">贡献人</dt><dd>{m.contributors.map((c) => `${c.user?.realName ?? c.communityUnit?.name ?? "—"} ${formatBp(c.sharePercent)}`).join("、")}</dd></>)}
          <dt className="text-muted">授权协议</dt><dd>{m.agreement ? <Link className="underline" href={`/agreements/${m.agreement.version}`}>{m.agreement.version}</Link> : "未同意"}{m.agreedAt && `（${formatDateTime(m.agreedAt)}）`}</dd>
          {m.prerequisiteNote && (<><dt className="text-muted">前置条件</dt><dd>{m.prerequisiteNote}</dd></>)}
        </dl>
        <p className="mt-3 whitespace-pre-line">{m.description}</p>
      </Card>
      {d.files.length > 0 && (
        <Card>
          <h3 className="mb-2 font-bold">文件（{d.files.length}）</h3>
          <FileList files={d.files.map((f) => ({ ...f, secResult: secByFile[f.id] ?? null }))} materialId={m.id} canRemoveRisky={canRemoveRisky} />
        </Card>
      )}
      <Card>
        <h3 className="mb-2 font-bold">被哪些确权元素使用</h3>
        {d.usedBy.length === 0 ? (
          <p className="text-muted">暂未被使用</p>
        ) : (
          <ul className="space-y-2">
            {d.usedBy.map((u) => (
              <li key={u.element.id} className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{u.element.title}</span>
                {u.bindings.map((b) => (
                  <span key={b.id} className="inline-flex items-center gap-1">
                    {b.code ? <Link href={`/trace/${b.code}`} className="font-mono underline">{b.code}</Link> : <span>待确认</span>}
                    <BindingStatus s={b.status} />
                    <span className="text-sm text-muted">累计调用 {b.usageCount} 次</span>
                  </span>
                ))}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <h3 className="mb-2 font-bold">审核记录</h3>
        {d.reviews.length === 0 ? <p className="text-muted">暂无</p> : (
          <ol className="space-y-1">
            {d.reviews.map((r) => (
              <li key={r.id} className="text-sm">
                {formatDateTime(r.createdAt)} · {r.stage === "village" ? "村级初审" : "镇级终审"} · {{ approve: "通过", return: "退回", reject: "驳回", skipped: "跳过" }[r.decision] ?? r.decision}
                {r.reviewerName && ` · ${r.reviewerName}`}{r.reason && `：${r.reason}`}
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
