import { getActor } from "@/server/http";
import { activeBindingOptions, operatorClusters } from "@/server/options";
import { Notice, PageHeader } from "@/components/ui";
import { RevenueForm } from "../revenue-form";

export default async function NewRevenue() {
  const a = (await getActor())!;
  const clusters = await operatorClusters(a);
  if (!clusters.length) return <Notice tone="red">只有运营专员可以录入收益</Notice>;
  const bindings = await activeBindingOptions(clusters.map((c) => c.id));
  return (
    <div className="max-w-3xl">
      <PageHeader title="录入收益" />
      <RevenueForm clusters={clusters.map((c) => ({ id: c.id, name: c.name }))} bindings={bindings} />
    </div>
  );
}
