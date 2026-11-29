import { route, body } from "@/server/http";
import { elementSchema, getElement, updateElement } from "@/server/services/bindings";

export const GET = route<{ id: string }>(async (_req, { actor, params }) => getElement(actor, params.id));
export const PATCH = route<{ id: string }>(async (req, { actor, params }) => updateElement(actor, params.id, await body(req, elementSchema)));
