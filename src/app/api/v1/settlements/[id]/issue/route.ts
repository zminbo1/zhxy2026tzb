import { route } from "@/server/http";
import { issueSettlement } from "@/server/services/settlements";

export const POST = route<{ id: string }>(async (_req, { actor, params }) => issueSettlement(actor, params.id));
