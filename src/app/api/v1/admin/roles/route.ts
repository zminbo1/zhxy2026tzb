import { route, body } from "@/server/http";
import { grantRole, roleSchema } from "@/server/services/admin";

export const POST = route(async (req, { actor }) => grantRole(actor, await body(req, roleSchema)));
