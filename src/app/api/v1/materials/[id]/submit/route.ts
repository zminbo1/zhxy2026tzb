import { route } from "@/server/http";
import { submitMaterial } from "@/server/services/materials";

export const POST = route<{ id: string }>(async (_req, { actor, params }) => submitMaterial(actor, params.id));
