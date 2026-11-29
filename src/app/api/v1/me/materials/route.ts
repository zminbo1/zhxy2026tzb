import { route, query } from "@/server/http";
import { listMaterials } from "@/server/services/materials";

export const GET = route(async (req, { actor }) => {
  const { page, pageSize } = query(req);
  return listMaterials(actor, { mine: true }, page, pageSize);
});
