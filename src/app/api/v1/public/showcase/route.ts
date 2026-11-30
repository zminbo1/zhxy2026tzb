import { route } from "@/server/http";
import { FEATURED_CODE, getStory } from "@/server/services/story";
import { notFound } from "@/server/errors";

/** 公开：首页 / 小程序首页的“代表作品”案例（默认 BD-005，可用 FEATURED_TRACE_CODE 修改） */
export const GET = route(async () => {
  const s = await getStory(FEATURED_CODE());
  if (!s) throw notFound("代表作品不存在");
  return s;
});
