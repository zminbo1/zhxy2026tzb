import { route, body } from "@/server/http";
import { objectionSchema, raiseObjection } from "@/server/services/settlements";

export const POST = route<{ id: string }>(async (req, { actor, params }) => raiseObjection(actor, params.id, await body(req, objectionSchema)));
