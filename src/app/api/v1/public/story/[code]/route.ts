import { route } from "@/server/http";
import { getStory } from "@/server/services/story";
import { notFound } from "@/server/errors";
import { LEGAL_NOTICE } from "@/lib/labels";

/** 公开：一件作品的来源—设计—应用—收益分配链（小程序溯源页、首页案例共用）。只含汇总金额，不含个人姓名对应的金额 */
export const GET = route<{ code: string }>(async (_req, { params }) => {
  const s = await getStory(params.code);
  if (!s) throw notFound("确权编号不存在");
  return { ...s, legalNotice: LEGAL_NOTICE };
});
