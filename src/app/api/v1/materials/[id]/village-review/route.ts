import { route, body } from "@/server/http";
import { reviewSchema, villageReview } from "@/server/services/materials";

export const POST = route<{ id: string }>(async (req, { actor, params }) => villageReview(actor, params.id, await body(req, reviewSchema)));
