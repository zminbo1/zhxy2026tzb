import QRCode from "qrcode";
import { route } from "@/server/http";
import { getTrace } from "@/server/services/public";
import { notFound } from "@/server/errors";
import { absoluteUrl } from "@/server/url";

export const GET = route<{ code: string }>(async (req, { params }) => {
  const t = await getTrace(params.code);
  if (!t) throw notFound("确权编号不存在");
  const url = absoluteUrl(req, `/trace/${t.code}`);
  const format = req.nextUrl.searchParams.get("format") === "svg" ? "svg" : "png";
  const download = req.nextUrl.searchParams.get("download") === "1";
  const headers: Record<string, string> = { "Cache-Control": "public, max-age=86400" };
  if (download) headers["Content-Disposition"] = `attachment; filename="${t.code}.${format}"`;
  if (format === "svg") {
    const svg = await QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 2 });
    return new Response(svg, { headers: { ...headers, "Content-Type": "image/svg+xml" } });
  }
  const png = await QRCode.toBuffer(url, { type: "png", width: 1024, errorCorrectionLevel: "M", margin: 2 });
  return new Response(new Uint8Array(png), { headers: { ...headers, "Content-Type": "image/png" } });
});
