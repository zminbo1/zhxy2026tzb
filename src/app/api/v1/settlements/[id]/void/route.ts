import type { NextRequest } from "next/server";
import { route } from "@/server/http";
import { voidSettlement } from "@/server/services/settlements";

export const POST = route<{ id: string }>(async (req: NextRequest, { actor, params }) => voidSettlement(actor, params.id, await req.json().catch(() => ({}))));
