import type { NextRequest } from "next/server";
import { route } from "@/server/http";
import { adminUnlockEdit, deleteDraft, getMaterial, updateDraft } from "@/server/services/materials";
import { prisma } from "@/server/db";
import { notFound } from "@/server/errors";

export const GET = route<{ id: string }>(async (_req, { actor, params }) => getMaterial(actor, params.id));

/** 草稿编辑；入库后只有管理员可“解锁修改”（须带 reason） */
export const PATCH = route<{ id: string }>(async (req: NextRequest, { actor, params }) => {
  const data = await req.json();
  const m = await prisma.material.findUnique({ where: { id: params.id } });
  if (!m) throw notFound("素材不存在");
  if (m.status !== "draft" && data && typeof data === "object" && "reason" in data) {
    return adminUnlockEdit(actor, params.id, data);
  }
  return updateDraft(actor, params.id, data);
});

export const DELETE = route<{ id: string }>(async (_req, { actor, params }) => {
  await deleteDraft(actor, params.id);
  return { ok: true };
});
