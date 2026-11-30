/**
 * “百亿笋”示意插画（楼下村麻竹笋 → 联村品牌 IP）。
 * 正式 IP 设计图待团队提供（见 README 待确认第 5、8 条）；本图只用于讲解，凡出现处都标“示意”。
 */
export function ShootMascot({ className, wave = false }: { className?: string; wave?: boolean }) {
  return (
    <svg viewBox="0 0 240 300" className={className} role="img" aria-label="“百亿笋”IP 示意插画">
      <defs>
        <linearGradient id="shoot-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3e7b8" />
          <stop offset="1" stopColor="#d9bf73" />
        </linearGradient>
        <linearGradient id="sheath-a" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7aa457" />
          <stop offset="1" stopColor="#3f6b31" />
        </linearGradient>
        <linearGradient id="sheath-b" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#97b86a" />
          <stop offset="1" stopColor="#557f3c" />
        </linearGradient>
      </defs>
      <ellipse cx="120" cy="284" rx="78" ry="10" fill="#1b1a17" opacity="0.12" />
      {/* 笋尖的两片嫩叶 */}
      <path d="M120 44 C 104 22, 92 18, 80 22 C 92 34, 104 42, 120 50 Z" fill="#6f9f50" />
      <path d="M120 44 C 132 18, 146 10, 160 12 C 150 28, 136 40, 120 50 Z" fill="#4f7a3a" />
      {/* 笋身 */}
      <path d="M62 272 C 52 190, 84 100, 120 40 C 156 100, 188 190, 178 272 Z" fill="url(#shoot-body)" />
      {/* 笋壳 */}
      <path d="M58 274 C 46 214, 62 168, 90 140 C 98 190, 108 236, 122 274 Z" fill="url(#sheath-a)" />
      <path d="M182 274 C 194 214, 178 168, 150 140 C 142 190, 132 236, 118 274 Z" fill="url(#sheath-a)" />
      <path d="M78 274 C 84 236, 100 206, 120 190 C 140 206, 156 236, 162 274 Z" fill="url(#sheath-b)" />
      <path d="M90 140 C 94 168, 100 196, 108 222" stroke="#2f5426" strokeWidth="2" fill="none" opacity="0.5" />
      <path d="M150 140 C 146 168, 140 196, 132 222" stroke="#2f5426" strokeWidth="2" fill="none" opacity="0.5" />
      <path d="M86 150 l-6 -10 M154 150 l6 -10" stroke="#8b6b3a" strokeWidth="3" strokeLinecap="round" />
      {/* 脸 */}
      <ellipse cx="104" cy="122" rx="6.5" ry="7.5" fill="#1b1a17" />
      <ellipse cx="138" cy="122" rx="6.5" ry="7.5" fill="#1b1a17" />
      <circle cx="106.5" cy="119" r="2.2" fill="#fff" />
      <circle cx="140.5" cy="119" r="2.2" fill="#fff" />
      <ellipse cx="92" cy="138" rx="9" ry="5" fill="#e58b74" opacity="0.55" />
      <ellipse cx="150" cy="138" rx="9" ry="5" fill="#e58b74" opacity="0.55" />
      <path d="M113 136 Q 121 145 129 136" stroke="#1b1a17" strokeWidth="3.2" fill="none" strokeLinecap="round" />
      {/* 挥手的小叶 */}
      <g style={wave ? { transformOrigin: "176px 196px", animation: "mascot-wave 2.6s ease-in-out infinite" } : undefined}>
        <path d="M176 196 C 196 180, 212 160, 214 140 C 198 146, 184 166, 172 188 Z" fill="#6f9f50" />
      </g>
      <path d="M64 196 C 46 186, 36 174, 32 160 C 46 162, 58 172, 68 188 Z" fill="#4f7a3a" />
      <style>{`@keyframes mascot-wave{0%,100%{transform:rotate(0)}50%{transform:rotate(-14deg)}}`}</style>
    </svg>
  );
}

/** “丝小米”示意（丝苗米粒），只在示意封面里用 */
export function RiceMascot({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 300" className={className} role="img" aria-label="“丝小米”IP 示意插画">
      <ellipse cx="120" cy="284" rx="66" ry="9" fill="#1b1a17" opacity="0.12" />
      <path d="M120 40 C 176 70, 186 210, 120 272 C 54 210, 64 70, 120 40 Z" fill="#faf5e6" stroke="#d8c9a0" strokeWidth="4" />
      <path d="M120 60 C 150 90, 158 170, 128 240" stroke="#e9dcb8" strokeWidth="8" fill="none" strokeLinecap="round" />
      <path d="M120 40 C 120 26, 128 16, 140 12" stroke="#b9852c" strokeWidth="5" fill="none" strokeLinecap="round" />
      <ellipse cx="104" cy="140" rx="6" ry="7" fill="#1b1a17" />
      <ellipse cx="136" cy="140" rx="6" ry="7" fill="#1b1a17" />
      <ellipse cx="94" cy="156" rx="8" ry="4.5" fill="#e58b74" opacity="0.5" />
      <ellipse cx="146" cy="156" rx="8" ry="4.5" fill="#e58b74" opacity="0.5" />
      <path d="M112 156 Q 120 164 128 156" stroke="#1b1a17" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}
