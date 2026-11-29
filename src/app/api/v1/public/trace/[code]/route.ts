import { route } from "@/server/http";
import { getTrace } from "@/server/services/public";
import { notFound } from "@/server/errors";
import { LEGAL_NOTICE } from "@/lib/labels";

export const GET = route<{ code: string }>(async (_req, { params }) => {
  const t = await getTrace(params.code);
  if (!t) throw notFound("确权编号不存在");
  return { ...t, legalNotice: LEGAL_NOTICE };
});
