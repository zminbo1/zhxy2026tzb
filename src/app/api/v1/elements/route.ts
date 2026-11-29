import { route, body } from "@/server/http";
import { createElement, elementSchema, listElements } from "@/server/services/bindings";

export const GET = route(async (req, { actor }) => ({
  items: await listElements(actor, { mine: req.nextUrl.searchParams.get("mine") === "1", status: req.nextUrl.searchParams.get("status") ?? undefined }),
}));
export const POST = route(async (req, { actor }) => createElement(actor, await body(req, elementSchema)));
