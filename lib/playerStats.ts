import { addGkCount, emptyGkCounts, pickCleanSheetGoalkeeper, type GkCountBag } from "./gk";
import { isShotAction, Match, MatchEvent, Player, SquadPlayer, Substitution, Zone } from "./types";
import { CLEAN_SHEET_POINTS, efficiencyPer90, scoreForEvent } from "./impactScore";
import { computePlayingMinutes, resolveFinalMinute } from "./playingMinutes";

function emptyZones(): Record<Zone, number> {
  return { def: 0, mid: 0, att: 0 };
}

export interface PlayerMatchStats extends GkCountBag {
  playerId: string | null;
  shirtNumber: number | null;
  name: string;
  label: string;
  goals: number;
  assists: number;
  losses: Record<Zone, number>;
  lossesTotal: number;
  tackles: Record<Zone, number>;
  tacklesTotal: number;
  keyPasses: Record<Zone, number>;
  keyPassesTotal: number;
  shotsInBox: number;
  shotsOutBox: number;
  shotsOnTarget: number;
  shotsOffTarget: number;
  shotsTotal: number;
  efficiency: number;
  aerialWon: number;
  aerialLost: number;
  groundWon: number;
  groundLost: number;
  actionsTotal: number;
  score: number;
  minutesPlayed: number;
  minutesLabel: string;
  isStarter: boolean;
}

function emptyRow(player: Player | null, playerId: string | null): PlayerMatchStats {
  const shirtNumber = player?.shirt_number ?? null;
  const name = player?.name ?? "ללא שחקן";
  return {
    playerId,
    shirtNumber,
    name,
    label: player ? `#${player.shirt_number} ${player.name}` : "ללא שחקן",
    goals: 0,
    assists: 0,
    losses: emptyZones(),
    lossesTotal: 0,
    tackles: emptyZones(),
    tacklesTotal: 0,
    keyPasses: emptyZones(),
    keyPassesTotal: 0,
    shotsInBox: 0,
    shotsOutBox: 0,
    shotsOnTarget: 0,
    shotsOffTarget: 0,
    shotsTotal: 0,
    efficiency: 0,
    aerialWon: 0,
    aerialLost: 0,
    groundWon: 0,
    groundLost: 0,
    ...emptyGkCounts(),
    actionsTotal: 0,
    score: 0,
    minutesPlayed: 0,
    minutesLabel: "",
    isStarter: player?.is_starter === true,
  };
}

/** טבלת נתונים מקיפה לכל שחקן בהרכב + שחקנים שאירועים שויכו אליהם */
export function computePlayerMatchStats(
  events: MatchEvent[],
  players: Player[],
  options?: {
    substitutions?: Substitution[];
    match?: Match | null;
    liveFinalMinute?: number;
    concededGoals?: number | null;
    squad?: SquadPlayer[];
  }
): PlayerMatchStats[] {
  const byId = new Map(players.map((p) => [p.id, p]));
  const map = new Map<string, PlayerMatchStats>();

  for (const p of players) {
    map.set(p.id, emptyRow(p, p.id));
  }

  for (const ev of events) {
    if (ev.action_type === "corner_for" || ev.action_type === "corner_against") continue;

    const key = ev.player_id ?? "__none__";
    if (!map.has(key)) {
      const player = ev.player_id ? byId.get(ev.player_id) ?? null : null;
      map.set(key, emptyRow(player, ev.player_id));
    }
    const row = map.get(key)!;
    row.actionsTotal += 1;
    row.score += scoreForEvent(ev);

    if (ev.action_type === "goal") {
      row.goals += 1;
    } else if (ev.action_type === "assist") {
      row.assists += 1;
    } else if (ev.action_type === "ball_loss") {
      if (ev.zone) row.losses[ev.zone] += 1;
      row.lossesTotal += 1;
    } else if (ev.action_type === "tackle") {
      if (ev.zone) row.tackles[ev.zone] += 1;
      row.tacklesTotal += 1;
    } else if (ev.action_type === "key_pass") {
      if (ev.zone) row.keyPasses[ev.zone] += 1;
      row.keyPassesTotal += 1;
    } else if (isShotAction(ev.action_type)) {
      if (ev.action_type === "shot_on") row.shotsOnTarget += 1;
      else if (ev.action_type === "shot_off" || ev.action_type === "shot") row.shotsOffTarget += 1;
      if (ev.action_type === "shot") {
        if (ev.shot_location === "in_box") row.shotsInBox += 1;
        else row.shotsOutBox += 1;
      }
      row.shotsTotal += 1;
    } else if (ev.action_type === "aerial_won") {
      row.aerialWon += 1;
    } else if (ev.action_type === "aerial_lost") {
      row.aerialLost += 1;
    } else if (ev.action_type === "ground_won") {
      row.groundWon += 1;
    } else if (ev.action_type === "ground_lost") {
      row.groundLost += 1;
    } else {
      addGkCount(row, ev.action_type);
    }
  }

  const subs = options?.substitutions ?? [];
  const eventsMax = Math.max(0, ...events.map((e) => e.match_minute));
  const finalMinute =
    options?.liveFinalMinute ??
    resolveFinalMinute(options?.match ?? null, subs, eventsMax);
  const minutesMap = computePlayingMinutes(players, subs, finalMinute);

  for (const [id, mins] of minutesMap) {
    const row = map.get(id);
    if (!row) continue;
    row.minutesPlayed = mins.minutesPlayed;
    row.minutesLabel = mins.label;
    row.isStarter = mins.started;
  }

  if (options?.concededGoals === 0) {
    const minutesById = new Map<string, number>();
    for (const [id, row] of map) minutesById.set(id, row.minutesPlayed);
    const gk = pickCleanSheetGoalkeeper(players, minutesById, options.squad ?? []);
    if (gk) {
      const row = map.get(gk.id);
      if (row) {
        row.gkCleanSheets += 1;
        row.score += CLEAN_SHEET_POINTS;
      }
    }
  }

  for (const row of map.values()) {
    row.efficiency = efficiencyPer90(row.score, row.minutesPlayed);
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.minutesPlayed !== a.minutesPlayed) return b.minutesPlayed - a.minutesPlayed;
    if (b.goals !== a.goals) return b.goals - a.goals;
    if (b.assists !== a.assists) return b.assists - a.assists;
    const an = a.shirtNumber ?? 999;
    const bn = b.shirtNumber ?? 999;
    if (an !== bn) return an - bn;
    return a.name.localeCompare(b.name, "he");
  });
}

export interface TeamMatchTotals extends GkCountBag {
  goals: number;
  assists: number;
  cornersFor: number;
  cornersAgainst: number;
  losses: Record<Zone, number>;
  tackles: Record<Zone, number>;
  keyPasses: number;
  shotsInBox: number;
  shotsOutBox: number;
  shotsOnTarget: number;
  shotsOffTarget: number;
  aerialWon: number;
  aerialLost: number;
  groundWon: number;
  groundLost: number;
  eventsTotal: number;
}

export function computeTeamTotals(events: MatchEvent[]): TeamMatchTotals {
  const losses = emptyZones();
  const tackles = emptyZones();
  let goals = 0;
  let assists = 0;
  let cornersFor = 0;
  let cornersAgainst = 0;
  let keyPasses = 0;
  let shotsInBox = 0;
  let shotsOutBox = 0;
  let shotsOnTarget = 0;
  let shotsOffTarget = 0;
  let aerialWon = 0;
  let aerialLost = 0;
  let groundWon = 0;
  let groundLost = 0;
  const gk = emptyGkCounts();

  for (const e of events) {
    if (e.action_type === "goal") goals += 1;
    if (e.action_type === "assist") assists += 1;
    if (e.action_type === "ball_loss" && e.zone) losses[e.zone] += 1;
    if (e.action_type === "tackle" && e.zone) tackles[e.zone] += 1;
    if (e.action_type === "key_pass") keyPasses += 1;
    if (e.action_type === "shot_on") shotsOnTarget += 1;
    if (e.action_type === "shot_off") shotsOffTarget += 1;
    if (e.action_type === "shot") {
      shotsOffTarget += 1;
      if (e.shot_location === "in_box") shotsInBox += 1;
      else shotsOutBox += 1;
    }
    if (e.action_type === "corner_for") cornersFor += 1;
    if (e.action_type === "corner_against") cornersAgainst += 1;
    if (e.action_type === "aerial_won") aerialWon += 1;
    if (e.action_type === "aerial_lost") aerialLost += 1;
    if (e.action_type === "ground_won") groundWon += 1;
    if (e.action_type === "ground_lost") groundLost += 1;
    addGkCount(gk, e.action_type);
  }

  return {
    goals,
    assists,
    cornersFor,
    cornersAgainst,
    losses,
    tackles,
    keyPasses,
    shotsInBox,
    shotsOutBox,
    shotsOnTarget,
    shotsOffTarget,
    aerialWon,
    aerialLost,
    groundWon,
    groundLost,
    ...gk,
    eventsTotal: events.length,
  };
}
