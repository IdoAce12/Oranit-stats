import { OUTSTANDING_MINUTES_FLOOR } from "./impactScore";

export type KingId =
  | "outstanding"
  | "attack"
  | "defense"
  | "goals"
  | "assists"
  | "minutes"
  | "tackles"
  | "keyPasses";

export type KingPlayer = {
  key: string;
  label: string;
  goals: number;
  assists: number;
  minutes: number;
  tackles: number;
  keyPasses: number;
  score: number;
  efficiency: number;
  attackScore: number;
  attackEfficiency: number;
  defenseScore: number;
  defenseEfficiency: number;
};

export type KingDef = {
  id: KingId;
  title: string;
  unit: string;
  /** מצטיין: מדרגים לפי יעילות ל־90׳, רק מעל רצפת הדקות. */
  usesEfficiency?: boolean;
};

export const KING_DEFS: KingDef[] = [
  { id: "outstanding", title: "מצטיין כללי", unit: "יעילות", usesEfficiency: true },
  { id: "attack", title: "מצטיין התקפי", unit: "יעילות", usesEfficiency: true },
  { id: "defense", title: "מצטיין הגנתי", unit: "יעילות", usesEfficiency: true },
  { id: "goals", title: "מלך שערים", unit: "שערים" },
  { id: "assists", title: "מלך בישולים", unit: "בישולים" },
  { id: "minutes", title: "מלך דקות", unit: "דק׳" },
  { id: "tackles", title: "מלך חילוצים", unit: "חילוצים" },
  { id: "keyPasses", title: "מלך מס״מ", unit: "מס״מ" },
];

export type KingRank = {
  id: KingId;
  title: string;
  unit: string;
  value: number;
  rank: number | null;
  tied: boolean;
  isKing: boolean;
  leaderLabel: string | null;
  leaderValue: number;
  detail?: string;
};

export type KingLeader = {
  id: KingId;
  title: string;
  unit: string;
  label: string;
  value: number;
  detail?: string;
};

function valueOf(player: KingPlayer, id: KingId): number {
  switch (id) {
    case "outstanding":
      return player.efficiency;
    case "attack":
      return player.attackEfficiency;
    case "defense":
      return player.defenseEfficiency;
    default:
      return player[id];
  }
}

function totalOf(player: KingPlayer, id: KingId): number | null {
  if (id === "outstanding") return player.score;
  if (id === "attack") return player.attackScore;
  if (id === "defense") return player.defenseScore;
  return null;
}

function eligible(player: KingPlayer, def: KingDef): boolean {
  if (def.usesEfficiency && player.minutes < OUTSTANDING_MINUTES_FLOOR) return false;
  return valueOf(player, def.id) > 0;
}

function fmtLabel(label: string): string {
  return label.replace(/^#\s*/, "#");
}

function detailOf(player: KingPlayer, def: KingDef): string | undefined {
  const total = totalOf(player, def.id);
  if (total == null) return undefined;
  const shown = Number(total.toFixed(1));
  const sign = shown > 0 ? "+" : "";
  return `סה״כ ${sign}${shown} נק׳ · ${Math.round(player.minutes)}׳`;
}

export function seasonKingLeaders(players: KingPlayer[]): KingLeader[] {
  return KING_DEFS.flatMap((def) => {
    const scored = [...players]
      .filter((p) => eligible(p, def))
      .map((p) => ({ p, value: valueOf(p, def.id) }))
      .sort((a, b) => b.value - a.value || a.p.label.localeCompare(b.p.label, "he"));
    const top = scored[0];
    if (!top) return [];
    return [
      {
        id: def.id,
        title: def.title,
        unit: def.unit,
        label: fmtLabel(top.p.label),
        value: top.value,
        detail: detailOf(top.p, def),
      },
    ];
  });
}

/**
 * דירוג תחרותי (1,1,3). אפס בכל הקבוצה — אין מלך.
 * מצטיין כללי/התקפי/הגנתי: רק שחקנים עם לפחות 45 דקות.
 */
export function rankSeasonKings(players: KingPlayer[], playerKey: string): KingRank[] {
  const me = players.find((p) => p.key === playerKey) ?? null;
  return KING_DEFS.map((def) => {
    const scored = [...players]
      .filter((p) => eligible(p, def))
      .map((p) => ({ p, value: valueOf(p, def.id) }))
      .sort((a, b) => b.value - a.value || a.p.label.localeCompare(b.p.label, "he"));

    if (scored.length === 0) {
      return {
        id: def.id,
        title: def.title,
        unit: def.unit,
        value: me ? valueOf(me, def.id) : 0,
        rank: null,
        tied: false,
        isKing: false,
        leaderLabel: null,
        leaderValue: 0,
        detail: me ? detailOf(me, def) : undefined,
      };
    }

    const leader = scored[0];
    const myValue = me ? valueOf(me, def.id) : 0;
    const meEligible = me ? eligible(me, def) : false;
    let rank: number | null = null;
    let tied = false;
    if (me && meEligible) {
      const better = scored.filter((x) => x.value > myValue).length;
      rank = better + 1;
      tied = scored.filter((x) => x.value === myValue).length > 1;
    }

    return {
      id: def.id,
      title: def.title,
      unit: def.unit,
      value: myValue,
      rank,
      tied,
      isKing: rank === 1 && myValue > 0,
      leaderLabel: fmtLabel(leader.p.label),
      leaderValue: leader.value,
      detail: me ? detailOf(me, def) : undefined,
    };
  });
}

export function toKingPlayer(row: {
  key: string;
  label: string;
  goals: number;
  assists: number;
  tackles: number;
  keyPasses: number;
  score: number;
  attackScore: number;
  defenseScore: number;
  minutes: number;
  efficiency?: number;
  attackEfficiency?: number;
  defenseEfficiency?: number;
}): KingPlayer {
  const minutes = row.minutes;
  return {
    key: row.key,
    label: row.label,
    goals: row.goals,
    assists: row.assists,
    minutes,
    tackles: row.tackles,
    keyPasses: row.keyPasses,
    score: row.score,
    efficiency: row.efficiency ?? 0,
    attackScore: row.attackScore,
    attackEfficiency: row.attackEfficiency ?? 0,
    defenseScore: row.defenseScore,
    defenseEfficiency: row.defenseEfficiency ?? 0,
  };
}
