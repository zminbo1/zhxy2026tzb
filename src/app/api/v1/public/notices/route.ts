import { route } from "@/server/http";
import { listPublicNotices } from "@/server/services/public";

export const GET = route(async () => ({ items: await listPublicNotices() }));
