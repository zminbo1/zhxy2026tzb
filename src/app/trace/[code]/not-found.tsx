import { TraceSearch } from "@/components/public/trace-search";

export default function TraceNotFound() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-2xl font-bold">没有找到这个确权编号</h1>
      <p className="mt-2 text-muted">请核对编号（格式如 BD-005，不区分大小写），或重新查询：</p>
      <div className="mt-5"><TraceSearch big /></div>
    </main>
  );
}
