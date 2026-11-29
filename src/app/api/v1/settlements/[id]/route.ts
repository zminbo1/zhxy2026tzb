import { route } from "@/server/http";
import { getSettlement } from "@/server/services/settlements";

export const GET = route<{ id: string }>(async (_req, { actor, params }) => getSettlement(actor, params.id));
