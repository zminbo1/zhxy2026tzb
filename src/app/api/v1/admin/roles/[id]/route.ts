import { route } from "@/server/http";
import { revokeRole } from "@/server/services/admin";

export const DELETE = route<{ id: string }>(async (_req, { actor, params }) => {
  await revokeRole(actor, params.id);
  return { ok: true };
});
