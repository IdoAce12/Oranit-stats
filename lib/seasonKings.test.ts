import { describe, expect, it } from "vitest";
import { rankSeasonKings, seasonKingLeaders, type KingPlayer } from "./seasonKings";

function p(overrides: Partial<KingPlayer> & Pick<KingPlayer, "key" | "label">): KingPlayer {
  return {
    goals: 0,
    assists: 0,
    minutes: 0,
    tackles: 0,
    keyPasses: 0,
    score: 0,
    efficiency: 0,
    attackScore: 0,
    attackEfficiency: 0,
    defenseScore: 0,
    defenseEfficiency: 0,
    ...overrides,
  };
}

describe("rankSeasonKings", () => {
  const squad: KingPlayer[] = [
    p({
      key: "a",
      label: "#7 דני",
      goals: 5,
      assists: 1,
      minutes: 90,
      tackles: 4,
      score: 8,
      efficiency: 8,
      attackScore: 20,
      attackEfficiency: 20,
      defenseScore: 3,
      defenseEfficiency: 3,
    }),
    p({
      key: "b",
      label: "#9 יוסי",
      goals: 5,
      assists: 4,
      minutes: 200,
      tackles: 1,
      score: 12,
      efficiency: 5.4,
      attackScore: 40,
      attackEfficiency: 18,
      defenseScore: 1,
      defenseEfficiency: 0.45,
    }),
    p({
      key: "c",
      label: "#11 עידו",
      goals: 2,
      assists: 0,
      minutes: 40,
      tackles: 9,
      score: 30,
      efficiency: 67.5,
      attackScore: 10,
      attackEfficiency: 22.5,
      defenseScore: 20,
      defenseEfficiency: 45,
    }),
  ];

  it("מכתיר מלך ומציין שוויון", () => {
    const mine = rankSeasonKings(squad, "a");
    const goals = mine.find((k) => k.id === "goals")!;
    expect(goals.rank).toBe(1);
    expect(goals.tied).toBe(true);
    expect(goals.isKing).toBe(true);

    const assists = mine.find((k) => k.id === "assists")!;
    expect(assists.rank).toBe(2);
    expect(assists.isKing).toBe(false);
    expect(assists.leaderLabel).toBe("#9 יוסי");

    const minutes = mine.find((k) => k.id === "minutes")!;
    expect(minutes.rank).toBe(2);
    expect(minutes.leaderValue).toBe(200);
  });

  it("מצטיין כללי דורש 45 דקות — 40 דקות לא זוכות", () => {
    const leaders = seasonKingLeaders(squad);
    expect(leaders.find((k) => k.id === "outstanding")?.label).toBe("#7 דני");
    expect(leaders.find((k) => k.id === "attack")?.label).toBe("#7 דני");
    expect(leaders.find((k) => k.id === "defense")?.label).toBe("#7 דני");

    const short = rankSeasonKings(squad, "c");
    expect(short.find((k) => k.id === "outstanding")!.rank).toBeNull();
    expect(short.find((k) => k.id === "outstanding")!.isKing).toBe(false);
  });

  it("מחזיר את המלך של כל מדד לטבלה", () => {
    const leaders = seasonKingLeaders(squad);
    expect(leaders.find((k) => k.id === "assists")?.label).toBe("#9 יוסי");
    expect(leaders.find((k) => k.id === "tackles")?.label).toBe("#11 עידו");
    expect(leaders.find((k) => k.id === "minutes")?.value).toBe(200);
  });

  it("בלי ערכים — אין דירוג", () => {
    const empty = rankSeasonKings([p({ key: "a", label: "א" })], "a");
    expect(empty.every((k) => k.rank === null && !k.isKing)).toBe(true);
  });
});
