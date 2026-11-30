import type { Db } from "./db";
import { NOTIFICATION_TEMPLATE, scheduleWxDispatch } from "./miniprogram/subscribe";

/**
 * 站内通知（FR-703）。需要推送到微信的类型（小程序 SRS FR-MP-503）标记 wxState = pending，
 * 事务提交后由订阅消息投递任务发送；发送失败不影响业务。
 */
export async function notify(
  db: Db,
  userIds: (string | null | undefined)[],
  n: { type: string; title: string; body?: string; link?: string },
) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  if (!ids.length) return;
  const wx = NOTIFICATION_TEMPLATE[n.type] ? "pending" : null;
  await db.notification.createMany({
    data: ids.map((userId) => ({ userId, type: n.type, title: n.title, body: n.body ?? "", link: n.link ?? null, wxState: wx })),
  });
  if (wx) scheduleWxDispatch();
}
