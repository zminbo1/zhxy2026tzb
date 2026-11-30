/** NFR-MP-15：小程序的业务枚举与网站 src/lib/labels.ts 完全一致 */
import { describe, expect, it } from 'vitest';
import * as site from '../../src/lib/labels';
import * as mp from '../src/shared/labels';

describe('与网站枚举一致', () => {
  it('素材类型、授权级别、署名、元素类型、授权方式、开发级别、结算状态、声明', () => {
    expect(mp.MATERIAL_TYPES).toEqual(site.MATERIAL_TYPES);
    expect(mp.LICENSE_LEVELS).toEqual(site.LICENSE_LEVELS);
    expect(mp.ATTRIBUTIONS).toEqual(site.ATTRIBUTIONS);
    expect(mp.ELEMENT_KINDS).toEqual(site.ELEMENT_KINDS);
    expect(mp.AUTH_METHODS).toEqual(site.AUTH_METHODS);
    expect(mp.DEV_LEVELS).toEqual(site.DEV_LEVELS);
    expect(mp.SETTLEMENT_STATUS).toEqual(site.SETTLEMENT_STATUS);
    expect(mp.ROLE_TEXT).toEqual(site.ROLES);
    expect(mp.LEGAL_NOTICE).toBe(site.LEGAL_NOTICE);
  });
  it('大卡片选项覆盖全部取值', () => {
    expect(mp.MATERIAL_TYPE_OPTIONS.map((o) => o.key).sort()).toEqual(Object.keys(site.MATERIAL_TYPES).sort());
    expect(mp.LICENSE_OPTIONS.map((o) => o.key)).toEqual(Object.keys(site.LICENSE_LEVELS));
    expect(mp.ATTRIBUTION_OPTIONS.map((o) => o.key)).toEqual(Object.keys(site.ATTRIBUTIONS));
    expect(Object.keys(mp.STATUS_TEXT).filter((k) => k !== 'returned').sort()).toEqual(Object.keys(site.MATERIAL_STATUS).sort());
  });
});
