import type { Db } from "./db";

/** 站内通知（FR-703） */
export async function notify(
  db: Db,
  userIds: (string | null | undefined)[],
  n: { type: string; title: string; body?: string; link?: string },
) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  if (!ids.length) return;
  await db.notification.createMany({
    data: ids.map((userId) => ({ userId, type: n.type, title: n.title, body: n.body ?? "", link: n.link ?? null })),
  });
}
