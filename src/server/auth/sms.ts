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

let provider: SmsProvider | null = null;

export function getSmsProvider(): SmsProvider {
  if (!provider) {
    switch (process.env.SMS_PROVIDER ?? "console") {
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
