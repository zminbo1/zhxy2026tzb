import { route, body } from "@/server/http";
import { reviewSchema, townReview } from "@/server/services/materials";

export const POST = route<{ id: string }>(async (req, { actor, params }) => townReview(actor, params.id, await body(req, reviewSchema)));
