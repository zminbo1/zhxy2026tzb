// BR-102 署名显示规则（公开页面永不显示手机号）

export interface AttributionInput {
  attribution: "real" | "alias" | "village" | string;
  isPublicSymbol: boolean;
  unit: { name: string };
  contributors: {
    user?: { realName: string; alias: string | null } | null;
    communityUnit?: { name: string } | null;
  }[];
}

export function attributionText(m: AttributionInput): string {
  if (m.isPublicSymbol) {
    const names = m.contributors.map((c) => c.communityUnit?.name).filter(Boolean) as string[];
    const list = (names.length ? names : [m.unit.name]).map((n) => `${n}（来源社区）`).join("、");
    return `${list} · CC BY-SA 4.0`;
  }
  const villager = `${m.unit.name}村民`;
  if (m.attribution === "village") return villager;
  const names = m.contributors
    .map((c) => {
      if (!c.user) return null;
      if (m.attribution === "alias") return c.user.alias || villager;
      return c.user.realName || villager;
    })
    .filter(Boolean) as string[];
  if (!names.length) return villager;
  return [...new Set(names)].join("、");
}
