import {
  CLEAN_SHEET_POINTS,
  efficiencyPer90,
  scoreForEvent,
} from "./impactScore";
import { computePlayerMatchStats, computeTeamTotals } from "./playerStats";
import { playerKeyOf } from "./playerKey";
import { gkCountsTotal, playerIsGoalkeeper } from "./gk";
import {
  concededGoalsForUs,
  fixtureForMatch,
  scoredGoalsForUs,
} from "./ifa/score";
import type { IfaFixture } from "./ifa/parse";
import {
  ACTION_LABELS,
  Match,
  MatchEvent,
  MatchStatus,
  MatchType,
  Player,
  SHOT_LABELS,
  SquadPlayer,
  Substitution,
  ZONE_LABELS,
} from "./types";
import { buildXlsx, downloadXlsx, XlsxCell } from "./xlsxWorkbook";
import { roundMetric } from "./advancedMetrics";

const MATCH_TYPE_EN: Record<MatchType, string> = {
  league: "League",
  cup: "Cup",
  friendly: "Friendly",
};

const STATUS_EN: Record<MatchStatus, string> = {
  scheduled: "Scheduled",
  live: "Live",
  finished: "Finished",
};

export interface TableauSeasonInput {
  matches: Match[];
  events: MatchEvent[];
  players: Player[];
  squad: SquadPlayer[];
  substitutions: Substitution[];
  fixtures?: IfaFixture[];
}

export interface TableauMatchRow {
  match_id: string;
  match_date: string;
  opponent: string;
  match_type: string;
  match_type_code: string;
  home_away: string;
  team_name: string;
  status: string;
  ifa_score: string;
  goals_for: number;
  goals_against: number | null;
  goals_scored: number;
  goals_conceded: number | null;
  assists: number;
  key_passes: number;
  tackles_def: number;
  tackles_mid: number;
  tackles_att: number;
  tackles_total: number;
  recoveries: number;
  ball_losses_def: number;
  ball_losses_mid: number;
  ball_losses_att: number;
  ball_losses_total: number;
  turnovers: number;
  shot_on: number;
  shot_off: number;
  shot_legacy: number;
  shots_total: number;
  shots_in_box: number;
  shots_out_box: number;
  shots_on_target: number;
  shots_off_target: number;
  aerial_won: number;
  aerial_lost: number;
  ground_won: number;
  ground_lost: number;
  aerial_duels_won: number;
  aerial_duels_lost: number;
  ground_duels_won: number;
  ground_duels_lost: number;
  duels_won: number;
  duels_lost: number;
  duel_win_rate: number | null;
  corners_for: number;
  corners_against: number;
  gk_saves: number;
  gk_save_regular: number;
  gk_save_hard: number;
  gk_save_penalty: number;
  impact_score: number;
  events_total: number;
}

export interface TableauPlayerMatchRow {
  match_id: string;
  match_date: string;
  opponent: string;
  match_type: string;
  match_type_code: string;
  home_away: string;
  status: string;
  ifa_score: string;
  goals_for: number;
  goals_against: number | null;
  player_key: string;
  squad_player_id: string;
  player_name: string;
  shirt_number: number | null;
  squad_number: number | null;
  position: string;
  position_role: string;
  is_gk: number;
  is_starter: number;
  starter: number;
  minutes: number;
  minutes_label: string;
  goals: number;
  assists: number;
  key_passes: number;
  shot_on: number;
  shot_off: number;
  shot_legacy: number;
  shots_in_box: number;
  shots_out_box: number;
  shots_total: number;
  tackles_def: number;
  tackles_mid: number;
  tackles_att: number;
  tackles_total: number;
  recoveries: number;
  ball_losses_def: number;
  ball_losses_mid: number;
  ball_losses_att: number;
  ball_losses_total: number;
  turnovers: number;
  aerial_won: number;
  aerial_lost: number;
  ground_won: number;
  ground_lost: number;
  aerial_duels_won: number;
  aerial_duels_lost: number;
  ground_duels_won: number;
  ground_duels_lost: number;
  total_points: number;
  attack_points: number;
  defense_points: number;
  efficiency_per_90: number;
  match_rating: number;
  gk_save_regular: number;
  gk_save_hard: number;
  gk_save_penalty: number;
  gk_saves: number;
  gk_aerial_ok: number;
  gk_aerial_miss: number;
  gk_pass_ok: number;
  gk_pass_miss: number;
  gk_exit_ok: number;
  gk_exit_bad: number;
  clean_sheet: number;
  clean_sheet_points: number;
}

export interface TableauGkMatchRow {
  match_id: string;
  match_date: string;
  opponent: string;
  match_type: string;
  home_away: string;
  ifa_score: string;
  goals_for: number;
  goals_against: number | null;
  player_key: string;
  squad_player_id: string;
  player_name: string;
  shirt_number: number | null;
  is_starter: number;
  minutes: number;
  minutes_label: string;
  gk_save_regular: number;
  gk_save_hard: number;
  gk_save_penalty: number;
  gk_saves: number;
  gk_aerial_ok: number;
  gk_aerial_miss: number;
  gk_pass_ok: number;
  gk_pass_miss: number;
  gk_exit_ok: number;
  gk_exit_bad: number;
  clean_sheet: number;
  clean_sheet_points: number;
  total_points: number;
  efficiency_per_90: number;
}

export interface TableauPlayerSeasonRow {
  player_key: string;
  squad_player_id: string;
  player_name: string;
  shirt_number: number | null;
  squad_number: number | null;
  position: string;
  position_role: string;
  is_gk: number;
  matches_played: number;
  minutes: number;
  goals: number;
  assists: number;
  key_passes: number;
  shot_on: number;
  shot_off: number;
  shot_legacy: number;
  shots_total: number;
  tackles_def: number;
  tackles_mid: number;
  tackles_att: number;
  tackles_total: number;
  recoveries: number;
  ball_losses_def: number;
  ball_losses_mid: number;
  ball_losses_att: number;
  ball_losses_total: number;
  turnovers: number;
  aerial_won: number;
  aerial_lost: number;
  ground_won: number;
  ground_lost: number;
  aerial_duels_won: number;
  aerial_duels_lost: number;
  ground_duels_won: number;
  ground_duels_lost: number;
  total_points: number;
  attack_points: number;
  defense_points: number;
  efficiency_per_90: number;
  attack_efficiency_per_90: number;
  defense_efficiency_per_90: number;
  avg_rating: number;
  total_rating: number;
  ground_duel_win_rate: number | null;
  aerial_duel_win_rate: number | null;
  gk_save_regular: number;
  gk_save_hard: number;
  gk_save_penalty: number;
  gk_saves: number;
  gk_aerial_ok: number;
  gk_aerial_miss: number;
  gk_pass_ok: number;
  gk_pass_miss: number;
  gk_exit_ok: number;
  gk_exit_bad: number;
  clean_sheets: number;
  clean_sheet_points: number;
}

export interface TableauEventRow {
  event_id: string;
  match_id: string;
  match_date: string;
  opponent: string;
  match_type: string;
  player_key: string;
  squad_player_id: string;
  player_name: string;
  shirt_number: number | null;
  action_type: string;
  action_label: string;
  zone: string;
  zone_label: string;
  shot_location: string;
  shot_location_label: string;
  half: number;
  match_minute: number;
  impact_points: number;
  created_at: string;
}

export interface TableauSeasonTables {
  matches: TableauMatchRow[];
  playerSeason: TableauPlayerSeasonRow[];
  playerMatch: TableauPlayerMatchRow[];
  goalkeeperMatch: TableauGkMatchRow[];
  events: TableauEventRow[];
}

function rate(won: number, lost: number): number | null {
  const total = won + lost;
  if (total === 0) return null;
  return roundMetric(won / total);
}

function matchTypeEn(type: MatchType | undefined): string {
  return MATCH_TYPE_EN[type ?? "league"];
}

function statusEn(status: MatchStatus | undefined): string {
  return STATUS_EN[status ?? "finished"];
}

function positionOf(player: Player, squadById: Map<string, SquadPlayer>): string {
  if (player.squad_player_id) {
    const s = squadById.get(player.squad_player_id);
    if (s?.position?.trim()) return s.position.trim();
  }
  return player.position?.trim() || "";
}

function displayName(player: Player, squadById: Map<string, SquadPlayer>): string {
  if (player.squad_player_id) {
    const s = squadById.get(player.squad_player_id);
    if (s?.name) return s.name;
  }
  return player.name;
}

function shirtOf(player: Player, squadById: Map<string, SquadPlayer>): number {
  if (player.squad_player_id) {
    const s = squadById.get(player.squad_player_id);
    if (s) return s.shirt_number;
  }
  return player.shirt_number;
}

function shotLegacyCount(row: {
  shotsInBox: number;
  shotsOutBox: number;
}): number {
  return row.shotsInBox + row.shotsOutBox;
}

function shotOffOnly(row: {
  shotsOffTarget: number;
  shotsInBox: number;
  shotsOutBox: number;
}): number {
  return Math.max(0, row.shotsOffTarget - shotLegacyCount(row));
}

function matchContext(
  match: Match,
  fixtures: IfaFixture[],
  taggedGoals: number
): {
  homeAway: string;
  ifaScore: string;
  goalsFor: number;
  goalsAgainst: number | null;
} {
  const fixture = fixtureForMatch(match, fixtures);
  const ifaAgainst = concededGoalsForUs(match, fixtures);
  const ifaFor = scoredGoalsForUs(match, fixtures);
  return {
    homeAway: fixture == null ? "" : fixture.home ? "home" : "away",
    ifaScore: fixture?.score?.trim() || "",
    goalsFor: ifaFor ?? taggedGoals,
    goalsAgainst: ifaAgainst,
  };
}

function playerBucketPoints(
  matchEvents: MatchEvent[],
  playerId: string
): { attack: number; defense: number } {
  let attack = 0;
  let defense = 0;
  for (const ev of matchEvents) {
    if (ev.player_id !== playerId) continue;
    attack += scoreForEvent(ev, "attack");
    defense += scoreForEvent(ev, "defense");
  }
  return { attack, defense };
}

/** בונה טבלאות שטוחות מוכנות ל-Tableau מנתוני העונה (גרעין שחקן×משחק). */
export function buildTableauSeasonTables(input: TableauSeasonInput): TableauSeasonTables {
  const fixtures = input.fixtures ?? [];
  const squadById = new Map(input.squad.map((s) => [s.id, s]));
  const eventsByMatch = new Map<string, MatchEvent[]>();
  for (const e of input.events) {
    const list = eventsByMatch.get(e.match_id) ?? [];
    list.push(e);
    eventsByMatch.set(e.match_id, list);
  }
  const playersByMatch = new Map<string, Player[]>();
  for (const p of input.players) {
    const list = playersByMatch.get(p.match_id) ?? [];
    list.push(p);
    playersByMatch.set(p.match_id, list);
  }
  const subsByMatch = new Map<string, Substitution[]>();
  for (const s of input.substitutions) {
    const list = subsByMatch.get(s.match_id) ?? [];
    list.push(s);
    subsByMatch.set(s.match_id, list);
  }
  const matchById = new Map(input.matches.map((m) => [m.id, m]));

  const sortedMatches = [...input.matches].sort((a, b) =>
    (a.match_date || "").localeCompare(b.match_date || "")
  );

  const matches: TableauMatchRow[] = [];
  const playerMatch: TableauPlayerMatchRow[] = [];
  const goalkeeperMatch: TableauGkMatchRow[] = [];

  for (const match of sortedMatches) {
    const matchEvents = eventsByMatch.get(match.id) ?? [];
    const matchPlayers = playersByMatch.get(match.id) ?? [];
    const matchSubs = subsByMatch.get(match.id) ?? [];
    const team = computeTeamTotals(matchEvents);
    const tacklesTotal = team.tackles.def + team.tackles.mid + team.tackles.att;
    const lossesTotal = team.losses.def + team.losses.mid + team.losses.att;
    const legacyShot = team.shotsInBox + team.shotsOutBox;
    const shotOff = Math.max(0, team.shotsOffTarget - legacyShot);
    const duelsWon = team.aerialWon + team.groundWon;
    const duelsLost = team.aerialLost + team.groundLost;
    const impactScore = matchEvents.reduce((s, e) => s + scoreForEvent(e), 0);
    const ctx = matchContext(match, fixtures, team.goals);

    matches.push({
      match_id: match.id,
      match_date: match.match_date || "",
      opponent: match.opponent,
      match_type: matchTypeEn(match.match_type),
      match_type_code: match.match_type ?? "league",
      home_away: ctx.homeAway,
      team_name: match.our_team_name || "Hapoel Oranit",
      status: statusEn(match.status),
      ifa_score: ctx.ifaScore,
      goals_for: ctx.goalsFor,
      goals_against: ctx.goalsAgainst,
      goals_scored: team.goals,
      goals_conceded: ctx.goalsAgainst,
      assists: team.assists,
      key_passes: team.keyPasses,
      tackles_def: team.tackles.def,
      tackles_mid: team.tackles.mid,
      tackles_att: team.tackles.att,
      tackles_total: tacklesTotal,
      recoveries: tacklesTotal,
      ball_losses_def: team.losses.def,
      ball_losses_mid: team.losses.mid,
      ball_losses_att: team.losses.att,
      ball_losses_total: lossesTotal,
      turnovers: lossesTotal,
      shot_on: team.shotsOnTarget,
      shot_off: shotOff,
      shot_legacy: legacyShot,
      shots_total: team.shotsOnTarget + team.shotsOffTarget,
      shots_in_box: team.shotsInBox,
      shots_out_box: team.shotsOutBox,
      shots_on_target: team.shotsOnTarget,
      shots_off_target: team.shotsOffTarget,
      aerial_won: team.aerialWon,
      aerial_lost: team.aerialLost,
      ground_won: team.groundWon,
      ground_lost: team.groundLost,
      aerial_duels_won: team.aerialWon,
      aerial_duels_lost: team.aerialLost,
      ground_duels_won: team.groundWon,
      ground_duels_lost: team.groundLost,
      duels_won: duelsWon,
      duels_lost: duelsLost,
      duel_win_rate: rate(duelsWon, duelsLost),
      corners_for: team.cornersFor,
      corners_against: team.cornersAgainst,
      gk_saves: team.gkSaves,
      gk_save_regular: team.gkSaveRegular,
      gk_save_hard: team.gkSaveHard,
      gk_save_penalty: team.gkSavePenalty,
      impact_score: impactScore,
      events_total: team.eventsTotal,
    });

    const conceded = concededGoalsForUs(match, fixtures);
    const stats = computePlayerMatchStats(matchEvents, matchPlayers, {
      substitutions: matchSubs,
      match,
      concededGoals: conceded,
      squad: input.squad,
    });
    const playersById = new Map(matchPlayers.map((p) => [p.id, p]));

    for (const row of stats) {
      if (!row.playerId) continue;
      if (row.minutesPlayed <= 0 && row.actionsTotal === 0 && row.gkCleanSheets === 0) continue;
      const player = playersById.get(row.playerId);
      if (!player) continue;

      const isGk = playerIsGoalkeeper(player, input.squad);
      const pos = positionOf(player, squadById);
      const shirt = shirtOf(player, squadById);
      const key = playerKeyOf(player, input.squad);
      const name = displayName(player, squadById);
      const squadPlayerId = player.squad_player_id ?? "";
      const buckets = playerBucketPoints(matchEvents, row.playerId);
      const legacy = shotLegacyCount(row);
      const offOnly = shotOffOnly(row);
      const totalPoints = roundMetric(row.score, 1);
      const efficiency = roundMetric(row.efficiency, 2);
      const cleanSheet = row.gkCleanSheets > 0 ? 1 : 0;
      const cleanSheetPoints = row.gkCleanSheets * CLEAN_SHEET_POINTS;

      const line: TableauPlayerMatchRow = {
        match_id: match.id,
        match_date: match.match_date || "",
        opponent: match.opponent,
        match_type: matchTypeEn(match.match_type),
        match_type_code: match.match_type ?? "league",
        home_away: ctx.homeAway,
        status: statusEn(match.status),
        ifa_score: ctx.ifaScore,
        goals_for: ctx.goalsFor,
        goals_against: ctx.goalsAgainst,
        player_key: key,
        squad_player_id: squadPlayerId,
        player_name: name,
        shirt_number: shirt,
        squad_number: shirt,
        position: pos,
        position_role: isGk ? "GK" : "field",
        is_gk: isGk ? 1 : 0,
        is_starter: row.isStarter ? 1 : 0,
        starter: row.isStarter ? 1 : 0,
        minutes: row.minutesPlayed,
        minutes_label: row.minutesLabel,
        goals: row.goals,
        assists: row.assists,
        key_passes: row.keyPassesTotal,
        shot_on: row.shotsOnTarget,
        shot_off: offOnly,
        shot_legacy: legacy,
        shots_in_box: row.shotsInBox,
        shots_out_box: row.shotsOutBox,
        shots_total: row.shotsTotal,
        tackles_def: row.tackles.def,
        tackles_mid: row.tackles.mid,
        tackles_att: row.tackles.att,
        tackles_total: row.tacklesTotal,
        recoveries: row.tacklesTotal,
        ball_losses_def: row.losses.def,
        ball_losses_mid: row.losses.mid,
        ball_losses_att: row.losses.att,
        ball_losses_total: row.lossesTotal,
        turnovers: row.lossesTotal,
        aerial_won: row.aerialWon,
        aerial_lost: row.aerialLost,
        ground_won: row.groundWon,
        ground_lost: row.groundLost,
        aerial_duels_won: row.aerialWon,
        aerial_duels_lost: row.aerialLost,
        ground_duels_won: row.groundWon,
        ground_duels_lost: row.groundLost,
        total_points: totalPoints,
        attack_points: roundMetric(buckets.attack, 1),
        defense_points: roundMetric(buckets.defense, 1),
        efficiency_per_90: efficiency,
        match_rating: totalPoints,
        gk_save_regular: row.gkSaveRegular,
        gk_save_hard: row.gkSaveHard,
        gk_save_penalty: row.gkSavePenalty,
        gk_saves: row.gkSaves,
        gk_aerial_ok: row.gkAerialOk,
        gk_aerial_miss: row.gkAerialMiss,
        gk_pass_ok: row.gkPassOk,
        gk_pass_miss: row.gkPassMiss,
        gk_exit_ok: row.gkExitOk,
        gk_exit_bad: row.gkExitBad,
        clean_sheet: cleanSheet,
        clean_sheet_points: cleanSheetPoints,
      };
      playerMatch.push(line);

      if (isGk || gkCountsTotal(row) > 0 || cleanSheet) {
        goalkeeperMatch.push({
          match_id: line.match_id,
          match_date: line.match_date,
          opponent: line.opponent,
          match_type: line.match_type,
          home_away: line.home_away,
          ifa_score: line.ifa_score,
          goals_for: line.goals_for,
          goals_against: line.goals_against,
          player_key: line.player_key,
          squad_player_id: line.squad_player_id,
          player_name: line.player_name,
          shirt_number: line.shirt_number,
          is_starter: line.is_starter,
          minutes: line.minutes,
          minutes_label: line.minutes_label,
          gk_save_regular: line.gk_save_regular,
          gk_save_hard: line.gk_save_hard,
          gk_save_penalty: line.gk_save_penalty,
          gk_saves: line.gk_saves,
          gk_aerial_ok: line.gk_aerial_ok,
          gk_aerial_miss: line.gk_aerial_miss,
          gk_pass_ok: line.gk_pass_ok,
          gk_pass_miss: line.gk_pass_miss,
          gk_exit_ok: line.gk_exit_ok,
          gk_exit_bad: line.gk_exit_bad,
          clean_sheet: line.clean_sheet,
          clean_sheet_points: line.clean_sheet_points,
          total_points: line.total_points,
          efficiency_per_90: line.efficiency_per_90,
        });
      }
    }
  }

  type SeasonAcc = TableauPlayerSeasonRow & { ratingSum: number };
  const acc = new Map<string, SeasonAcc>();
  for (const row of playerMatch) {
    let entry = acc.get(row.player_key);
    if (!entry) {
      entry = {
        player_key: row.player_key,
        squad_player_id: row.squad_player_id,
        player_name: row.player_name,
        shirt_number: row.shirt_number,
        squad_number: row.squad_number,
        position: row.position,
        position_role: row.position_role,
        is_gk: row.is_gk,
        matches_played: 0,
        minutes: 0,
        goals: 0,
        assists: 0,
        key_passes: 0,
        shot_on: 0,
        shot_off: 0,
        shot_legacy: 0,
        shots_total: 0,
        tackles_def: 0,
        tackles_mid: 0,
        tackles_att: 0,
        tackles_total: 0,
        recoveries: 0,
        ball_losses_def: 0,
        ball_losses_mid: 0,
        ball_losses_att: 0,
        ball_losses_total: 0,
        turnovers: 0,
        aerial_won: 0,
        aerial_lost: 0,
        ground_won: 0,
        ground_lost: 0,
        aerial_duels_won: 0,
        aerial_duels_lost: 0,
        ground_duels_won: 0,
        ground_duels_lost: 0,
        total_points: 0,
        attack_points: 0,
        defense_points: 0,
        efficiency_per_90: 0,
        attack_efficiency_per_90: 0,
        defense_efficiency_per_90: 0,
        avg_rating: 0,
        total_rating: 0,
        ground_duel_win_rate: null,
        aerial_duel_win_rate: null,
        gk_save_regular: 0,
        gk_save_hard: 0,
        gk_save_penalty: 0,
        gk_saves: 0,
        gk_aerial_ok: 0,
        gk_aerial_miss: 0,
        gk_pass_ok: 0,
        gk_pass_miss: 0,
        gk_exit_ok: 0,
        gk_exit_bad: 0,
        clean_sheets: 0,
        clean_sheet_points: 0,
        ratingSum: 0,
      };
      acc.set(row.player_key, entry);
    }
    if (!entry.position && row.position) entry.position = row.position;
    if (!entry.squad_player_id && row.squad_player_id) entry.squad_player_id = row.squad_player_id;
    if (row.is_gk) {
      entry.is_gk = 1;
      entry.position_role = "GK";
    }
    entry.matches_played += 1;
    entry.minutes += row.minutes;
    entry.goals += row.goals;
    entry.assists += row.assists;
    entry.key_passes += row.key_passes;
    entry.shot_on += row.shot_on;
    entry.shot_off += row.shot_off;
    entry.shot_legacy += row.shot_legacy;
    entry.shots_total += row.shots_total;
    entry.tackles_def += row.tackles_def;
    entry.tackles_mid += row.tackles_mid;
    entry.tackles_att += row.tackles_att;
    entry.tackles_total += row.tackles_total;
    entry.recoveries += row.recoveries;
    entry.ball_losses_def += row.ball_losses_def;
    entry.ball_losses_mid += row.ball_losses_mid;
    entry.ball_losses_att += row.ball_losses_att;
    entry.ball_losses_total += row.ball_losses_total;
    entry.turnovers += row.turnovers;
    entry.aerial_won += row.aerial_won;
    entry.aerial_lost += row.aerial_lost;
    entry.ground_won += row.ground_won;
    entry.ground_lost += row.ground_lost;
    entry.aerial_duels_won += row.aerial_duels_won;
    entry.aerial_duels_lost += row.aerial_duels_lost;
    entry.ground_duels_won += row.ground_duels_won;
    entry.ground_duels_lost += row.ground_duels_lost;
    entry.total_points += row.total_points;
    entry.attack_points += row.attack_points;
    entry.defense_points += row.defense_points;
    entry.total_rating += row.total_points;
    entry.ratingSum += row.total_points;
    entry.gk_save_regular += row.gk_save_regular;
    entry.gk_save_hard += row.gk_save_hard;
    entry.gk_save_penalty += row.gk_save_penalty;
    entry.gk_saves += row.gk_saves;
    entry.gk_aerial_ok += row.gk_aerial_ok;
    entry.gk_aerial_miss += row.gk_aerial_miss;
    entry.gk_pass_ok += row.gk_pass_ok;
    entry.gk_pass_miss += row.gk_pass_miss;
    entry.gk_exit_ok += row.gk_exit_ok;
    entry.gk_exit_bad += row.gk_exit_bad;
    entry.clean_sheets += row.clean_sheet;
    entry.clean_sheet_points += row.clean_sheet_points;
  }

  const playerSeason = Array.from(acc.values())
    .map(({ ratingSum, ...row }) => ({
      ...row,
      total_points: roundMetric(row.total_points, 1),
      attack_points: roundMetric(row.attack_points, 1),
      defense_points: roundMetric(row.defense_points, 1),
      total_rating: roundMetric(row.total_rating, 1),
      avg_rating:
        row.matches_played > 0 ? roundMetric(ratingSum / row.matches_played, 1) : 0,
      efficiency_per_90: roundMetric(efficiencyPer90(row.total_points, row.minutes), 2),
      attack_efficiency_per_90: roundMetric(
        efficiencyPer90(row.attack_points, row.minutes),
        2
      ),
      defense_efficiency_per_90: roundMetric(
        efficiencyPer90(row.defense_points, row.minutes),
        2
      ),
      ground_duel_win_rate: rate(row.ground_won, row.ground_lost),
      aerial_duel_win_rate: rate(row.aerial_won, row.aerial_lost),
    }))
    .sort(
      (a, b) =>
        b.total_points - a.total_points ||
        (a.shirt_number ?? 999) - (b.shirt_number ?? 999)
    );

  const events: TableauEventRow[] = [...input.events]
    .sort(
      (a, b) =>
        (matchById.get(a.match_id)?.match_date || "").localeCompare(
          matchById.get(b.match_id)?.match_date || ""
        ) ||
        a.match_id.localeCompare(b.match_id) ||
        a.half - b.half ||
        a.match_minute - b.match_minute ||
        a.created_at.localeCompare(b.created_at)
    )
    .map((ev) => {
      const match = matchById.get(ev.match_id);
      const matchPlayers = playersByMatch.get(ev.match_id) ?? [];
      const player = ev.player_id
        ? matchPlayers.find((p) => p.id === ev.player_id) ?? null
        : null;
      return {
        event_id: ev.id,
        match_id: ev.match_id,
        match_date: match?.match_date || "",
        opponent: match?.opponent || "",
        match_type: matchTypeEn(match?.match_type),
        player_key: player ? playerKeyOf(player, input.squad) : "",
        squad_player_id: player?.squad_player_id ?? "",
        player_name: player ? displayName(player, squadById) : "",
        shirt_number: player ? shirtOf(player, squadById) : null,
        action_type: ev.action_type,
        action_label: ACTION_LABELS[ev.action_type] ?? ev.action_type,
        zone: ev.zone ?? "",
        zone_label: ev.zone ? ZONE_LABELS[ev.zone] : "",
        shot_location: ev.shot_location ?? "",
        shot_location_label: ev.shot_location ? SHOT_LABELS[ev.shot_location] : "",
        half: ev.half,
        match_minute: ev.match_minute,
        impact_points: scoreForEvent(ev),
        created_at: ev.created_at,
      };
    });

  return { matches, playerSeason, playerMatch, goalkeeperMatch, events };
}

function sheetFromRecords<T extends object>(
  name: string,
  headers: (keyof T & string)[],
  rows: T[]
) {
  return {
    name,
    rows: [
      headers,
      ...rows.map((row) => headers.map((h) => row[h] as XlsxCell)),
    ],
  };
}

const MATCH_HEADERS: (keyof TableauMatchRow)[] = [
  "match_id",
  "match_date",
  "opponent",
  "match_type",
  "match_type_code",
  "home_away",
  "team_name",
  "status",
  "ifa_score",
  "goals_for",
  "goals_against",
  "goals_scored",
  "goals_conceded",
  "assists",
  "key_passes",
  "tackles_def",
  "tackles_mid",
  "tackles_att",
  "tackles_total",
  "recoveries",
  "ball_losses_def",
  "ball_losses_mid",
  "ball_losses_att",
  "ball_losses_total",
  "turnovers",
  "shot_on",
  "shot_off",
  "shot_legacy",
  "shots_total",
  "shots_in_box",
  "shots_out_box",
  "shots_on_target",
  "shots_off_target",
  "aerial_won",
  "aerial_lost",
  "ground_won",
  "ground_lost",
  "aerial_duels_won",
  "aerial_duels_lost",
  "ground_duels_won",
  "ground_duels_lost",
  "duels_won",
  "duels_lost",
  "duel_win_rate",
  "corners_for",
  "corners_against",
  "gk_saves",
  "gk_save_regular",
  "gk_save_hard",
  "gk_save_penalty",
  "impact_score",
  "events_total",
];

const PLAYER_SEASON_HEADERS: (keyof TableauPlayerSeasonRow)[] = [
  "player_key",
  "squad_player_id",
  "player_name",
  "shirt_number",
  "squad_number",
  "position",
  "position_role",
  "is_gk",
  "matches_played",
  "minutes",
  "goals",
  "assists",
  "key_passes",
  "shot_on",
  "shot_off",
  "shot_legacy",
  "shots_total",
  "tackles_def",
  "tackles_mid",
  "tackles_att",
  "tackles_total",
  "recoveries",
  "ball_losses_def",
  "ball_losses_mid",
  "ball_losses_att",
  "ball_losses_total",
  "turnovers",
  "aerial_won",
  "aerial_lost",
  "ground_won",
  "ground_lost",
  "aerial_duels_won",
  "aerial_duels_lost",
  "ground_duels_won",
  "ground_duels_lost",
  "total_points",
  "attack_points",
  "defense_points",
  "efficiency_per_90",
  "attack_efficiency_per_90",
  "defense_efficiency_per_90",
  "avg_rating",
  "total_rating",
  "ground_duel_win_rate",
  "aerial_duel_win_rate",
  "gk_save_regular",
  "gk_save_hard",
  "gk_save_penalty",
  "gk_saves",
  "gk_aerial_ok",
  "gk_aerial_miss",
  "gk_pass_ok",
  "gk_pass_miss",
  "gk_exit_ok",
  "gk_exit_bad",
  "clean_sheets",
  "clean_sheet_points",
];

const PLAYER_MATCH_HEADERS: (keyof TableauPlayerMatchRow)[] = [
  "match_id",
  "match_date",
  "opponent",
  "match_type",
  "match_type_code",
  "home_away",
  "status",
  "ifa_score",
  "goals_for",
  "goals_against",
  "player_key",
  "squad_player_id",
  "player_name",
  "shirt_number",
  "squad_number",
  "position",
  "position_role",
  "is_gk",
  "is_starter",
  "starter",
  "minutes",
  "minutes_label",
  "goals",
  "assists",
  "key_passes",
  "shot_on",
  "shot_off",
  "shot_legacy",
  "shots_in_box",
  "shots_out_box",
  "shots_total",
  "tackles_def",
  "tackles_mid",
  "tackles_att",
  "tackles_total",
  "recoveries",
  "ball_losses_def",
  "ball_losses_mid",
  "ball_losses_att",
  "ball_losses_total",
  "turnovers",
  "aerial_won",
  "aerial_lost",
  "ground_won",
  "ground_lost",
  "aerial_duels_won",
  "aerial_duels_lost",
  "ground_duels_won",
  "ground_duels_lost",
  "total_points",
  "attack_points",
  "defense_points",
  "efficiency_per_90",
  "match_rating",
  "gk_save_regular",
  "gk_save_hard",
  "gk_save_penalty",
  "gk_saves",
  "gk_aerial_ok",
  "gk_aerial_miss",
  "gk_pass_ok",
  "gk_pass_miss",
  "gk_exit_ok",
  "gk_exit_bad",
  "clean_sheet",
  "clean_sheet_points",
];

const GK_MATCH_HEADERS: (keyof TableauGkMatchRow)[] = [
  "match_id",
  "match_date",
  "opponent",
  "match_type",
  "home_away",
  "ifa_score",
  "goals_for",
  "goals_against",
  "player_key",
  "squad_player_id",
  "player_name",
  "shirt_number",
  "is_starter",
  "minutes",
  "minutes_label",
  "gk_save_regular",
  "gk_save_hard",
  "gk_save_penalty",
  "gk_saves",
  "gk_aerial_ok",
  "gk_aerial_miss",
  "gk_pass_ok",
  "gk_pass_miss",
  "gk_exit_ok",
  "gk_exit_bad",
  "clean_sheet",
  "clean_sheet_points",
  "total_points",
  "efficiency_per_90",
];

const EVENT_HEADERS: (keyof TableauEventRow)[] = [
  "event_id",
  "match_id",
  "match_date",
  "opponent",
  "match_type",
  "player_key",
  "squad_player_id",
  "player_name",
  "shirt_number",
  "action_type",
  "action_label",
  "zone",
  "zone_label",
  "shot_location",
  "shot_location_label",
  "half",
  "match_minute",
  "impact_points",
  "created_at",
];

const DICTIONARY_ROWS: XlsxCell[][] = [
  ["sheet", "column", "type", "description"],
  ["משחקים", "match_id", "string", "Join key across sheets"],
  ["משחקים", "home_away", "home|away|blank", "From IFA fixture when linked"],
  ["משחקים", "ifa_score", "string", "Official IFA score home-away"],
  ["משחקים", "goals_for", "number", "IFA goals for us, else tagged goals"],
  ["משחקים", "goals_against", "number|null", "IFA goals against us"],
  ["משחקים", "goals_scored", "number", "Tagged goals from scout events"],
  ["משחקים", "tackles_* / ball_losses_*", "number", "Zone splits def/mid/att + totals"],
  ["משחקים", "shot_on / shot_off / shot_legacy", "number", "New shot split + historical shot"],
  ["פירוט משחק-שחקן", "player_key + match_id", "keys", "Primary grain: one row per player × match"],
  ["פירוט משחק-שחקן", "position_role", "GK|field", "Goalkeeper vs outfield"],
  ["פירוט משחק-שחקן", "total_points", "number", "Impact score (new weights) incl. clean sheet"],
  ["פירוט משחק-שחקן", "attack_points / defense_points", "number", "Bucketed impact"],
  ["פירוט משחק-שחקן", "efficiency_per_90", "number", "total_points × 90 / minutes"],
  ["פירוט משחק-שחקן", "clean_sheet", "0/1", "1 if GK awarded clean sheet (+5 pts)"],
  ["שוערים-משחק", "player_key + match_id", "keys", "GK-only player×match rows"],
  ["סיכום עונתי לשחקן", "player_key", "string", "Season rollup of player×match"],
  ["אירועים", "event_id", "string", "Event-level grain (~all tagged actions)"],
  ["אירועים", "impact_points", "number", "Weight of this single action"],
];

export function buildTableauWorkbookBytes(tables: TableauSeasonTables): Uint8Array {
  return buildXlsx([
    sheetFromRecords("משחקים", MATCH_HEADERS, tables.matches),
    sheetFromRecords("סיכום עונתי לשחקן", PLAYER_SEASON_HEADERS, tables.playerSeason),
    sheetFromRecords("פירוט משחק-שחקן", PLAYER_MATCH_HEADERS, tables.playerMatch),
    sheetFromRecords("שוערים-משחק", GK_MATCH_HEADERS, tables.goalkeeperMatch),
    sheetFromRecords("אירועים", EVENT_HEADERS, tables.events),
    { name: "Dictionary", rows: DICTIONARY_ROWS },
  ]);
}

export function downloadTableauSeasonWorkbook(input: TableauSeasonInput) {
  const tables = buildTableauSeasonTables(input);
  const bytes = buildTableauWorkbookBytes(tables);
  const stamp = new Date().toISOString().slice(0, 10);
  downloadXlsx(`Hapoel_Oranit_Season_Tableau_${stamp}.xlsx`, bytes);
}
