export function TraceSearch({ big = false, defaultValue = "" }: { big?: boolean; defaultValue?: string }) {
  return (
    <form action="/trace" method="get" className="flex w-full max-w-xl gap-2" role="search">
      <label htmlFor="trace-code" className="sr-only">确权编号</label>
      <input
        id="trace-code"
        name="code"
        defaultValue={defaultValue}
        placeholder="输入确权编号，如 BD-005"
        autoComplete="off"
        className={`min-w-0 flex-1 rounded-lg border border-line bg-white px-3 ${big ? "min-h-12 text-lg" : "min-h-11"}`}
      />
      <button type="submit" className={`shrink-0 rounded-lg bg-brand-600 px-5 font-medium text-white hover:bg-brand-700 ${big ? "min-h-12 text-lg" : "min-h-11"}`}>
        溯源查询
      </button>
    </form>
  );
}
