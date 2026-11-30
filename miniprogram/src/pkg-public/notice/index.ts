/** 公示详情：只显示汇总（新增收益、成本、可分配、各村集体 / 基金 / 实得、贡献村民合计与人数、运营），不显示个人 */
import type { Notice } from '../../shared/types';
import { SETTLEMENT_STATUS } from '../../shared/labels';
import { go, isLoggedIn } from '../../utils/auth';
import { formatDate, formatYuan } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';
import { get } from '../../utils/request';

Page({
  data: { ...fontData(), id: '', n: null as null | Record<string, unknown>, netError: false, missing: false },
  onLoad(q: Record<string, string | undefined>) {
    this.setData({ id: q.id ?? '' });
    this.load();
  },
  onShow() {
    applyFont(this);
  },
  async load() {
    this.setData({ netError: false });
    try {
      const r = await get<{ items: Notice[] }>('/public/notices');
      const n = r.items.find((x) => x.id === this.data.id);
      if (!n) return this.setData({ missing: true });
      this.setData({
        n: {
          title: `${n.clusterName} ${n.period} 收益结算${n.version > 1 ? `（第 ${n.version} 版）` : ''}`,
          statusText: SETTLEMENT_STATUS[n.status] ?? n.status,
          inPublicity: n.status === 'issued',
          issuedText: formatDate(n.issuedAt),
          endText: formatDate(n.publicityEndsAt),
          income: formatYuan(n.incomeCents),
          cost: formatYuan(n.costCents),
          distributable: formatYuan(n.distributableCents),
          contributor: formatYuan(n.contributorCents),
          contributorCount: n.contributorCount,
          operator: formatYuan(n.operatorCents),
          loss: n.lossCents ? formatYuan(n.lossCents) : '',
          units: n.perUnit.map((u) => ({ name: u.unitName, collective: formatYuan(u.collectiveCents), fund: formatYuan(u.fundCents), net: formatYuan(u.netCents) })),
        },
      });
    } catch {
      this.setData({ netError: true });
    }
  },
  myEarnings() {
    go(isLoggedIn() ? '/pkg-account/earnings/index' : '/pkg-account/login/index?redirect=%2Fpkg-account%2Fearnings%2Findex');
  },
});
