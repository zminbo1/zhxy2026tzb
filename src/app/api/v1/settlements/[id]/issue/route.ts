import { route } from "@/server/http";
import { issueSettlement } from "@/server/services/settlements";
import { revalidateSettlementTraces } from "@/server/services/story";

export const POST = route<{ id: string }>(async (_req, { actor, params }) => {
  const r = await issueSettlement(actor, params.id);
  await revalidateSettlementTraces(params.id);
  return r;
});
