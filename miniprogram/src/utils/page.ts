/**
 * 页面公共能力：大字模式（FR-MP-605）。
 * 每个页面最外层放 <page-meta root-font-size="{{rootFontSize}}" />，样式一律用 rem，
 * 开启大字模式后根字号从 16px 变为 20px，全小程序正文等比例放大，布局不错位。
 */
import { largeFontEnabled } from './auth';

export const NORMAL_FONT = 16;
export const LARGE_FONT = 20;

export function fontData() {
  return { rootFontSize: `${largeFontEnabled() ? LARGE_FONT : NORMAL_FONT}px`, largeFont: largeFontEnabled() };
}

/** 在页面 onShow 中调用：this.setData(fontData()) 的简写 */
export function applyFont(page: WechatMiniprogram.Page.Instance<WechatMiniprogram.IAnyObject, WechatMiniprogram.IAnyObject>) {
  const d = fontData();
  if (page.data.rootFontSize !== d.rootFontSize) page.setData(d);
}
