import type { NextRequest } from "next/server";
import { route } from "@/server/http";
import { voidSettlement } from "@/server/services/settlements";
import { revalidateSettlementTraces } from "@/server/services/story";

export const POST = route<{ id: string }>(async (req: NextRequest, { actor, params }) => {
  const r = await voidSettlement(actor, params.id, await req.json().catch(() => ({})));
  await revalidateSettlementTraces(params.id);
  return r;
});
