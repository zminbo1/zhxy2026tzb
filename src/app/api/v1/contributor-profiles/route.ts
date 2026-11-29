import { route, body } from "@/server/http";
import { createContributorProfile, profileSchema } from "@/server/services/materials";

export const POST = route(async (req, { actor }) => createContributorProfile(actor, await body(req, profileSchema)));
