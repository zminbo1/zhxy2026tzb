import { route, body } from "@/server/http";
import { generateSchema, generateSettlement } from "@/server/services/settlements";

export const POST = route(async (req, { actor }) => generateSettlement(actor, await body(req, generateSchema)));
