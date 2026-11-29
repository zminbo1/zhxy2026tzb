import { route } from "@/server/http";
import { searchContributors } from "@/server/miniprogram/village";

/** 代录入时搜索本村贡献人：仅返回姓名和脱敏手机号；仅 village_admin 且限本村 */
export const GET = route(async (req, { actor }) => {
  const sp = req.nextUrl.searchParams;
  return searchContributors(actor, { unitId: sp.get("unitId"), q: sp.get("q") });
});
