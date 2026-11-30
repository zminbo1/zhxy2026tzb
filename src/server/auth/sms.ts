/** 短信服务接口（SRS 6.3）：第一版只提供“控制台打印”的模拟实现；接入阿里云 / 腾讯云时只替换实现。 */
export interface SmsProvider {
  sendCode(phone: string, code: string): Promise<void>;
}

class ConsoleSmsProvider implements SmsProvider {
  async sendCode(phone: string, code: string) {
    const masked = `${phone.slice(0, 3)}****${phone.slice(-4)}`;
    // 演示 / 开发环境：验证码打印在服务端日志
    console.info(`[sms:mock] 验证码已发送至 ${masked}：${code}`);
  }
}

/** 腾讯云短信（TC3-HMAC-SHA256 签名）。模板需含两个参数：{1} 验证码、{2} 有效分钟数 */
class TencentSmsProvider implements SmsProvider {
  async sendCode(phone: string, code: string) {
    const { createHash, createHmac } = await import("node:crypto");
    const env = (k: string) => process.env[k] ?? "";
    const host = "sms.tencentcloudapi.com";
    const timestamp = Math.floor(Date.now() / 1000);
    const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
    const payload = JSON.stringify({
      PhoneNumberSet: [`+86${phone}`],
      SmsSdkAppId: env("TENCENT_SMS_SDK_APP_ID"),
      SignName: env("TENCENT_SMS_SIGN_NAME"),
      TemplateId: env("TENCENT_SMS_TEMPLATE_ID"),
      TemplateParamSet: [code, "5"],
    });
    const hash = (x: string) => createHash("sha256").update(x).digest("hex");
    const hmac = (key: string | Buffer, x: string) => createHmac("sha256", key).update(x).digest();
    const canonical = ["POST", "/", "", `content-type:application/json; charset=utf-8\nhost:${host}\n`, "content-type;host", hash(payload)].join("\n");
    const scope = `${date}/sms/tc3_request`;
    const toSign = ["TC3-HMAC-SHA256", String(timestamp), scope, hash(canonical)].join("\n");
    const kSigning = hmac(hmac(hmac(`TC3${env("TENCENT_SMS_SECRET_KEY")}`, date), "sms"), "tc3_request");
    const signature = createHmac("sha256", kSigning).update(toSign).digest("hex");
    const res = await fetch(`https://${host}`, {
      method: "POST",
      headers: {
        Authorization: `TC3-HMAC-SHA256 Credential=${env("TENCENT_SMS_SECRET_ID")}/${scope}, SignedHeaders=content-type;host, Signature=${signature}`,
        "Content-Type": "application/json; charset=utf-8",
        Host: host,
        "X-TC-Action": "SendSms",
        "X-TC-Timestamp": String(timestamp),
        "X-TC-Version": "2021-01-11",
        "X-TC-Region": process.env.TENCENT_SMS_REGION || "ap-guangzhou",
      },
      body: payload,
    });
    const json = (await res.json()) as { Response?: { Error?: { Message: string }; SendStatusSet?: { Code: string; Message: string }[] } };
    const st = json.Response?.SendStatusSet?.[0];
    const err = json.Response?.Error?.Message || (st && st.Code !== "Ok" ? st.Message : "");
    if (err) throw new Error(`短信发送失败：${err}`);
  }
}

let provider: SmsProvider | null = null;

export function getSmsProvider(): SmsProvider {
  if (!provider) {
    switch (process.env.SMS_PROVIDER ?? "console") {
      case "tencent":
        provider = new TencentSmsProvider();
        break;
      // case "aliyun": provider = new AliyunSmsProvider(...); break;  // 待接入
      default:
        provider = new ConsoleSmsProvider();
    }
  }
  return provider;
}

export function setSmsProvider(p: SmsProvider) {
  provider = p;
}
