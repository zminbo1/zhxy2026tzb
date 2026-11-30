/** 我的收益（FR-MP-602）：按季度显示应得、已付；公示期内可对分配行“有疑问”；可订阅到账提醒 */
import type { Earnings } from '../../shared/types';
import { SETTLEMENT_STATUS } from '../../shared/labels';
import { go, requireLogin } from '../../utils/auth';
import { formatDate, formatYuan } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';
import { get } from '../../utils/request';
import { preloadTemplates, requestSubscribe } from '../../utils/subscribe';

interface LineView {
  id: string;
  code: string;
  title: string;
  amountText: string;
  paid: boolean;
  paidText: string;
  canObject: boolean;
  objection: { content: string; response: string | null; open: boolean } | null;
}

interface GroupView {
  settlementId: string;
  period: string;
  statusText: string;
  issued: boolean;
  endText: string;
  dueText: string;
  paidText: string;
  lines: LineView[];
}

Page({
  data: { ...fontData(), groups: [] as GroupView[], totalText: '0.00', paidText: '0.00', state: 'loading' as 'loading' | 'ok' | 'error' },
  onShow() {
    applyFont(this);
    if (!requireLogin(undefined, { needProfile: false })) return;
    preloadTemplates('earnings');
    this.load();
  },
  async onPullDownRefresh() {
    await this.load();
    wx.stopPullDownRefresh();
  },
  async load() {
    try {
      const r = await get<Earnings>('/me/earnings');
      let total = 0;
      let paid = 0;
      const groups: GroupView[] = r.groups.map((g) => {
        total += g.dueCents;
        paid += g.paidCents;
        const issued = g.settlement.status === 'issued';
        return {
          settlementId: g.settlement.id,
          period: g.period,
          statusText: SETTLEMENT_STATUS[g.settlement.status] ?? g.settlement.status,
          issued,
          endText: formatDate(g.settlement.publicityEndsAt),
          dueText: formatYuan(g.dueCents),
          paidText: formatYuan(g.paidCents),
          lines: g.lines.map((l) => {
            const ob = r.objections.find((o) => o.lineId === l.id);
            return {
              id: l.id,
              code: l.binding?.code ?? '',
              title: l.binding?.element.title ?? '',
              amountText: formatYuan(l.amountCents),
              paid: !!l.paidAt,
              paidText: formatDate(l.paidAt),
              // 只能对公示中的结算单提出异议（网站 FR-605）；同一行有未回复的异议时不重复提
              canObject: issued && (!ob || ob.status === 'resolved'),
              objection: ob ? { content: ob.content, response: ob.response, open: ob.status === 'open' } : null,
            };
          }),
        };
      });
      this.setData({ groups, totalText: formatYuan(total), paidText: formatYuan(paid), state: 'ok' });
    } catch {
      this.setData({ state: this.data.groups.length ? 'ok' : 'error' });
    }
  },
  // FR-MP-501：“接收到账提醒”——必须在点击事件里直接请求订阅
  subscribe() {
    requestSubscribe('earnings').then((r) => {
      if (Object.values(r).includes('accept')) wx.showToast({ title: '有新消息会提醒你', icon: 'none' });
    });
  },
  object(e: WechatMiniprogram.TouchEvent) {
    const { line, settlement } = e.currentTarget.dataset;
    go(`/pkg-account/objection/index?lineId=${line}&settlementId=${settlement}`);
  },
});
