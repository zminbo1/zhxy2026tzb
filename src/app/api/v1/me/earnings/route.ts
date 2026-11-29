import { route } from "@/server/http";
import { myEarnings } from "@/server/services/settlements";

export const GET = route(async (_req, { actor }) => myEarnings(actor));
