import { route } from "@/server/http";
import { getAgreement } from "@/server/services/public";
import { notFound } from "@/server/errors";

export const GET = route<{ version: string }>(async (_req, { params }) => {
  const a = await getAgreement(params.version);
  if (!a) throw notFound("协议版本不存在");
  return a;
});
