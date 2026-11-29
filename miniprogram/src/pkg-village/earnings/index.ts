/**
 * 本村收益（FR-MP-406）：每期结算单的“集体分配 / 其中基金 / 实得”和本村各贡献人应得。
 * 数据来自网站结算单接口（后端已按 BR-901 只返回本村可见的分配行），这里只做加总显示。
 */
import type { SettlementBrief, SettlementLine } from '../../shared/types';
import { SETTLEMENT_STATUS } from '../../shared/labels';
import { adminUnitId, requireLogin } from '../../utils/auth';
import { formatYuan } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';
import { get, isApiError } from '../../utils/request';

interface Item {
  settlementId: string;
  period: string;
  statusText: string;
  collectiveText: string;
  fundText: string;
  netText: string;
  contributors: { lineId: string; name: string; elementCode: string; amountText: string; paid: boolean }[];
}

Page({
  data: { ...fontData(), items: [] as Item[], state: 'loading' as 'loading' | 'ok' | 'error' | 'forbidden' },
  onShow() {
    applyFont(this);
    if (!requireLogin()) return;
    this.load();
  },
  async onPullDownRefresh() {
    await this.load();
    wx.stopPullDownRefresh();
  },
  async load() {
    const unitId = adminUnitId();
    if (!unitId) return this.setData({ state: 'forbidden' });
    try {
      const { items: list } = await get<{ items: SettlementBrief[] }>('/settlements');
      const items: Item[] = [];
      for (const s of list.filter((x) => x.status !== 'void' && x.status !== 'draft').slice(0, 12)) {
        const d = await get<{ lines: SettlementLine[] }>(`/settlements/${s.id}`);
        const mine = d.lines.filter((l) => l.unitId === unitId);
        const collective = mine.filter((l) => l.payeeType === 'collective').reduce((a, l) => a + l.amountCents, 0);
        const fund = mine.filter((l) => l.payeeType === 'fund').reduce((a, l) => a + l.amountCents, 0);
        const people = d.lines.filter((l) => l.payeeType === 'contributor' && l.user?.unitId === unitId);
        if (!collective && !people.length) continue;
        items.push({
          settlementId: s.id,
          period: `${s.period}${s.version > 1 ? ` 第 ${s.version} 版` : ''}`,
          statusText: SETTLEMENT_STATUS[s.status] ?? s.status,
          collectiveText: formatYuan(collective),
          fundText: formatYuan(fund),
          netText: formatYuan(collective - fund),
          contributors: people.map((l) => ({ lineId: l.id, name: l.user?.realName || '—', elementCode: l.binding?.code ?? '', amountText: formatYuan(l.amountCents), paid: !!l.paidAt })),
        });
      }
      this.setData({ items, state: 'ok' });
    } catch (e) {
      this.setData({ state: isApiError(e) && e.status === 403 ? 'forbidden' : 'error' });
    }
  },
});
