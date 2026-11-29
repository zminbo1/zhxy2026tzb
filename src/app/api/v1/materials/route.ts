import { route, body, query } from "@/server/http";
import { createDraft, createDraftSchema, listMaterials } from "@/server/services/materials";

export const GET = route(async (req, { actor }) => {
  const { sp, page, pageSize } = query(req);
  const pub = sp.get("isPublicSymbol");
  return listMaterials(
    actor,
    {
      unitId: sp.get("unitId") || undefined,
      type: sp.get("type") || undefined,
      status: sp.get("status") || undefined,
      licenseLevel: sp.get("licenseLevel") || undefined,
      isPublicSymbol: pub === null || pub === "" ? undefined : pub === "true",
      q: sp.get("q") || undefined,
    },
    page,
    pageSize,
  );
});

export const POST = route(async (req, { actor }) => createDraft(actor, await body(req, createDraftSchema)));
