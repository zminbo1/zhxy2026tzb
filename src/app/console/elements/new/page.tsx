import { getActor } from "@/server/http";
import { hasRole } from "@/server/auth/actor";
import { ElementForm } from "@/components/element-form";
import { Notice, PageHeader } from "@/components/ui";

export default async function NewElement() {
  const a = (await getActor())!;
  return (
    <div className="max-w-3xl">
      <PageHeader title="新建设计元素" />
      {hasRole(a, "designer") ? <ElementForm /> : <Notice tone="red">只有设计师可以上传设计元素</Notice>}
    </div>
  );
}
