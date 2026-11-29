import { route } from "@/server/http";
import { confirmSettlement } from "@/server/services/settlements";

export const POST = route<{ id: string }>(async (_req, { actor, params }) => confirmSettlement(actor, params.id));
