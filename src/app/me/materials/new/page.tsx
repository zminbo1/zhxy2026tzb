import { pageActor } from "@/server/page-auth";
import { loadWizardProps } from "@/server/wizard";
import { MaterialWizard } from "@/components/material-wizard";
import { Notice, PageHeader } from "@/components/ui";

export default async function NewMaterial({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const id = (await searchParams).id;
  const a = await pageActor("/me/materials/new");
  const props = await loadWizardProps(a, "self", id);
  return (
    <main>
      <PageHeader title={id ? "继续编辑草稿" : "提交素材"} desc="提交后先由本村管理员初审，再由镇文化站终审，通过后入库。" />
      {"error" in props ? <Notice tone="red">{props.error}</Notice> : <MaterialWizard {...props} doneHref="/me/materials/:id?submitted=1" />}
    </main>
  );
}
