import type { NextRequest } from "next/server";
import { route } from "@/server/http";
import { confirmBinding } from "@/server/services/bindings";

export const POST = route<{ id: string }>(async (req: NextRequest, { actor, params }) => confirmBinding(actor, params.id, await req.json().catch(() => ({}))));
