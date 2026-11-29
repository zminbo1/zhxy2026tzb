import { route } from "@/server/http";
import { getBindingDetail } from "@/server/services/bindings";

export const GET = route<{ id: string }>(async (_req, { actor, params }) => getBindingDetail(actor, params.id));
