import { RiceMascot, ShootMascot } from "./mascot";

/**
 * 示意封面：作品还没有上传设计图时，按“元素类型 + 名称关键词 + 所属村主题色”生成封面，
 * 代替原来的虚线占位，让作品墙在投屏上成立。封面角落始终写“示意”，不冒充正式设计图。
 */
export function WorkCover({ title, kind, code, color = "#1f5b43", className, label = true }: { title: string; kind: string; code?: string; color?: string; className?: string; label?: boolean }) {
  const motif = /笋/.test(title) ? "shoot" : /米/.test(title) ? "rice" : kind;
  return (
    <div className={`relative aspect-[4/3] w-full overflow-hidden ${className ?? ""}`} style={{ background: `linear-gradient(150deg, ${color}26, ${color}0d 60%), #f3ecdc` }} role="img" aria-label={`${title}（示意封面）`}>
      <svg viewBox="0 0 400 300" className="absolute inset-0 h-full w-full" aria-hidden preserveAspectRatio="xMidYMid slice">
        {/* 远山 */}
        <path d="M0 220 C 60 170, 110 190, 160 160 C 210 130, 260 170, 310 150 C 350 134, 380 150, 400 140 L400 300 L0 300 Z" fill={color} opacity="0.12" />
        <path d="M0 250 C 80 220, 150 240, 220 215 C 290 190, 340 230, 400 210 L400 300 L0 300 Z" fill={color} opacity="0.16" />
        {motif === "vr" && (
          <g transform="translate(200 168)" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round">
            {/* 客家围屋：半月形围龙 + 屋脊 */}
            <path d="M-130 40 A 130 90 0 0 1 130 40" opacity="0.5" />
            <path d="M-100 40 A 100 68 0 0 1 100 40" opacity="0.75" />
            <path d="M-70 40 L -70 0 L 0 -40 L 70 0 L 70 40" />
            <path d="M-84 6 L 0 -50 L 84 6" strokeWidth="7" />
            <rect x="-16" y="10" width="32" height="30" rx="2" />
            <path d="M-150 40 L 150 40" opacity="0.6" />
          </g>
        )}
        {motif === "agent" && (
          <g transform="translate(200 150)" stroke={color} strokeWidth="5" fill="none" strokeLinecap="round">
            <path d="M-90 -60 h180 a18 18 0 0 1 18 18 v70 a18 18 0 0 1 -18 18 h-110 l-40 34 v-34 h-30 a18 18 0 0 1 -18 -18 v-70 a18 18 0 0 1 18 -18 z" fill="#fffdf8" fillOpacity="0.7" />
            <path d="M-50 -8 v12 M-30 -22 v40 M-10 -32 v60 M10 -18 v32 M30 -26 v48 M50 -10 v16" />
          </g>
        )}
        {motif === "map" && (
          <g transform="translate(200 150)" stroke={color} strokeWidth="4" strokeLinejoin="round">
            <path d="M-120 -70 L -40 -90 L 40 -70 L 120 -90 L 120 70 L 40 90 L -40 70 L -120 90 Z" fill="#fffdf8" fillOpacity="0.75" />
            <path d="M-40 -90 V 70 M40 -70 V 90" opacity="0.4" fill="none" />
            <path d="M-96 50 C -60 10, -20 40, 10 0 S 70 -30, 96 -56" fill="none" strokeDasharray="8 8" />
            <circle cx="-96" cy="50" r="9" fill={color} />
            <circle cx="96" cy="-56" r="11" fill="#b8322a" stroke="none" />
          </g>
        )}
        {motif === "ar" && (
          <g transform="translate(200 150)" stroke={color} strokeWidth="5" fill="none" strokeLinecap="round">
            <rect x="-56" y="-100" width="112" height="200" rx="18" fill="#fffdf8" fillOpacity="0.7" />
            <path d="M-30 -50 h-14 v14 M30 -50 h14 v14 M-30 50 h-14 v-14 M30 50 h14 v-14" />
            <circle cx="0" cy="0" r="22" fill={color} fillOpacity="0.25" />
          </g>
        )}
        {(motif === "video" || motif === "other" || motif === "ip") && (
          <g transform="translate(200 150)">
            <circle r="78" fill="#fffdf8" opacity="0.7" />
            <circle r="78" fill="none" stroke={color} strokeWidth="5" />
            {motif === "video" ? <path d="M-22 -34 L 38 0 L -22 34 Z" fill={color} /> : <path d="M0 -40 C 30 -40, 40 -10, 40 10 C 40 40, 10 50, 0 50 C -10 50, -40 40, -40 10 C -40 -10, -30 -40, 0 -40 Z" fill={color} opacity="0.7" />}
          </g>
        )}
      </svg>
      {(motif === "shoot" || motif === "rice") && (
        <div className="absolute inset-x-0 bottom-[4%] mx-auto h-[88%] w-[60%]">
          {motif === "shoot" ? <ShootMascot className="h-full w-full" /> : <RiceMascot className="h-full w-full" />}
        </div>
      )}
      {code && (
        <span className="absolute top-3 left-3 rounded-sm bg-seal px-1.5 py-0.5 font-mono text-xs font-bold text-white shadow-sm">{code}</span>
      )}
      {label && <span className="absolute right-2 bottom-2 rounded-sm bg-card/85 px-1.5 text-[11px] text-muted">示意封面 · 正式设计图待补</span>}
    </div>
  );
}
