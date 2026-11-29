"use client";
import { useState } from "react";

/** 内容摘要值：默认显示前 12 位，可展开全文 */
export function HashText({ hash }: { hash: string }) {
  const [full, setFull] = useState(false);
  if (!hash) return <span>—</span>;
  return (
    <span className="font-mono text-sm break-all">
      {full ? hash : `${hash.slice(0, 12)}…`}
      <button type="button" onClick={() => setFull(!full)} className="ml-2 min-h-8 rounded px-2 text-brand-700 underline">
        {full ? "收起" : "展开全文"}
      </button>
    </span>
  );
}
