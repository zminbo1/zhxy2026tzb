import type { NextRequest } from "next/server";
import { route } from "@/server/http";
import { resolveObjection } from "@/server/services/settlements";

export const POST = route<{ id: string }>(async (req: NextRequest, { actor, params }) => resolveObjection(actor, params.id, await req.json().catch(() => ({}))));
