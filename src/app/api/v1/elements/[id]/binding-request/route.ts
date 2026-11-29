import { route } from "@/server/http";
import { requestBinding } from "@/server/services/bindings";

export const POST = route<{ id: string }>(async (_req, { actor, params }) => requestBinding(actor, params.id));
