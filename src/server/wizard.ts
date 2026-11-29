import { prisma } from "./db";
import { clusterScope, villageAdminUnits, type Actor } from "./auth/actor";
import { renderMarkdown } from "@/lib/markdown";
import { canEditDraftOf } from "./services/materials";
import type { WizardDraft, WizardProps } from "@/components/material-wizard";

/** 组装素材提交向导所需的数据（可选单元、协议、已有草稿） */
export async function loadWizardProps(actor: Actor, mode: WizardProps["mode"], draftId?: string): Promise<Omit<WizardProps, "doneHref"> | { error: string }> {
  let unitIds: string[] = [];
  if (mode === "self") unitIds = actor.unitId ? [actor.unitId] : [];
  else if (mode === "proxy") unitIds = villageAdminUnits(actor);
  else {
    const rs = clusterScope(actor, "town_reviewer");
    const rsUnits = rs === "all" ? await prisma.unit.findMany({ where: { enabled: true } }) : rs.length ? await prisma.unit.findMany({ where: { enabled: true, clusterId: { in: rs } } }) : [];
    unitIds = [...new Set([...villageAdminUnits(actor), ...rsUnits.map((u) => u.id)])];
  }
  const units = await prisma.unit.findMany({ where: { id: { in: unitIds }, enabled: true }, orderBy: { sortOrder: "asc" } });
  if (!units.length) return { error: mode === "self" ? "请先在个人资料中设置所属村落" : "您没有可提交素材的村落" };
  const allUnits = await prisma.unit.findMany({ where: { enabled: true }, orderBy: { sortOrder: "asc" } });
  const ag = await prisma.agreementVersion.findFirst({ where: { effectiveAt: { lte: new Date() } }, orderBy: { effectiveAt: "desc" } });
  if (!ag) return { error: "尚未配置授权协议" };

  let draft: WizardDraft | null = null;
  if (draftId) {
    const m = await prisma.material.findUnique({ where: { id: draftId }, include: { unit: true, contributors: { include: { user: true, communityUnit: true }, orderBy: { id: "asc" } } } });
    if (!m || m.status !== "draft") return { error: "草稿不存在或已提交" };
    if (!canEditDraftOf(actor, m)) return { error: "无权编辑该草稿" };
    const files = await prisma.file.findMany({ where: { ownerType: "material", ownerId: m.id }, orderBy: { sortOrder: "asc" } });
    const ev = m.proxyEvidenceFileId ? await prisma.file.findUnique({ where: { id: m.proxyEvidenceFileId } }) : null;
    const toUp = (f: { id: string; originalName: string; mime: string; size: number; thumbKey: string | null }) => ({ id: f.id, originalName: f.originalName, mime: f.mime, size: f.size, hasThumb: !!f.thumbKey });
    draft = {
      id: m.id,
      unitId: m.unitId,
      type: m.type,
      title: m.title,
      description: m.description,
      sourceNote: m.sourceNote,
      licenseLevel: m.licenseLevel,
      attribution: m.attribution,
      contributors: m.contributors.map((c) => ({
        userId: c.userId,
        communityUnitId: c.communityUnitId,
        name: c.user?.realName ?? c.communityUnit?.name ?? "",
        percent: String(c.sharePercent / 100),
      })),
      files: files.map(toUp),
      proxyEvidence: ev ? toUp(ev) : null,
      agreed: !!m.agreedAt,
      lastReviewReason: m.lastReviewReason,
    };
    if (!units.some((u) => u.id === m.unitId)) {
      const u = await prisma.unit.findUnique({ where: { id: m.unitId } });
      if (u) units.push(u);
    }
  }
  return {
    mode,
    units: units.map((u) => ({ id: u.id, name: u.name })),
    allUnits: allUnits.map((u) => ({ id: u.id, name: u.name })),
    me: { id: actor.id, name: actor.realName },
    agreement: { version: ag.version, title: ag.title, html: renderMarkdown(ag.contentMarkdown) },
    draft,
  };
}
