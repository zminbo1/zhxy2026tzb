/**
 * 订阅消息（FR-MP-501 / 502）
 * - 模板 ID 只在后端配置，页面加载时先取好（requestSubscribeMessage 必须在点击事件里同步调用，不能先等网络）。
 * - 用户同意/拒绝的结果上报后端，后端按“用户 × 模板”累加额度。
 */
export type TemplateKey = 'review_result' | 'material_used' | 'settlement_notice' | 'objection_reply' | 'payment' | 'review_reminder';
export type SubscribeScene = 'submit_material' | 'submit_objection' | 'earnings' | 'village_reminder';
import { get, post } from './request';

const cache: Partial<Record<SubscribeScene, { templateKey: TemplateKey; templateId: string }[]>> = {};

export async function preloadTemplates(scene: SubscribeScene) {
  if (cache[scene]) return cache[scene]!;
  try {
    const r = await get<{ items: { templateKey: TemplateKey; templateId: string }[] }>(`/wx/subscriptions/templates?scene=${scene}`);
    cache[scene] = r.items;
  } catch {
    cache[scene] = [];
  }
  return cache[scene]!;
}

/**
 * 在点击事件处理函数里直接调用（不要在前面 await 其他东西）。
 * 无论用户同意与否都 resolve，订阅失败不影响业务。
 */
export function requestSubscribe(scene: SubscribeScene): Promise<Record<string, string>> {
  const items = (cache[scene] ?? []).slice(0, 3); // 一次最多 3 个
  if (!items.length) return Promise.resolve({});
  const isMock = items.every((i) => i.templateId.startsWith('mock-'));
  return new Promise((resolve) => {
    const report = (raw: Record<string, string>) => {
      const results: Record<string, string> = {};
      for (const i of items) if (raw[i.templateId]) results[i.templateKey] = raw[i.templateId];
      if (Object.keys(results).length) post('/wx/subscriptions', { results }).catch(() => {});
      resolve(results);
    };
    if (isMock) {
      // 演示环境：没有真实模板，用一个普通弹窗模拟“是否接收通知”
      wx.showModal({
        title: '接收微信通知',
        content: '审核结果、收益公示等有消息时，在微信“服务通知”里提醒你。（演示环境模拟）',
        confirmText: '允许',
        cancelText: '不用了',
        success: (r) => report(Object.fromEntries(items.map((i) => [i.templateId, r.confirm ? 'accept' : 'reject']))),
        fail: () => resolve({}),
      });
      return;
    }
    wx.requestSubscribeMessage({
      tmplIds: items.map((i) => i.templateId),
      success: (r) => report(r as unknown as Record<string, string>),
      fail: () => resolve({}),
    });
  });
}
