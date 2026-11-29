import { route } from "@/server/http";
import { getAgreement } from "@/server/services/public";
import { notFound } from "@/server/errors";

export const GET = route(async () => {
  const a = await getAgreement();
  if (!a) throw notFound("尚未配置授权协议");
  return a;
});
