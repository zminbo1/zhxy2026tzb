import { route } from "@/server/http";
import { markRead } from "@/server/services/me";

export const POST = route<{ id: string }>(async (_req, { actor, params }) => {
  await markRead(actor, params.id);
  return { ok: true };
});
