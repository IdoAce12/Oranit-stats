import { describe, expect, it } from "vitest";
import { action, makeEvent, makeMatch, makePlayer, makeSquadPlayer, makeSub } from "./testHelpers";
import { buildTableauSeasonTables, buildTableauWorkbookBytes } from "./tableauExport";
import { CLEAN_SHEET_POINTS } from "./impactScore";
import { ifaMatchKey } from "./ifa/parse";

describe("buildTableauSeasonTables", () => {
  const squad = makeSquadPlayer({
    id: "sq1",
    shirt_number: 10,
    name: "רן",
    position: "קשר",
  });
  const match = makeMatch({
    id: "m1",
    opponent: "מכבי יהוד",
    match_date: "2026-08-22",
    match_type: "friendly",
    our_team_name: "הפועל אורנית",
    status: "finished",
    final_minute: 90,
  });
  const player = makePlayer({
    id: "p1",
    match_id: "m1",
    squad_player_id: "sq1",
    shirt_number: 10,
    name: "רן",
    is_starter: true,
  });

  it("בונה משחק עם מדדי קבוצה מספריים וכותרות באנגלית", () => {
    const tables = buildTableauSeasonTables({
      matches: [match],
      players: [player],
      squad: [squad],
      substitutions: [],
      events: [
        action("p1", "goal", { match_id: "m1" }),
        action("p1", "assist", { match_id: "m1" }),
        action("p1", "tackle", { match_id: "m1", zone: "mid" }),
        action("p1", "ball_loss", { match_id: "m1", zone: "att" }),
        action("p1", "ground_won", { match_id: "m1" }),
        action("p1", "ground_lost", { match_id: "m1" }),
        makeEvent({ match_id: "m1", action_type: "corner_for", player_id: null }),
      ],
    });

    expect(tables.matches).toHaveLength(1);
    const m = tables.matches[0];
    expect(m.match_id).toBe("m1");
    expect(m.opponent).toBe("מכבי יהוד");
    expect(m.match_type).toBe("Friendly");
    expect(m.status).toBe("Finished");
    expect(m.goals_scored).toBe(1);
    expect(m.goals_for).toBe(1);
    expect(m.goals_against).toBeNull();
    expect(m.goals_conceded).toBeNull();
    expect(m.assists).toBe(1);
    expect(m.tackles_mid).toBe(1);
    expect(m.tackles_total).toBe(1);
    expect(m.recoveries).toBe(1);
    expect(m.ball_losses_att).toBe(1);
    expect(m.turnovers).toBe(1);
    expect(m.ground_won).toBe(1);
    expect(m.ground_lost).toBe(1);
    expect(m.duel_win_rate).toBe(0.5);
    expect(m.corners_for).toBe(1);
    expect(typeof m.goals_scored).toBe("number");
    expect(m.impact_score).toBe(18);
  });

  it("בונה שורת שחקן-משחק וצבירה עונתית עם עמדה וציון", () => {
    const tables = buildTableauSeasonTables({
      matches: [match],
      players: [player],
      squad: [squad],
      substitutions: [],
      events: [
        action("p1", "goal", { match_id: "m1" }),
        action("p1", "key_pass", { match_id: "m1", zone: "att" }),
        action("p1", "aerial_won", { match_id: "m1" }),
        action("p1", "shot_on", { match_id: "m1" }),
        action("p1", "shot_off", { match_id: "m1" }),
        action("p1", "shot", { match_id: "m1", shot_location: "in_box" }),
        action("p1", "tackle", { match_id: "m1", zone: "def" }),
        action("p1", "ball_loss", { match_id: "m1", zone: "mid" }),
      ],
    });

    expect(tables.playerMatch).toHaveLength(1);
    const line = tables.playerMatch[0];
    expect(line.player_name).toBe("רן");
    expect(line.shirt_number).toBe(10);
    expect(line.squad_number).toBe(10);
    expect(line.squad_player_id).toBe("sq1");
    expect(line.position).toBe("קשר");
    expect(line.position_role).toBe("field");
    expect(line.is_gk).toBe(0);
    expect(line.is_starter).toBe(1);
    expect(line.starter).toBe(1);
    expect(line.goals).toBe(1);
    expect(line.key_passes).toBe(1);
    expect(line.shot_on).toBe(1);
    expect(line.shot_off).toBe(1);
    expect(line.shot_legacy).toBe(1);
    expect(line.shots_in_box).toBe(1);
    expect(line.tackles_def).toBe(1);
    expect(line.ball_losses_mid).toBe(1);
    expect(line.aerial_won).toBe(1);
    expect(line.attack_points).toBeGreaterThan(0);
    expect(line.defense_points).toBeGreaterThan(0);
    expect(typeof line.total_points).toBe("number");
    expect(line.match_rating).toBe(line.total_points);
    expect(line.efficiency_per_90).toBeGreaterThan(0);
    expect(line.minutes).toBeGreaterThan(0);
    expect(line.minutes_label.length).toBeGreaterThan(0);
    expect(line.gk_saves).toBe(0);

    expect(tables.playerSeason).toHaveLength(1);
    const season = tables.playerSeason[0];
    expect(season.matches_played).toBe(1);
    expect(season.goals).toBe(1);
    expect(season.shot_on).toBe(1);
    expect(season.shot_legacy).toBe(1);
    expect(season.avg_rating).toBe(season.total_rating);
    expect(season.total_points).toBe(season.total_rating);
    expect(season.aerial_duel_win_rate).toBe(1);
    expect(season.ground_duel_win_rate).toBeNull();
  });

  it("ממלא תוצאת התאחדות ובית/חוץ כשיש fixtures", () => {
    const linked = makeMatch({
      ...match,
      ifa_key: ifaMatchKey("2026-08-22", "מכבי יהוד"),
    });
    const tables = buildTableauSeasonTables({
      matches: [linked],
      players: [player],
      squad: [squad],
      substitutions: [],
      fixtures: [
        {
          date: "2026-08-22",
          opponent: "מכבי יהוד",
          home: false,
          venue: "",
          time: null,
          score: "1-3",
          gameId: "g1",
        },
      ],
      events: [action("p1", "goal", { match_id: "m1" })],
    });
    const m = tables.matches[0];
    expect(m.home_away).toBe("away");
    expect(m.ifa_score).toBe("1-3");
    expect(m.goals_for).toBe(3);
    expect(m.goals_against).toBe(1);
    expect(tables.playerMatch[0].home_away).toBe("away");
    expect(tables.playerMatch[0].goals_against).toBe(1);
  });

  it("מייצא שורת שוער עם הצלה ושער נקי", () => {
    const gkSquad = makeSquadPlayer({
      id: "sq-gk",
      shirt_number: 1,
      name: "שוער",
      position: "שוער",
    });
    const gkMatch = makeMatch({
      id: "m-gk",
      opponent: "טוברוק",
      match_date: "2026-01-01",
      ifa_key: ifaMatchKey("2026-01-01", "טוברוק"),
      final_minute: 90,
      status: "finished",
    });
    const gk = makePlayer({
      id: "pgk",
      match_id: "m-gk",
      squad_player_id: "sq-gk",
      shirt_number: 1,
      name: "שוער",
      position: "שוער",
      is_starter: true,
    });
    const tables = buildTableauSeasonTables({
      matches: [gkMatch],
      players: [gk],
      squad: [gkSquad],
      substitutions: [],
      fixtures: [
        {
          date: "2026-01-01",
          opponent: "טוברוק",
          home: true,
          venue: "",
          time: null,
          score: "2-0",
          gameId: "1",
        },
      ],
      events: [
        action("pgk", "gk_save_regular", { match_id: "m-gk" }),
        action("pgk", "gk_save_hard", { match_id: "m-gk" }),
        action("pgk", "gk_aerial_ok", { match_id: "m-gk" }),
        action("pgk", "gk_pass_ok", { match_id: "m-gk" }),
      ],
    });

    expect(tables.playerMatch).toHaveLength(1);
    const line = tables.playerMatch[0];
    expect(line.position_role).toBe("GK");
    expect(line.is_gk).toBe(1);
    expect(line.gk_save_regular).toBe(1);
    expect(line.gk_save_hard).toBe(1);
    expect(line.gk_saves).toBe(2);
    expect(line.gk_aerial_ok).toBe(1);
    expect(line.gk_pass_ok).toBe(1);
    expect(line.clean_sheet).toBe(1);
    expect(line.clean_sheet_points).toBe(CLEAN_SHEET_POINTS);
    expect(line.total_points).toBe(2 + 4 + 2 + CLEAN_SHEET_POINTS);

    expect(tables.goalkeeperMatch).toHaveLength(1);
    expect(tables.goalkeeperMatch[0].clean_sheet).toBe(1);
    expect(tables.goalkeeperMatch[0].gk_saves).toBe(2);
  });

  it("מסכם שני משחקים לשחקן אחד", () => {
    const m2 = makeMatch({
      id: "m2",
      opponent: "עמישב",
      match_date: "2026-08-18",
      match_type: "league",
      final_minute: 90,
    });
    const p2 = makePlayer({
      id: "p2",
      match_id: "m2",
      squad_player_id: "sq1",
      shirt_number: 10,
      name: "רן",
      is_starter: true,
    });
    const tables = buildTableauSeasonTables({
      matches: [match, m2],
      players: [player, p2],
      squad: [squad],
      substitutions: [],
      events: [
        action("p1", "goal", { match_id: "m1" }),
        action("p2", "assist", { match_id: "m2" }),
      ],
    });
    expect(tables.matches).toHaveLength(2);
    expect(tables.playerMatch).toHaveLength(2);
    expect(tables.playerSeason).toHaveLength(1);
    expect(tables.playerSeason[0].matches_played).toBe(2);
    expect(tables.playerSeason[0].goals).toBe(1);
    expect(tables.playerSeason[0].assists).toBe(1);
    expect(tables.events).toHaveLength(2);
  });

  it("מייצא גיליון אירועים ברמת פעולה", () => {
    const tables = buildTableauSeasonTables({
      matches: [match],
      players: [player],
      squad: [squad],
      substitutions: [],
      events: [
        action("p1", "goal", { match_id: "m1" }),
        action("p1", "tackle", { match_id: "m1", zone: "def" }),
        makeEvent({ match_id: "m1", action_type: "corner_for", player_id: null }),
      ],
    });
    expect(tables.events).toHaveLength(3);
    const goal = tables.events.find((e) => e.action_type === "goal");
    expect(goal?.player_name).toBe("רן");
    expect(goal?.impact_points).toBe(10);
    expect(goal?.match_id).toBe("m1");
    const corner = tables.events.find((e) => e.action_type === "corner_for");
    expect(corner?.player_key).toBe("");
    expect(corner?.impact_points).toBe(0);
  });

  it("מתעלם משחקן ללא דקות וללא פעולות", () => {
    const bench = makePlayer({
      id: "p-bench",
      match_id: "m1",
      shirt_number: 99,
      name: "ספסל",
      is_starter: false,
      on_pitch: false,
    });
    const tables = buildTableauSeasonTables({
      matches: [match],
      players: [player, bench],
      squad: [squad],
      substitutions: [],
      events: [action("p1", "tackle", { match_id: "m1", zone: "def" })],
    });
    expect(tables.playerMatch.every((r) => r.player_name !== "ספסל")).toBe(true);
  });

  it("סופר דקות אחרי חילוף", () => {
    const incoming = makePlayer({
      id: "p-in",
      match_id: "m1",
      shirt_number: 7,
      name: "מחליף",
      is_starter: false,
    });
    const tables = buildTableauSeasonTables({
      matches: [match],
      players: [player, incoming],
      squad: [squad],
      substitutions: [
        makeSub({
          match_id: "m1",
          player_out_id: "p1",
          player_in_id: "p-in",
          match_minute: 60,
        }),
      ],
      events: [],
    });
    const starter = tables.playerMatch.find((r) => r.player_key.startsWith("sq:"));
    const sub = tables.playerMatch.find((r) => r.player_name === "מחליף");
    expect(starter?.minutes).toBe(60);
    expect(sub?.minutes).toBe(30);
    expect(sub?.starter).toBe(0);
    expect(sub?.is_starter).toBe(0);
  });
});

describe("buildTableauWorkbookBytes", () => {
  it("מייצר קובץ xlsx עם חתימת ZIP", () => {
    const tables = buildTableauSeasonTables({
      matches: [makeMatch({ id: "m1", final_minute: 90 })],
      players: [makePlayer({ id: "p1", match_id: "m1", is_starter: true })],
      squad: [],
      substitutions: [],
      events: [action("p1", "goal", { match_id: "m1" })],
    });
    const bytes = buildTableauWorkbookBytes(tables);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes.length).toBeGreaterThan(200);
  });
});
