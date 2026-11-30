/**
 * 烟岭河十村示意带：十村沿河排开（示意位置，非测绘），代表作品所属的村被朱印圈出。
 * 河道与村点用同一个函数生成，保证始终落在河岸上。
 */
type U = { slug: string; name: string; themeColor: string | null; bindingCount?: number };

const W = 1200;
const H = 200;
const riverY = (x: number) => 104 + 22 * Math.sin((x / W) * Math.PI * 3 + 0.6);

function riverPath(offset = 0) {
  const pts: string[] = [];
  for (let x = -20; x <= W + 20; x += 20) pts.push(`${x},${(riverY(x) + offset).toFixed(1)}`);
  return `M${pts.join(" L")}`;
}

export function RiverMap({ units, highlight, className }: { units: U[]; highlight?: string; className?: string }) {
  const n = units.length;
  const step = W / (n + 0.4);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={`烟岭河流域 ${n} 个村落示意图${highlight ? `，突出显示 ${units.find((u) => u.slug === highlight)?.name ?? ""}` : ""}`}>
      <defs>
        <linearGradient id="river-fill" x1="0" x2="1">
          <stop offset="0" stopColor="#3e7c8c" stopOpacity="0.25" />
          <stop offset="0.5" stopColor="#3e7c8c" stopOpacity="0.45" />
          <stop offset="1" stopColor="#3e7c8c" stopOpacity="0.25" />
        </linearGradient>
      </defs>
      {/* 河道：宽笔 + 细水纹 */}
      <path d={riverPath()} stroke="url(#river-fill)" strokeWidth="24" fill="none" strokeLinecap="round" />
      <path d={riverPath(-6)} stroke="#fffdf8" strokeOpacity="0.7" strokeWidth="1.5" fill="none" strokeDasharray="14 22" className="animate-flow" />
      <path d={riverPath(7)} stroke="#fffdf8" strokeOpacity="0.5" strokeWidth="1.2" fill="none" strokeDasharray="8 30" className="animate-flow" />
      <text x="8" y={Math.round(riverY(8) + 40)} fontSize="15" fill="#3e7c8c" fontFamily="'Noto Serif SC', serif" letterSpacing="6">烟岭河</text>
      {units.map((u, i) => {
        // 坐标保留一位小数（避免长串数字，也让 HTML 更短）
        const x = Math.round(step * (i + 0.7) * 10) / 10;
        const y = Math.round(riverY(x) * 10) / 10;
        const up = i % 2 === 0;
        const hl = u.slug === highlight;
        const color = u.themeColor ?? "#1f5b43";
        const ly = up ? y - 34 : y + 50;
        return (
          <a key={u.slug} href={`/units/${u.slug}`} aria-label={`${u.name}${u.bindingCount ? `，已确权 ${u.bindingCount} 项` : ""}`}>
            <line x1={x} y1={y} x2={x} y2={up ? y - 20 : y + 20} stroke={color} strokeWidth="1.5" opacity="0.6" />
            {hl && (
              <circle cx={x} cy={y} r="26" fill="none" stroke="#b8322a" strokeWidth="2.5">
                <animate attributeName="r" values="18;30;18" dur="2.4s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="1;0.2;1" dur="2.4s" repeatCount="indefinite" />
              </circle>
            )}
            <circle cx={x} cy={y} r={hl ? 13 : 9} fill={hl ? "#b8322a" : color} stroke="#fffdf8" strokeWidth="3" />
            <text
              x={x}
              y={ly}
              textAnchor="middle"
              fontFamily="'Noto Serif SC', 'Songti SC', serif"
              fontWeight={hl ? 900 : 700}
              fontSize={hl ? 28 : 21}
              fill={hl ? "#b8322a" : "#1b1a17"}
            >
              {u.name}
            </text>
            {!!u.bindingCount && (
              <text x={x + (hl ? 52 : 38)} y={ly - 4} textAnchor="start" fontSize="13" fill="#5f5b52">
                确权 {u.bindingCount}
              </text>
            )}
          </a>
        );
      })}
      <text x={W - 8} y={H - 4} textAnchor="end" fontSize="12" fill="#5f5b52">示意位置，非测绘</text>
    </svg>
  );
}
