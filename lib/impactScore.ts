import { addGkCount, emptyGkCounts, pickCleanSheetGoalkeeper, type GkCountBag } from "./gk";
import { concededGoalsForUs } from "./ifa/score";
import type { IfaFixture } from "./ifa/parse";
import { ActionType, ACTION_LABELS, Match, MatchEvent, Player, SquadPlayer, Substitution, Zone } from "./types";
import { computePlayingMinutes, resolveFinalMinute } from "./playingMinutes";
import { playerKeyOf, playerMatchesKey } from "./playerKey";

// =============================================================
// משקולות ה-Impact החדשות — חלות רטרואקטיבית על כל האירועים.
// היסטוריה:
//   shot (ישן, in_box/out_box) → +2 כמו איום מחוץ למסגרת
//   gk_save ("הדיפת מפתח") → +4 כמו הצלה קשה
//   gk_aerial_ok / gk_aerial → יציאה מוצלחת לכדור גובה +2
//   gk_aerial_miss → יציאה לא מוצלחת -2
//   gk_pass_* / gk_exit_* → 0 (נרשמים, לא מנקדים)
//   קרנות → 0
// =============================================================
export const IMPACT_WEIGHTS: Record<ActionType, number> = {
  goal: 10,
  assist: 7,
  key_pass: 3,
  shot_on: 3,
  shot_off: 2,
  shot: 2,
  tackle: 2,
  ball_loss: -1,
  ground_won: 1,
  ground_lost: -1,
  aerial_won: 1,
  aerial_lost: -1,
  corner_for: 0,
  corner_against: 0,
  gk_save_regular: 2,
  gk_save_hard: 4,
  gk_save_penalty: 8,
  gk_save: 4,
  gk_aerial_ok: 2,
  gk_aerial: 2,
  gk_aerial_miss: -2,
  gk_pass_ok: 0,
  gk_pass_miss: 0,
  gk_exit_ok: 0,
  gk_exit_bad: 0,
  gk_accurate_pass: 0,
  gk_exit: 0,
};

/** שער נקי: +5 לשוער ששיחק (רוב הדקות). רק אם תוצאת ההתאחדות אומרת שספגנו 0. */
export const CLEAN_SHEET_POINTS = 5;

/** רצפת דקות למצטיין — חצי משחק, כדי ש-2 דקות לא יזכו. */
export const OUTSTANDING_MINUTES_FLOOR = 45;

export const ATTACK_ACTIONS = new Set<ActionType>([
  "goal",
  "assist",
  "key_pass",
  "shot_on",
  "shot_off",
  "shot",
]);

export const DEFENSE_ACTIONS = new Set<ActionType>([
  "tackle",
  "ball_loss",
  "ground_won",
  "ground_lost",
  "aerial_won",
  "aerial_lost",
]);

export type ImpactBucket = "all" | "attack" | "defense";

/** יעילות ל־90׳: נקודות × (90 / דקות). דקות 0 → 0. */
export function efficiencyPer90(score: number, minutes: number): number {
  if (!(minutes > 0)) return 0;
  return score * (90 / minutes);
}

export function scoreForEvent(event: MatchEvent, bucket: ImpactBucket = "all"): number {
  const action = event.action_type;
  if (bucket === "attack" && !ATTACK_ACTIONS.has(action)) return 0;
  if (bucket === "defense" && !DEFENSE_ACTIONS.has(action)) return 0;
  return IMPACT_WEIGHTS[action] ?? 0;
}

export interface ImpactBreakdownRow {
  key: string;
  label: string;
  count: number;
  pointsEach: number;
  total: number;
}

const BREAKDOWN_LABELS: Record<string, string> = {
  goal: "שערים",
  assist: "בישולים",
  key_pass: "מסירות מפתח",
  tackle: "חילוצים",
  tackle_def: "חילוצים (הגנה)",
  tackle_mid: "חילוצים (אמצע)",
  tackle_att: "חילוצים (התקפה)",
  shot_on: "איומים למסגרת",
  shot_off: "איומים מחוץ למסגרת",
  shot: "איומים (היסטורי)",
  shot_in_box: "איומים מתוך הרחבה (היסטורי)",
  shot_out_box: "איומים מחוץ לרחבה (היסטורי)",
  ball_loss: "איבודים",
  ball_loss_def: "איבודים (הגנה)",
  ball_loss_mid: "איבודים (אמצע)",
  ball_loss_att: "איבודים (התקפה)",
  aerial_won: "מאבקי אוויר — זכייה",
  aerial_lost: "מאבקי אוויר — הפסד",
  ground_won: "מאבקי קרקע — זכייה",
  ground_lost: "מאבקי קרקע — הפסד",
  gk_save: "הדיפת מפתח (היסטורי)",
  gk_save_regular: "הצלה רגילה",
  gk_save_hard: "הצלה קשה",
  gk_save_penalty: "עצירת פנדל",
  gk_pass_ok: "מסירה · הגיע",
  gk_pass_miss: "מסירה · לא הגיע",
  gk_aerial_ok: "יציאה לכדור גובה · מוצלחת",
  gk_aerial_miss: "יציאה לכדור גובה · לא מוצלחת",
  gk_exit_ok: "יציאה · טובה",
  gk_exit_bad: "יציאה · לא טובה",
  gk_accurate_pass: "מסירה · הגיע",
  gk_aerial: "יציאה לכדור גובה · מוצלחת",
  gk_exit: "יציאה · טובה",
  gk_clean_sheet: "שער נקי",
};

function breakdownKey(event: MatchEvent): string | null {
  switch (event.action_type) {
    case "goal":
    case "assist":
    case "key_pass":
    case "shot_on":
    case "shot_off":
    case "aerial_won":
    case "aerial_lost":
    case "ground_won":
    case "ground_lost":
    case "gk_save":
    case "gk_save_regular":
    case "gk_save_hard":
    case "gk_save_penalty":
    case "gk_pass_ok":
    case "gk_pass_miss":
    case "gk_aerial_ok":
    case "gk_aerial_miss":
    case "gk_exit_ok":
    case "gk_exit_bad":
    case "gk_accurate_pass":
    case "gk_aerial":
    case "gk_exit":
      return event.action_type;
    case "tackle":
      return event.zone ? `tackle_${event.zone}` : "tackle";
    case "shot":
      if (event.shot_location === "in_box") return "shot_in_box";
      if (event.shot_location === "out_box") return "shot_out_box";
      return "shot";
    case "ball_loss":
      return event.zone ? `ball_loss_${event.zone}` : "ball_loss";
    default:
      return null;
  }
}

/** מפרק את ציון ה-Impact לפי סוגי פעולה — איך הגענו לציון. */
export function explainImpact(events: MatchEvent[]): ImpactBreakdownRow[] {
  const map = new Map<string, ImpactBreakdownRow>();
  for (const ev of events) {
    const key = breakdownKey(ev);
    if (!key) continue;
    const pointsEach = scoreForEvent(ev);
    const row = map.get(key);
    if (row) {
      row.count += 1;
      row.total += pointsEach;
    } else {
      map.set(key, {
        key,
        label: BREAKDOWN_LABELS[key] ?? ACTION_LABELS[ev.action_type] ?? key,
        count: 1,
        pointsEach,
        total: pointsEach,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
}

export interface PlayerImpact {
  player: Player | null;
  playerId: string | null;
  label: string;
  score: number;
  counts: Record<ActionType, number>;
  keyPasses: number;
  goals: number;
  assists: number;
  tacklesByZone: Record<Zone, number>;
  lossesByZone: Record<Zone, number>;
  shotsInBox: number;
  shotsOutBox: number;
  shotsOnTarget: number;
  shotsOffTarget: number;
  aerialWon: number;
  aerialLost: number;
  groundWon: number;
  groundLost: number;
}

function emptyCounts(): Record<ActionType, number> {
  const counts = {} as Record<ActionType, number>;
  for (const key of Object.keys(ACTION_LABELS) as ActionType[]) {
    counts[key] = 0;
  }
  return counts;
}

function emptyZones(): Record<Zone, number> {
  return { def: 0, mid: 0, att: 0 };
}

function tallyShot(
  ev: MatchEvent,
  bag: { shotsInBox: number; shotsOutBox: number; shotsOnTarget: number; shotsOffTarget: number }
) {
  if (ev.action_type === "shot_on") {
    bag.shotsOnTarget += 1;
    return;
  }
  if (ev.action_type === "shot_off") {
    bag.shotsOffTarget += 1;
    return;
  }
  if (ev.action_type === "shot") {
    bag.shotsOffTarget += 1;
    if (ev.shot_location === "in_box") bag.shotsInBox += 1;
    else bag.shotsOutBox += 1;
  }
}

export function computeImpact(events: MatchEvent[], players: Player[]): PlayerImpact[] {
  const byId = new Map<string, Player>();
  players.forEach((p) => byId.set(p.id, p));

  const map = new Map<string, PlayerImpact>();

  const ensure = (playerId: string | null): PlayerImpact => {
    const key = playerId ?? "__none__";
    let entry = map.get(key);
    if (!entry) {
      const player = playerId ? byId.get(playerId) ?? null : null;
      entry = {
        player,
        playerId,
        label: player ? `#${player.shirt_number} ${player.name}` : "ללא שחקן",
        score: 0,
        counts: emptyCounts(),
        keyPasses: 0,
        goals: 0,
        assists: 0,
        tacklesByZone: emptyZones(),
        lossesByZone: emptyZones(),
        shotsInBox: 0,
        shotsOutBox: 0,
        shotsOnTarget: 0,
        shotsOffTarget: 0,
        aerialWon: 0,
        aerialLost: 0,
        groundWon: 0,
        groundLost: 0,
      };
      map.set(key, entry);
    }
    return entry;
  };

  for (const ev of events) {
    const entry = ensure(ev.player_id);
    entry.score += scoreForEvent(ev);
    entry.counts[ev.action_type] += 1;

    if (ev.action_type === "key_pass") entry.keyPasses += 1;
    if (ev.action_type === "goal") entry.goals += 1;
    if (ev.action_type === "assist") entry.assists += 1;
    if (ev.action_type === "tackle" && ev.zone) entry.tacklesByZone[ev.zone] += 1;
    if (ev.action_type === "ball_loss" && ev.zone) entry.lossesByZone[ev.zone] += 1;
    tallyShot(ev, entry);
    if (ev.action_type === "aerial_won") entry.aerialWon += 1;
    if (ev.action_type === "aerial_lost") entry.aerialLost += 1;
    if (ev.action_type === "ground_won") entry.groundWon += 1;
    if (ev.action_type === "ground_lost") entry.groundLost += 1;
  }

  return Array.from(map.values()).sort((a, b) => b.score - a.score);
}

export interface SeasonImpactExtras {
  substitutions?: Substitution[];
  matches?: Match[];
  fixtures?: IfaFixture[];
}

export interface SeasonImpact extends GkCountBag {
  key: string;
  label: string;
  shirtNumber: number | null;
  squadPlayerId: string | null;
  score: number;
  attackScore: number;
  defenseScore: number;
  matchesPlayed: number;
  keyPasses: number;
  goals: number;
  assists: number;
  tackles: number;
  lossesTotal: number;
  defLosses: number;
  midLosses: number;
  attLosses: number;
  shotsInBox: number;
  shotsOutBox: number;
  shotsOnTarget: number;
  shotsOffTarget: number;
  aerialWon: number;
  aerialLost: number;
  groundWon: number;
  groundLost: number;
  defTackles: number;
  midTackles: number;
  attTackles: number;
  perMatch: number;
  efficiency: number;
  attackEfficiency: number;
  defenseEfficiency: number;
}

export function emptySeasonImpact(partial: Partial<SeasonImpact> & Pick<SeasonImpact, "key" | "label">): SeasonImpact {
  return {
    shirtNumber: null,
    squadPlayerId: null,
    score: 0,
    attackScore: 0,
    defenseScore: 0,
    matchesPlayed: 0,
    keyPasses: 0,
    goals: 0,
    assists: 0,
    tackles: 0,
    lossesTotal: 0,
    defLosses: 0,
    midLosses: 0,
    attLosses: 0,
    shotsInBox: 0,
    shotsOutBox: 0,
    shotsOnTarget: 0,
    shotsOffTarget: 0,
    aerialWon: 0,
    aerialLost: 0,
    groundWon: 0,
    groundLost: 0,
    defTackles: 0,
    midTackles: 0,
    attTackles: 0,
    ...emptyGkCounts(),
    perMatch: 0,
    efficiency: 0,
    attackEfficiency: 0,
    defenseEfficiency: 0,
    ...partial,
  };
}

function applyEventToSeason(entry: SeasonImpact, ev: MatchEvent) {
  const pts = scoreForEvent(ev);
  entry.score += pts;
  if (ATTACK_ACTIONS.has(ev.action_type)) entry.attackScore += pts;
  if (DEFENSE_ACTIONS.has(ev.action_type)) entry.defenseScore += pts;
  if (ev.action_type === "key_pass") entry.keyPasses += 1;
  if (ev.action_type === "goal") entry.goals += 1;
  if (ev.action_type === "assist") entry.assists += 1;
  if (ev.action_type === "tackle") {
    entry.tackles += 1;
    if (ev.zone === "def") entry.defTackles += 1;
    if (ev.zone === "mid") entry.midTackles += 1;
    if (ev.zone === "att") entry.attTackles += 1;
  }
  if (ev.action_type === "ball_loss") {
    entry.lossesTotal += 1;
    if (ev.zone === "def") entry.defLosses += 1;
    if (ev.zone === "mid") entry.midLosses += 1;
    if (ev.zone === "att") entry.attLosses += 1;
  }
  tallyShot(ev, entry);
  if (ev.action_type === "aerial_won") entry.aerialWon += 1;
  if (ev.action_type === "aerial_lost") entry.aerialLost += 1;
  if (ev.action_type === "ground_won") entry.groundWon += 1;
  if (ev.action_type === "ground_lost") entry.groundLost += 1;
  addGkCount(entry, ev.action_type);
}

export function computeSeasonImpact(
  events: MatchEvent[],
  players: Player[],
  squad: SquadPlayer[],
  lookupPlayers: Player[] = players,
  extras?: SeasonImpactExtras
): SeasonImpact[] {
  const squadById = new Map(squad.map((s) => [s.id, s]));

  const keyOf = (p: Player) => playerKeyOf(p, squad);

  const labelOf = (p: Player) => {
    const key = keyOf(p);
    if (key.startsWith("sq:")) {
      const s = squadById.get(key.slice(3));
      if (s) return { label: `#${s.shirt_number} ${s.name}`, num: s.shirt_number, squadId: s.id };
    }
    if (p.squad_player_id) {
      const s = squadById.get(p.squad_player_id);
      if (s) return { label: `#${s.shirt_number} ${s.name}`, num: s.shirt_number, squadId: s.id };
    }
    return { label: `#${p.shirt_number} ${p.name}`, num: p.shirt_number, squadId: p.squad_player_id ?? null };
  };

  const playerToKey = new Map<string, string>();
  const acc = new Map<string, SeasonImpact>();
  const matchesByKey = new Map<string, Set<string>>();

  for (const p of lookupPlayers) {
    const key = keyOf(p);
    playerToKey.set(p.id, key);
    const sid = p.squad_player_id?.trim();
    if (sid) playerToKey.set(sid, key);
  }

  for (const p of players) {
    const key = keyOf(p);
    playerToKey.set(p.id, key);
    if (!acc.has(key)) {
      const { label, num, squadId } = labelOf(p);
      acc.set(
        key,
        emptySeasonImpact({
          key,
          label,
          shirtNumber: num,
          squadPlayerId: squadId,
        })
      );
    }
    if (!matchesByKey.has(key)) matchesByKey.set(key, new Set());
    matchesByKey.get(key)!.add(p.match_id);
  }

  for (const ev of events) {
    if (!ev.player_id) continue;
    let key = playerToKey.get(ev.player_id);
    if (!key || !acc.has(key)) {
      const rosterInMatch = players.filter((p) => p.match_id === ev.match_id);
      const source =
        lookupPlayers.find((p) => p.id === ev.player_id) ??
        players.find((p) => p.id === ev.player_id);
      const local = source
        ? rosterInMatch.find(
            (p) =>
              playerKeyOf(p, squad) === playerKeyOf(source, squad) ||
              (p.squad_player_id && p.squad_player_id === source.squad_player_id) ||
              (p.shirt_number === source.shirt_number && p.name.trim() === source.name.trim())
          ) ??
          (rosterInMatch.filter((p) => p.name.trim() === source.name.trim()).length === 1
            ? rosterInMatch.find((p) => p.name.trim() === source.name.trim())
            : undefined)
        : rosterInMatch.find((p) => p.squad_player_id === ev.player_id);
      if (local) key = keyOf(local);
    }
    if (!key) continue;
    const entry = acc.get(key);
    if (!entry) continue;
    applyEventToSeason(entry, ev);
  }

  const extraMatches = extras?.matches ?? [];
  const extraSubs = extras?.substitutions ?? [];
  const extraFixtures = extras?.fixtures ?? [];
  if (extraMatches.length > 0 && extraFixtures.length > 0) {
    applyCleanSheetsToSeason(acc, players, extraSubs, extraMatches, events, squad, extraFixtures);
  }

  const minutesByKey =
    extraMatches.length > 0
      ? computeSeasonMinutesByKey(players, extraSubs, extraMatches, events, squad)
      : new Map<string, number>();

  for (const [key, matches] of matchesByKey) {
    const entry = acc.get(key);
    if (entry) {
      entry.matchesPlayed = matches.size;
      entry.perMatch = matches.size > 0 ? entry.score / matches.size : 0;
      const minutes = minutesByKey.get(key) ?? 0;
      entry.efficiency = efficiencyPer90(entry.score, minutes);
      entry.attackEfficiency = efficiencyPer90(entry.attackScore, minutes);
      entry.defenseEfficiency = efficiencyPer90(entry.defenseScore, minutes);
    }
  }

  return Array.from(acc.values()).sort((a, b) => b.score - a.score);
}

function matchMinutesByPlayerId(
  matchId: string,
  players: Player[],
  substitutions: Substitution[],
  matches: Match[],
  events: MatchEvent[]
): Map<string, number> {
  const matchPlayers = players.filter((p) => p.match_id === matchId);
  const matchSubs = substitutions.filter((s) => s.match_id === matchId);
  const match = matches.find((m) => m.id === matchId) ?? null;
  const eventsMax = events.reduce((max, e) => (e.match_id === matchId ? Math.max(max, e.match_minute) : max), 0);
  const finalMinute = resolveFinalMinute(match, matchSubs, eventsMax);
  const minutes = computePlayingMinutes(matchPlayers, matchSubs, finalMinute);
  const out = new Map<string, number>();
  for (const [id, mm] of minutes) out.set(id, mm.minutesPlayed);
  return out;
}

function applyCleanSheetsToSeason(
  acc: Map<string, SeasonImpact>,
  players: Player[],
  substitutions: Substitution[],
  matches: Match[],
  events: MatchEvent[],
  squad: SquadPlayer[],
  fixtures: IfaFixture[]
) {
  const keyOf = (p: Player) => playerKeyOf(p, squad);
  for (const match of matches) {
    if (concededGoalsForUs(match, fixtures) !== 0) continue;
    const minutes = matchMinutesByPlayerId(match.id, players, substitutions, matches, events);
    const gk = pickCleanSheetGoalkeeper(
      players.filter((p) => p.match_id === match.id),
      minutes,
      squad
    );
    if (!gk) continue;
    const entry = acc.get(keyOf(gk));
    if (!entry) continue;
    entry.gkCleanSheets += 1;
    entry.score += CLEAN_SHEET_POINTS;
  }
}

/**
 * סך דקות המשחק לכל שחקן עונתי (לפי מפתח סגל), מסוכם מכל המשחקים.
 * מחשב דקות לכל משחק בנפרד עם ההרכב, החילופים וזמן הסיום של אותו משחק.
 */
export function computeSeasonMinutesByKey(
  players: Player[],
  substitutions: Substitution[],
  matches: Match[],
  events: MatchEvent[],
  squad: SquadPlayer[] = []
): Map<string, number> {
  const keyOf = (p: Player) => playerKeyOf(p, squad);

  const matchById = new Map(matches.map((m) => [m.id, m]));

  const playersByMatch = new Map<string, Player[]>();
  for (const p of players) {
    const list = playersByMatch.get(p.match_id) ?? [];
    list.push(p);
    playersByMatch.set(p.match_id, list);
  }

  const subsByMatch = new Map<string, Substitution[]>();
  for (const s of substitutions) {
    const list = subsByMatch.get(s.match_id) ?? [];
    list.push(s);
    subsByMatch.set(s.match_id, list);
  }

  const eventsMaxByMatch = new Map<string, number>();
  for (const e of events) {
    const cur = eventsMaxByMatch.get(e.match_id) ?? 0;
    if (e.match_minute > cur) eventsMaxByMatch.set(e.match_id, e.match_minute);
  }

  const totals = new Map<string, number>();
  for (const [matchId, matchPlayers] of playersByMatch) {
    const matchSubs = subsByMatch.get(matchId) ?? [];
    const match = matchById.get(matchId) ?? null;
    const finalMinute = resolveFinalMinute(
      match,
      matchSubs,
      eventsMaxByMatch.get(matchId) ?? 0
    );
    const minutes = computePlayingMinutes(matchPlayers, matchSubs, finalMinute);
    const byId = new Map(matchPlayers.map((p) => [p.id, p]));
    for (const [pid, mm] of minutes) {
      const p = byId.get(pid);
      if (!p) continue;
      const key = keyOf(p);
      totals.set(key, (totals.get(key) ?? 0) + mm.minutesPlayed);
    }
  }
  return totals;
}

export function attachSeasonEfficiency<T extends { key: string; score: number; attackScore?: number; defenseScore?: number }>(
  rows: T[],
  minutesByKey: Map<string, number>
): Array<T & { minutes: number; efficiency: number; attackEfficiency: number; defenseEfficiency: number }> {
  return rows.map((row) => {
    const minutes = minutesByKey.get(row.key) ?? 0;
    return {
      ...row,
      minutes,
      efficiency: efficiencyPer90(row.score, minutes),
      attackEfficiency: efficiencyPer90(row.attackScore ?? 0, minutes),
      defenseEfficiency: efficiencyPer90(row.defenseScore ?? 0, minutes),
    };
  });
}

export interface PlayerMatchLine extends GkCountBag {
  matchId: string;
  opponent: string;
  matchDate: string;
  goals: number;
  assists: number;
  keyPasses: number;
  tackles: number;
  losses: number;
  defLosses: number;
  shotsInBox: number;
  shotsOutBox: number;
  shotsOnTarget: number;
  shotsOffTarget: number;
  aerialWon: number;
  aerialLost: number;
  groundWon: number;
  groundLost: number;
  score: number;
  efficiency: number;
}

function emptyMatchLine(
  matchId: string,
  opponent: string,
  matchDate: string
): PlayerMatchLine {
  return {
    matchId,
    opponent,
    matchDate,
    goals: 0,
    assists: 0,
    keyPasses: 0,
    tackles: 0,
    losses: 0,
    defLosses: 0,
    shotsInBox: 0,
    shotsOutBox: 0,
    shotsOnTarget: 0,
    shotsOffTarget: 0,
    aerialWon: 0,
    aerialLost: 0,
    groundWon: 0,
    groundLost: 0,
    ...emptyGkCounts(),
    score: 0,
    efficiency: 0,
  };
}

/** פירוט משחק-אחר-משחק לשחקן עונתי */
export function computePlayerSeasonMatches(
  playerKey: string,
  events: MatchEvent[],
  players: Player[],
  matches: { id: string; opponent: string; match_date: string }[],
  squad: SquadPlayer[] = [],
  extras?: SeasonImpactExtras
): PlayerMatchLine[] {
  const matchMeta = new Map(matches.map((m) => [m.id, m]));
  const myPlayers = players.filter((p) => playerMatchesKey(p, playerKey, squad));
  const playerIds = new Set(myPlayers.map((p) => p.id));
  const byMatch = new Map<string, PlayerMatchLine>();

  for (const p of myPlayers) {
    const m = matchMeta.get(p.match_id);
    if (!m) continue;
    if (!byMatch.has(p.match_id)) {
      byMatch.set(p.match_id, emptyMatchLine(p.match_id, m.opponent ?? "?", m.match_date ?? ""));
    }
  }

  for (const ev of events) {
    if (!ev.player_id || !playerIds.has(ev.player_id)) continue;
    let line = byMatch.get(ev.match_id);
    if (!line) {
      const m = matchMeta.get(ev.match_id);
      if (!m) continue;
      line = emptyMatchLine(ev.match_id, m.opponent, m.match_date);
      byMatch.set(ev.match_id, line);
    }
    line.score += scoreForEvent(ev);
    if (ev.action_type === "goal") line.goals += 1;
    if (ev.action_type === "assist") line.assists += 1;
    if (ev.action_type === "key_pass") line.keyPasses += 1;
    if (ev.action_type === "tackle") line.tackles += 1;
    if (ev.action_type === "ball_loss") {
      line.losses += 1;
      if (ev.zone === "def") line.defLosses += 1;
    }
    tallyShot(ev, line);
    if (ev.action_type === "aerial_won") line.aerialWon += 1;
    if (ev.action_type === "aerial_lost") line.aerialLost += 1;
    if (ev.action_type === "ground_won") line.groundWon += 1;
    if (ev.action_type === "ground_lost") line.groundLost += 1;
    addGkCount(line, ev.action_type);
  }

  const extraMatches = extras?.matches ?? [];
  const extraSubs = extras?.substitutions ?? [];
  const extraFixtures = extras?.fixtures ?? [];
  if (extraMatches.length > 0 && extraFixtures.length > 0) {
    for (const line of byMatch.values()) {
      const match = extraMatches.find((m) => m.id === line.matchId);
      if (!match || concededGoalsForUs(match, extraFixtures) !== 0) continue;
      const minutes = matchMinutesByPlayerId(match.id, players, extraSubs, extraMatches, events);
      const gk = pickCleanSheetGoalkeeper(
        players.filter((p) => p.match_id === match.id),
        minutes,
        squad
      );
      if (!gk || !playerIds.has(gk.id)) continue;
      line.gkCleanSheets += 1;
      line.score += CLEAN_SHEET_POINTS;
    }
  }

  return Array.from(byMatch.values()).sort((a, b) =>
    (b.matchDate || "").localeCompare(a.matchDate || "")
  );
}
