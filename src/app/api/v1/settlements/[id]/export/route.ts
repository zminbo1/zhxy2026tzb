import { route } from "@/server/http";
import { exportPdf, exportXlsx } from "@/server/services/exports";

export const GET = route<{ id: string }>(async (req, { actor, params }) => {
  const pdf = req.nextUrl.searchParams.get("format") === "pdf";
  const { buffer, filename } = pdf ? await exportPdf(actor, params.id) : await exportXlsx(actor, params.id);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": pdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "private, no-store",
    },
  });
});
