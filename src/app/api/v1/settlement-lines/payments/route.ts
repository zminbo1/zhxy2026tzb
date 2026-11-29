import { route, body } from "@/server/http";
import { paymentSchema, registerPayments } from "@/server/services/settlements";

export const POST = route(async (req, { actor }) => registerPayments(actor, await body(req, paymentSchema)));
