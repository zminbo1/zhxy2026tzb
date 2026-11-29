import { route } from "@/server/http";
import { getPublicUnit } from "@/server/services/public";
import { notFound } from "@/server/errors";

export const GET = route<{ slug: string }>(async (_req, { params }) => {
  const u = await getPublicUnit(params.slug);
  if (!u) throw notFound("单元不存在");
  return u;
});
