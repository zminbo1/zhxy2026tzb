/** 服务启动时：定时补发未投递的微信订阅消息（事务提交前触发的投递会在这里补上） */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.WX_DISPATCH_DISABLED === "true") return;
  const { dispatchWx } = await import("./server/miniprogram/subscribe");
  const tick = () => dispatchWx().catch((e) => console.error("[wx] 定时投递失败", e));
  setInterval(tick, 60_000).unref?.();
  setTimeout(tick, 5_000).unref?.();
}
