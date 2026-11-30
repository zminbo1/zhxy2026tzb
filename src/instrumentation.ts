/** 服务启动时：定时补发未投递的微信订阅消息（事务提交前触发的投递会在这里补上） */
export async function register() {
  // 必须写成 if 包裹的动态导入（而不是提前 return），打包器才能在 edge 运行时剔除 node:crypto 依赖
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.WX_DISPATCH_DISABLED !== "true") {
    const { dispatchWx } = await import("./server/miniprogram/subscribe");
    const tick = () => dispatchWx().catch((e) => console.error("[wx] 定时投递失败", e));
    setInterval(tick, 60_000).unref?.();
    setTimeout(tick, 5_000).unref?.();
  }
}
