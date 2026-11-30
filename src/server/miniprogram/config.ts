/**
 * 微信小程序相关配置（全部来自环境变量，见 .env.example 的“微信小程序”一节）。
 * AppSecret、模板 ID 只在后端；小程序代码里不出现任何密钥（NFR-MP-11）。
 */
export type TemplateKey = "review_result" | "material_used" | "settlement_notice" | "objection_reply" | "payment" | "review_reminder";

export const TEMPLATE_KEYS: TemplateKey[] = ["review_result", "material_used", "settlement_notice", "objection_reply", "payment", "review_reminder"];

/** 各场景应请求的订阅模板（FR-MP-501；一次最多 3 个） */
export const SUBSCRIBE_SCENES: Record<string, TemplateKey[]> = {
  submit_material: ["review_result", "material_used", "settlement_notice"],
  submit_objection: ["objection_reply"],
  earnings: ["payment", "settlement_notice"],
  village_reminder: ["review_reminder"],
};

const env = (k: string, d = "") => (process.env[k] ?? d).trim();

export function mpConfig() {
  const demo = process.env.DEMO_MODE === "true";
  return {
    demo,
    /** mock：模拟微信接口（无正式 AppID 时开发、演示）；real：调用真实接口。默认随 DEMO_MODE */
    provider: (env("WX_PROVIDER") || (demo ? "mock" : "real")) as "mock" | "real",
    appId: env("WX_APPID", "wx-demo-appid"),
    secret: env("WX_SECRET"),
    msgToken: env("WX_MSG_TOKEN", demo ? "demo-msg-token" : ""),
    msgAesKey: env("WX_MSG_AES_KEY"),
    miniprogramState: env("WX_MINIPROGRAM_STATE", "formal") as "developer" | "trial" | "formal",
    wxacodeEnvVersion: env("WX_WXACODE_ENV_VERSION", "release") as "release" | "trial" | "develop",
    apiBase: env("WX_API_BASE", "https://api.weixin.qq.com"),
    templates: {
      review_result: env("WX_TPL_REVIEW_RESULT"),
      material_used: env("WX_TPL_MATERIAL_USED"),
      settlement_notice: env("WX_TPL_SETTLEMENT_NOTICE"),
      objection_reply: env("WX_TPL_OBJECTION_REPLY"),
      payment: env("WX_TPL_PAYMENT"),
      review_reminder: env("WX_TPL_REVIEW_REMINDER"),
    } as Record<TemplateKey, string>,
    templateFieldsJson: env("WX_TPL_FIELDS_JSON"),
    verifyFileName: env("WX_VERIFY_FILE_NAME"),
    verifyFileContent: env("WX_VERIFY_FILE_CONTENT"),
    /** 访问令牌 2 小时、刷新令牌 30 天（与网站登录保持时长一致） */
    accessTtlSec: Number(env("MP_ACCESS_TOKEN_TTL_SEC", "7200")) || 7200,
    refreshTtlSec: Number(env("MP_REFRESH_TOKEN_TTL_SEC", String(30 * 24 * 3600))) || 30 * 24 * 3600,
    /** 演示模式：模拟内容安全的违规 / 待确认词，以及图片音频是否立即判为通过 */
    demoRiskyWords: env("DEMO_RISKY_WORDS", "违规测试文本,risky-test").split(",").map((s) => s.trim()).filter(Boolean),
    demoReviewWords: env("DEMO_REVIEW_WORDS", "待确认测试文本,review-test").split(",").map((s) => s.trim()).filter(Boolean),
    demoMediaAutoPass: env("DEMO_MEDIA_AUTO_PASS", "true") !== "false",
    demoPhoneBalanceEmpty: env("DEMO_PHONE_BALANCE_EMPTY") === "true",
  };
}

export function secret() {
  return process.env.SESSION_SECRET ?? "dev-secret";
}
