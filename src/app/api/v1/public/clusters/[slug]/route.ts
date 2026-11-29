import { route } from "@/server/http";
import { getCluster } from "@/server/services/public";
import { notFound } from "@/server/errors";

export const GET = route<{ slug: string }>(async (_req, { params }) => {
  const c = await getCluster(params.slug);
  if (!c) throw notFound("片区不存在");
  return c;
});
