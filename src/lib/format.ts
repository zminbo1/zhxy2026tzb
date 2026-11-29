// 金额、日期、季度等通用格式化工具（前后端共用，无副作用）

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000; // 中国不实行夏令时，固定 UTC+8

/** 分 → “¥1,234.56” */
export function formatMoney(cents: number | null | undefined, withSymbol = true): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return "—";
  const neg = cents < 0;
  const abs = Math.abs(Math.trunc(cents));
  const yuan = Math.floor(abs / 100);
  const fen = abs % 100;
  const s = `${yuan.toLocaleString("en-US")}.${fen.toString().padStart(2, "0")}`;
  return `${neg ? "-" : ""}${withSymbol ? "¥" : ""}${s}`;
}

/** 分 → “1234.56”（无千分位，用于导出 / 输入框回填） */
export function centsToYuanString(cents: number): string {
  const neg = cents < 0;
  const abs = Math.abs(cents);
  return `${neg ? "-" : ""}${Math.floor(abs / 100)}.${(abs % 100).toString().padStart(2, "0")}`;
}

/** “1,234.56” / “1234.5” / “1234” → 分；格式不对返回 null。不经过浮点运算。 */
export function parseYuanToCents(input: string | number): number | null {
  const s = String(input).trim().replace(/[,，\s¥]/g, "");
  const m = /^(\d{1,9})(?:\.(\d{0,2}))?$/.exec(s);
  if (!m) return null;
  const yuan = parseInt(m[1], 10);
  const fen = parseInt((m[2] ?? "").padEnd(2, "0") || "0", 10);
  return yuan * 100 + fen;
}

/** 返回某时刻在上海时区的年月日 */
export function shanghaiParts(d: Date) {
  const t = new Date(d.getTime() + SHANGHAI_OFFSET_MS);
  return {
    year: t.getUTCFullYear(),
    month: t.getUTCMonth() + 1,
    day: t.getUTCDate(),
    hour: t.getUTCHours(),
    minute: t.getUTCMinutes(),
    weekday: t.getUTCDay(),
  };
}

const p2 = (n: number) => n.toString().padStart(2, "0");

/** YYYY-MM-DD（上海时区） */
export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const x = shanghaiParts(new Date(d));
  return `${x.year}-${p2(x.month)}-${p2(x.day)}`;
}

/** YYYY-MM-DD HH:mm（上海时区） */
export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const x = shanghaiParts(new Date(d));
  return `${x.year}-${p2(x.month)}-${p2(x.day)} ${p2(x.hour)}:${p2(x.minute)}`;
}

/** “YYYY-MM-DD”（上海时区的日期）→ 该日 00:00 的 UTC 时刻 */
export function parseShanghaiDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const utc = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(utc - SHANGHAI_OFFSET_MS);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

/** 某时刻所属的自然季度，如 “2026Q4”（BR-601） */
export function periodOf(d: Date): string {
  const x = shanghaiParts(d);
  return `${x.year}Q${Math.floor((x.month - 1) / 3) + 1}`;
}

export function isValidPeriod(p: string): boolean {
  return /^\d{4}Q[1-4]$/.test(p);
}

/** 季度起止：[start, end)，UTC 时刻 */
export function periodRange(period: string): { start: Date; end: Date } {
  const m = /^(\d{4})Q([1-4])$/.exec(period);
  if (!m) throw new Error(`非法结算期：${period}`);
  const y = +m[1];
  const q = +m[2];
  const start = new Date(Date.UTC(y, (q - 1) * 3, 1) - SHANGHAI_OFFSET_MS);
  const end = new Date(Date.UTC(q === 4 ? y + 1 : y, q === 4 ? 0 : q * 3, 1) - SHANGHAI_OFFSET_MS);
  return { start, end };
}

export function previousPeriod(period: string): string {
  const m = /^(\d{4})Q([1-4])$/.exec(period)!;
  const y = +m[1];
  const q = +m[2];
  return q === 1 ? `${y - 1}Q4` : `${y}Q${q - 1}`;
}

/** 从某时刻起加 n 个工作日（第一版只扣除周末，BR-601） */
export function addWorkdays(start: Date, n: number): Date {
  let d = new Date(start.getTime());
  let left = n;
  while (left > 0) {
    d = new Date(d.getTime() + 24 * 3600 * 1000);
    const wd = shanghaiParts(d).weekday;
    if (wd !== 0 && wd !== 6) left--;
  }
  return d;
}

/** 手机号脱敏 138****1234（BR-901） */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "—";
  if (phone.length < 7) return "****";
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

/** 万分比 → “33.34%” */
export function formatBp(bp: number): string {
  const s = (bp / 100).toFixed(2).replace(/\.?0+$/, "");
  return `${s}%`;
}

/** “33.34” / “50” → 万分比整数 */
export function parsePercentToBp(input: string | number): number | null {
  const s = String(input).trim().replace(/%$/, "");
  const m = /^(\d{1,3})(?:\.(\d{0,2}))?$/.exec(s);
  if (!m) return null;
  return parseInt(m[1], 10) * 100 + parseInt((m[2] ?? "").padEnd(2, "0") || "0", 10);
}
