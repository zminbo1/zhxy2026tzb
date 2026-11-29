import { pageActor } from "@/server/page-auth";
import { listNotifications } from "@/server/services/me";
import { Empty, PageHeader, Pager } from "@/components/ui";
import { MessageList } from "./message-list";

export default async function Messages({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const a = await pageActor("/me/messages", { allowIncomplete: true });
  const page = parseInt((await searchParams).page ?? "1", 10) || 1;
  const r = await listNotifications(a, page, 20);
  return (
    <main>
      <PageHeader title="消息" desc={`共 ${r.total} 条，未读 ${r.unread} 条`} />
      {r.items.length === 0 ? <Empty>暂无消息</Empty> : <MessageList items={r.items.map((n) => ({ ...n, createdAt: n.createdAt.toISOString(), readAt: n.readAt?.toISOString() ?? null }))} unread={r.unread} />}
      <Pager page={r.page} pageSize={r.pageSize} total={r.total} href={(p) => `/me/messages?page=${p}`} />
    </main>
  );
}
