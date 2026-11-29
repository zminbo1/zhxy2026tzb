import { route, body } from "@/server/http";
import { clusterSchema, upsertCluster } from "@/server/services/admin";

export const PATCH = route<{ id: string }>(async (req, { actor, params }) => upsertCluster(actor, params.id, await body(req, clusterSchema)));
