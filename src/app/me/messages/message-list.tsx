"use client";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { Button, cx } from "@/components/ui";
import { formatDateTime } from "@/lib/format";

interface N { id: string; title: string; body: string; link: string | null; readAt: string | null; createdAt: string }

export function MessageList({ items, unread }: { items: N[]; unread: number }) {
  const router = useRouter();
  async function open(n: N) {
    if (!n.readAt) await api(`/notifications/${n.id}/read`, { method: "POST" }).catch(() => {});
    if (n.link) router.push(n.link);
    else router.refresh();
  }
  return (
    <>
      {unread > 0 && (
        <Button variant="secondary" className="mb-3" onClick={async () => { await api(`/notifications/all/read`, { method: "POST" }); router.refresh(); }}>全部标为已读</Button>
      )}
      <ul className="space-y-2">
        {items.map((n) => (
          <li key={n.id}>
            <button type="button" onClick={() => open(n)} className={cx("block w-full rounded-xl border bg-white p-4 text-left hover:border-brand-500", n.readAt ? "border-line" : "border-brand-500")}>
              <div className="flex items-center gap-2">
                {!n.readAt && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#a3362b]" aria-label="未读" />}
                <span className="font-bold">{n.title}</span>
              </div>
              {n.body && <div className="mt-1 text-muted">{n.body}</div>}
              <div className="mt-1 text-sm text-muted">{formatDateTime(n.createdAt)}</div>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
