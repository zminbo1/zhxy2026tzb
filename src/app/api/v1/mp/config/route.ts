import { route } from "@/server/http";
import { mpConfig } from "@/server/miniprogram/config";
import { appBaseUrl } from "@/server/url";

/** 小程序启动配置：是否模拟微信接口（演示环境显示演示账号）、默认片区、网站地址。不含任何密钥 */
export const GET = route(async () => {
  const c = mpConfig();
  return {
    wechat: c.provider,
    demo: c.demo,
    defaultCluster: process.env.DEFAULT_CLUSTER_SLUG ?? "jingtou",
    websiteUrl: appBaseUrl(),
  };
});
