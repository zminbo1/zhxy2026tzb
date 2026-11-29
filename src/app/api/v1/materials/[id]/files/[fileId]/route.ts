import { route } from "@/server/http";
import { removeRiskyFile } from "@/server/services/materials";

/** FR-MP-902：审核人员删除被机器检测判为风险的文件 */
export const DELETE = route<{ id: string; fileId: string }>(async (_req, { actor, params }) => {
  await removeRiskyFile(actor, params.id, params.fileId);
  return { ok: true };
});
