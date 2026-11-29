import { route } from "@/server/http";
import { listUnitPeople } from "@/server/services/materials";

export const GET = route<{ id: string }>(async (_req, { actor, params }) => ({ items: await listUnitPeople(actor, params.id) }));
