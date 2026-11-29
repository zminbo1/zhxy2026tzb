import { route } from "@/server/http";
import { listPublicUnits } from "@/server/services/public";

export const GET = route(async (req) => {
  const units = await listPublicUnits(req.nextUrl.searchParams.get("clusterId") ?? undefined);
  return {
    items: units.map((u) => ({
      id: u.id, slug: u.slug, name: u.name, type: u.type, clusterName: u.cluster.name, intro: u.intro,
      devLevel: u.devLevel, functionTags: u.functionTags, themeColor: u.themeColor, lat: u.lat, lng: u.lng,
      bindingCount: u._count.bindingShares, materialCount: u._count.materials,
    })),
  };
});
