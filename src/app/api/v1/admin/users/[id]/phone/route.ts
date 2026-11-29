import { route } from "@/server/http";
import { revealPhone } from "@/server/services/admin";

export const GET = route<{ id: string }>(async (_req, { actor, params }) => revealPhone(actor, params.id));
