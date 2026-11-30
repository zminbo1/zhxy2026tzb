import { route } from "@/server/http";
import { badRequest } from "@/server/errors";
import { templatesForScene } from "@/server/miniprogram/subscribe";

/** 各场景应请求的订阅模板 ID（模板 ID 只在后端配置） */
export const GET = route(async (req) => {
  const items = await templatesForScene(req.nextUrl.searchParams.get("scene") ?? "");
  if (!items) throw badRequest("SCENE_INVALID", "场景不对");
  return { items };
});
