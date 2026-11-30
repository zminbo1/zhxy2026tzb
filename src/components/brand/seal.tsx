import { cx } from "@/components/ui";

/**
 * 朱印：品牌的核心符号——“确权”就是给一件作品盖上来源的印。
 * 用在确权编号、标志和关键结论上；不要滥用在普通装饰上。
 */
export function Seal({ top = "确权", code, size = 88, className, animate = false, title }: { top?: string; code: string; size?: number; className?: string; animate?: boolean; title?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label={title ?? `${top} ${code}`}
      className={cx("shrink-0 -rotate-6", animate && "animate-stamp", className)}
    >
      <defs>
        <filter id="seal-rough" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="2.2" />
        </filter>
      </defs>
      <g filter="url(#seal-rough)">
        <rect x="4" y="4" width="92" height="92" rx="7" fill="#b8322a" />
        <rect x="10" y="10" width="80" height="80" rx="4" fill="none" stroke="#fbe9e4" strokeWidth="2.2" />
        <text x="50" y="45" textAnchor="middle" fontFamily="'Noto Serif SC', 'Songti SC', serif" fontWeight="900" fontSize="27" fill="#fbe9e4" letterSpacing="2">
          {top}
        </text>
        <line x1="20" y1="54" x2="80" y2="54" stroke="#fbe9e4" strokeWidth="1.4" />
        <text x="50" y="76" textAnchor="middle" fontFamily="ui-monospace, Menlo, monospace" fontWeight="700" fontSize={code.length > 6 ? 15 : 17} fill="#fbe9e4">
          {code}
        </text>
      </g>
    </svg>
  );
}

/** 站点标志：朱印方章“乡音” */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden className="shrink-0">
      <rect x="3" y="3" width="94" height="94" rx="12" fill="#b8322a" />
      <rect x="11" y="11" width="78" height="78" rx="6" fill="none" stroke="#fbe9e4" strokeWidth="3" />
      <text x="50" y="47" textAnchor="middle" fontFamily="'Noto Serif SC', 'Songti SC', serif" fontWeight="900" fontSize="34" fill="#fbe9e4">乡</text>
      <text x="50" y="82" textAnchor="middle" fontFamily="'Noto Serif SC', 'Songti SC', serif" fontWeight="900" fontSize="34" fill="#fbe9e4">音</text>
    </svg>
  );
}
