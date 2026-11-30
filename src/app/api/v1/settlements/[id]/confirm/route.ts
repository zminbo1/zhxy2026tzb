import { route } from "@/server/http";
import { confirmSettlement } from "@/server/services/settlements";
import { revalidateSettlementTraces } from "@/server/services/story";

export const POST = route<{ id: string }>(async (_req, { actor, params }) => {
  const r = await confirmSettlement(actor, params.id);
  await revalidateSettlementTraces(params.id);
  return r;
});
