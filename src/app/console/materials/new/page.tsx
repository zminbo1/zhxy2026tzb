import { getActor } from "@/server/http";
import { loadWizardProps } from "@/server/wizard";
import { MaterialWizard } from "@/components/material-wizard";
import { Notice, PageHeader } from "@/components/ui";

export default async function ConsoleNewMaterial({ searchParams }: { searchParams: Promise<{ mode?: string; id?: string }> }) {
  const a = (await getActor())!;
  const sp = await searchParams;
  const mode = sp.mode === "public" ? "public" : "proxy";
  const props = await loadWizardProps(a, mode, sp.id);
  return (
    <div className="max-w-3xl">
      <PageHeader title={mode === "public" ? "登记公共文化符号" : "代录入素材"} desc={mode === "public" ? "只能由村委会（村级管理员）或镇文化站（镇级审核员）提交；镇级审核员提交的须由另一名审核员或管理员终审。" : "替不会用手机的村民提交素材。提交后直接进入镇级终审。"} />
      {"error" in props ? <Notice tone="red">{props.error}</Notice> : <MaterialWizard {...props} doneHref="/console/materials/:id?submitted=1" />}
    </div>
  );
}
