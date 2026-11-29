import Link from "next/link";
import { TraceSearch } from "@/components/public/trace-search";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-2xl font-bold">页面不存在</h1>
      <p className="mt-2 text-muted">您访问的页面不存在或已移动。可以 <Link href="/" className="underline">返回首页</Link>，或直接查询确权编号：</p>
      <div className="mt-5"><TraceSearch big /></div>
    </main>
  );
}
