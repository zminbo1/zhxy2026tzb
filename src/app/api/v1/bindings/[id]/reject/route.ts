import type { NextRequest } from "next/server";
import { route } from "@/server/http";
import { rejectBinding } from "@/server/services/bindings";

export const POST = route<{ id: string }>(async (req: NextRequest, { actor, params }) => rejectBinding(actor, params.id, await req.json().catch(() => ({}))));
