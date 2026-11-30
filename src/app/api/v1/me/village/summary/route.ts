import { route } from "@/server/http";
import { villageSummary } from "@/server/miniprogram/village";

/** FR-MP-401 村级工作台概览；仅 village_admin */
export const GET = route(async (req, { actor }) => villageSummary(actor, req.nextUrl.searchParams.get("unitId")));
