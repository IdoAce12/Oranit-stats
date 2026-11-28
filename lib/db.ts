import { getSupabase } from "./supabaseClient";
import { matchIfaKey, type IfaFixture, type IfaStandingRow } from "./ifa/parse";
import { paginateAllRows, type PageRun } from "./paginateAllRows";
import { capInsaneMinute } from "./playingMinutes";
import { parseTrainings, type Training } from "./trainings";
import { Half, Match, MatchEvent, MatchType, Player, SquadPlayer, Substitution } from "./types";

export class SupabaseNotConfiguredError extends Error {
  constructor() {
    super(
      "Supabase לא מוגדר. הגדר NEXT_PUBLIC_SUPABASE_URL ו-NEXT_PUBLIC_SUPABASE_ANON_KEY בקובץ .env.local"
    );
    this.name = "SupabaseNotConfiguredError";
  }
}

function requireClient() {
  const client = getSupabase();
  if (!client) throw new SupabaseNotConfiguredError();
  return client;
}

const PAGE_SIZE = 1000;
/** כמה עמודי range למשוך במקביל אחרי העמוד הראשון — מקצר טעינת עונה עם אלפי אירועים. */
const FETCH_CONCURRENCY = 4;

/** דד-ליין ל־loadSeasonBundle במסכי נתונים — מספיק ל־4k+ אירועים ברשת איטית. */
export const SEASON_BUNDLE_TIMEOUT_MS = 45000;

async function fetchAllRows<T>(run: PageRun<T>): Promise<T[]> {
  return paginateAllRows(run, PAGE_SIZE, FETCH_CONCURRENCY);
}

// ---------------- סגל קבוע ----------------

export async function listSquad(): Promise<SquadPlayer[]> {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from("squad_players")
    .select("*")
    .order("shirt_number", { ascending: true });
  if (error) throw error;
  return (data ?? []) as SquadPlayer[];
}

export async function addSquadPlayer(input: {
  shirt_number: number;
  name: string;
  position?: string | null;
}): Promise<SquadPlayer> {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from("squad_players")
    .insert({
      shirt_number: input.shirt_number,
      name: input.name,
      position: input.position ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  return data as SquadPlayer;
}

export async function updateSquadPlayer(
  id: string,
  patch: Partial<Pick<SquadPlayer, "shirt_number" | "name" | "position" | "active">>
): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase.from("squad_players").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deleteSquadPlayer(id: string): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase.from("squad_players").delete().eq("id", id);
  if (error) throw error;
}

// ---------------- משחקים ----------------

export async function listMatches(): Promise<Match[]> {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from("matches")
    .select("*")
    .order("match_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Match[];
}

export async function getMatch(id: string): Promise<Match | null> {
  const supabase = requireClient();
  const { data, error } = await supabase.from("matches").select("*").eq("id", id).single();
  if (error) return null;
  return data as Match;
}

export async function createMatch(input: {
  opponent: string;
  match_date: string;
  our_team_name: string;
  match_type?: MatchType;
  status?: Match["status"];
  kickoff_at?: string | null;
  ifa_key?: string | null;
  notes?: string;
  formation_id?: string | null;
}): Promise<Match> {
  const supabase = requireClient();
  const row: Record<string, unknown> = {
    opponent: input.opponent,
    match_date: input.match_date,
    our_team_name: input.our_team_name,
    match_type: input.match_type ?? "league",
    status: input.status ?? "live",
    kickoff_at: input.kickoff_at ?? null,
  };
  if (input.ifa_key != null) row.ifa_key = input.ifa_key;
  if (input.notes != null) row.notes = input.notes;
  if (input.formation_id != null) row.formation_id = input.formation_id;
  const { data, error } = await supabase.from("matches").insert(row).select().single();
  if (error) {
    if (input.formation_id != null && /formation_id/i.test(error.message)) {
      delete row.formation_id;
      const retry = await supabase.from("matches").insert(row).select().single();
      if (retry.error) throw retry.error;
      return retry.data as Match;
    }
    throw error;
  }
  return data as Match;
}

export async function updateMatch(
  id: string,
  patch: {
    opponent?: string;
    match_date?: string;
    kickoff_at?: string | null;
    ifa_key?: string | null;
    notes?: string;
    formation_id?: string | null;
  }
): Promise<void> {
  const supabase = requireClient();
  const payload: Record<string, unknown> = {};
  if (patch.opponent !== undefined) payload.opponent = patch.opponent;
  if (patch.match_date !== undefined) payload.match_date = patch.match_date;
  if (patch.kickoff_at !== undefined) payload.kickoff_at = patch.kickoff_at;
  if (patch.ifa_key !== undefined) payload.ifa_key = patch.ifa_key;
  if (patch.notes !== undefined) payload.notes = patch.notes;
  if (patch.formation_id !== undefined) payload.formation_id = patch.formation_id;
  if (Object.keys(payload).length === 0) return;
  const { error } = await supabase.from("matches").update(payload).eq("id", id);
  if (error) throw error;
}

export interface IfaCacheRow {
  id: string;
  standings: IfaStandingRow[];
  fixtures: IfaFixture[];
  fetched_at: string;
}

export async function getIfaCache(): Promise<IfaCacheRow | null> {
  const supabase = requireClient();
  const { data, error } = await supabase.from("ifa_cache").select("*").eq("id", "current").maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return data as IfaCacheRow;
}

export async function saveIfaCache(input: {
  standings: IfaStandingRow[];
  fixtures: IfaFixture[];
  fetched_at?: string;
}): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase.from("ifa_cache").upsert({
    id: "current",
    standings: input.standings,
    fixtures: input.fixtures,
    fetched_at: input.fetched_at ?? new Date().toISOString(),
  });
  if (error) throw error;
}

export async function markIfaRefreshRequested(): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase.from("ifa_cache").upsert({
    id: "refresh",
    standings: [],
    fixtures: [],
    fetched_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function getIfaRefreshRequestedAt(): Promise<string | null> {
  const supabase = requireClient();
  const { data, error } = await supabase.from("ifa_cache").select("fetched_at").eq("id", "refresh").maybeSingle();
  if (error) throw error;
  return (data?.fetched_at as string | undefined) ?? null;
}

const IFA_DISMISSED_ID = "dismissed";

function parseDismissedKeys(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((x): x is string => typeof x === "string" && x.trim().length > 0))];
}

/** משחקי התאחדות שנמחקו ידנית — לא חוזרים בסנכרון. */
export async function listDismissedIfaKeys(): Promise<string[]> {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from("ifa_cache")
    .select("fixtures")
    .eq("id", IFA_DISMISSED_ID)
    .maybeSingle();
  if (error) throw error;
  return parseDismissedKeys(data?.fixtures);
}

export async function addDismissedIfaKey(key: string): Promise<void> {
  const k = key.trim();
  if (!k) return;
  const existing = await listDismissedIfaKeys();
  if (existing.includes(k)) return;
  const supabase = requireClient();
  const { error } = await supabase.from("ifa_cache").upsert({
    id: IFA_DISMISSED_ID,
    standings: [],
    fixtures: [...existing, k],
    fetched_at: new Date().toISOString(),
  });
  if (error) throw error;
}

const IFA_TRAININGS_ID = "trainings";

export async function listTrainings(): Promise<Training[]> {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from("ifa_cache")
    .select("fixtures")
    .eq("id", IFA_TRAININGS_ID)
    .maybeSingle();
  if (error) throw error;
  return parseTrainings(data?.fixtures);
}

export async function saveTrainings(rows: Training[]): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase.from("ifa_cache").upsert({
    id: IFA_TRAININGS_ID,
    standings: [],
    fixtures: parseTrainings(rows),
    fetched_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function upsertTraining(row: Training): Promise<Training[]> {
  const list = await listTrainings();
  const next = parseTrainings([...list.filter((t) => t.id !== row.id), row]);
  await saveTrainings(next);
  return next;
}

export async function deleteTraining(id: string): Promise<Training[]> {
  const next = (await listTrainings()).filter((t) => t.id !== id);
  await saveTrainings(next);
  return next;
}

export async function startMatch(id: string): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase.from("matches").update({ status: "live" }).eq("id", id);
  if (error) throw error;
}

export async function deleteMatch(id: string, opts: { dismiss?: boolean } = {}): Promise<void> {
  const supabase = requireClient();
  const match = await getMatch(id);
  if (opts.dismiss !== false && match?.status === "scheduled") {
    try {
      await addDismissedIfaKey(matchIfaKey(match));
    } catch {
      /* בלי טבלת ifa_cache עדיין מוחקים */
    }
  }
  const { error } = await supabase.from("matches").delete().eq("id", id);
  if (error) throw error;
}

export async function finishMatch(
  id: string,
  finals?: { half: Half; minute: number }
): Promise<void> {
  const supabase = requireClient();
  const patch: Record<string, unknown> = {
    status: "finished",
    ended_at: new Date().toISOString(),
  };
  if (finals) {
    patch.final_half = finals.half;
    patch.final_minute = capInsaneMinute(finals.minute);
  }
  const { error } = await supabase.from("matches").update(patch).eq("id", id);
  if (error) throw error;
}

export async function reopenMatch(id: string): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase
    .from("matches")
    .update({ status: "live", ended_at: null })
    .eq("id", id);
  if (error) throw error;
}

export async function updateMatchNotes(id: string, notes: string): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase.from("matches").update({ notes }).eq("id", id);
  if (error) throw error;
}

// ---------------- שחקנים במשחק ----------------

export async function getPlayers(matchId: string): Promise<Player[]> {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from("players")
    .select("*")
    .eq("match_id", matchId)
    .order("shirt_number", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Player[];
}

export async function addPlayers(
  matchId: string,
  players: {
    squad_player_id?: string | null;
    shirt_number: number;
    name: string;
    position?: string | null;
    is_starter?: boolean;
    on_pitch?: boolean;
    lineup_slot?: number | null;
  }[]
): Promise<Player[]> {
  const supabase = requireClient();
  const rows = players.map((p) => {
    const starter = p.is_starter ?? true;
    return {
      match_id: matchId,
      squad_player_id: p.squad_player_id ?? null,
      shirt_number: p.shirt_number,
      name: p.name,
      position: p.position ?? null,
      is_starter: starter,
      on_pitch: p.on_pitch ?? starter,
      lineup_slot: p.lineup_slot ?? null,
    };
  });
  const { data, error } = await supabase.from("players").insert(rows).select();
  if (error) throw error;
  return (data ?? []) as Player[];
}

export async function updatePlayerStarter(id: string, is_starter: boolean): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase
    .from("players")
    .update({ is_starter, on_pitch: is_starter })
    .eq("id", id);
  if (error) throw error;
}

export async function setPlayersLineup(
  updates: { id: string; is_starter: boolean; on_pitch: boolean; lineup_slot?: number | null }[]
): Promise<void> {
  const supabase = requireClient();
  for (const u of updates) {
    const patch: Record<string, unknown> = {
      is_starter: u.is_starter,
      on_pitch: u.on_pitch,
    };
    if (u.lineup_slot !== undefined) patch.lineup_slot = u.lineup_slot;
    const { error } = await supabase.from("players").update(patch).eq("id", u.id);
    if (error) throw error;
  }
}

export async function updatePlayerSlots(
  updates: { id: string; lineup_slot: number | null; on_pitch?: boolean }[]
): Promise<void> {
  const supabase = requireClient();
  for (const u of updates) {
    const patch: Record<string, unknown> = { lineup_slot: u.lineup_slot };
    if (u.on_pitch !== undefined) patch.on_pitch = u.on_pitch;
    const { error } = await supabase.from("players").update(patch).eq("id", u.id);
    if (error) throw error;
  }
}

// ---------------- חילופים ----------------

export async function getSubstitutions(matchId: string): Promise<Substitution[]> {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from("substitutions")
    .select("*")
    .eq("match_id", matchId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Substitution[];
}

export async function recordSubstitution(input: {
  match_id: string;
  player_out_id: string;
  player_in_id: string;
  half: Half;
  match_minute: number;
  lineup_slot?: number | null;
}): Promise<Substitution> {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from("substitutions")
    .insert({
      match_id: input.match_id,
      player_out_id: input.player_out_id,
      player_in_id: input.player_in_id,
      half: input.half,
      match_minute: input.match_minute,
    })
    .select()
    .single();
  if (error) throw error;

  let slot = input.lineup_slot;
  if (slot === undefined) {
    const { data: outRow } = await supabase
      .from("players")
      .select("lineup_slot")
      .eq("id", input.player_out_id)
      .single();
    slot = (outRow as { lineup_slot?: number | null } | null)?.lineup_slot ?? null;
  }

  const [outRes, inRes] = await Promise.all([
    supabase
      .from("players")
      .update({ on_pitch: false, lineup_slot: null })
      .eq("id", input.player_out_id),
    supabase
      .from("players")
      .update({ on_pitch: true, lineup_slot: slot ?? null })
      .eq("id", input.player_in_id),
  ]);
  if (outRes.error) throw outRes.error;
  if (inRes.error) throw inRes.error;

  return data as Substitution;
}

export async function deleteSubstitution(sub: Substitution): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase.from("substitutions").delete().eq("id", sub.id);
  if (error) throw error;
  const { data: inRow } = await supabase
    .from("players")
    .select("lineup_slot")
    .eq("id", sub.player_in_id)
    .single();
  const slot = (inRow as { lineup_slot?: number | null } | null)?.lineup_slot ?? null;
  await Promise.all([
    supabase.from("players").update({ on_pitch: true, lineup_slot: slot }).eq("id", sub.player_out_id),
    supabase.from("players").update({ on_pitch: false, lineup_slot: null }).eq("id", sub.player_in_id),
  ]);
}

// ---------------- אירועים ----------------

export async function getEvents(matchId: string): Promise<MatchEvent[]> {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("match_id", matchId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as MatchEvent[];
}

export async function updateEventPlayer(id: string, playerId: string | null): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase.from("events").update({ player_id: playerId }).eq("id", id);
  if (error) throw error;
}

// ---------------- נתונים עונתיים (כל המשחקים) ----------------

export async function getAllPlayers(): Promise<Player[]> {
  const supabase = requireClient();
  return fetchAllRows((from, to) =>
    supabase
      .from("players")
      .select("id,match_id,squad_player_id,shirt_number,name,position")
      .order("id", { ascending: true })
      .range(from, to)
  );
}

export async function getAllEvents(): Promise<MatchEvent[]> {
  const supabase = requireClient();
  return fetchAllRows((from, to) =>
    supabase
      .from("events")
      .select("id,match_id,player_id,action_type,zone,shot_location,half,match_minute,created_at")
      .order("id", { ascending: true })
      .range(from, to)
  );
}

/** טעינה מרוכזת לטבלה עונתית — עמודות מינימליות בלבד */
export async function loadSeasonBundle(): Promise<{
  events: MatchEvent[];
  players: Player[];
  squad: SquadPlayer[];
  matches: Match[];
  substitutions: Substitution[];
  matchesCount: number;
  fixtures: IfaFixture[];
}> {
  const supabase = requireClient();
  const [events, players, sqRes, mRes, substitutions, cache] = await Promise.all([
    fetchAllRows<MatchEvent>((from, to) =>
      supabase
        .from("events")
        .select("id,match_id,player_id,action_type,zone,shot_location,half,match_minute,created_at")
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllRows<Player>((from, to) =>
      supabase
        .from("players")
        .select("id,match_id,squad_player_id,shirt_number,name,position,is_starter,on_pitch,lineup_slot")
        .order("id", { ascending: true })
        .range(from, to)
    ),
    supabase
      .from("squad_players")
      .select("id,shirt_number,name,position,active,created_at")
      .order("shirt_number", { ascending: true }),
    supabase
      .from("matches")
      .select("id,opponent,match_date,our_team_name,status,match_type,kickoff_at,ifa_key,ended_at,created_at,notes,final_half,final_minute")
      .order("match_date", { ascending: false })
      .limit(2000),
    fetchAllRows<Substitution>((from, to) =>
      supabase
        .from("substitutions")
        .select("id,match_id,player_out_id,player_in_id,half,match_minute,created_at")
        .order("id", { ascending: true })
        .range(from, to)
    ).catch(() => [] as Substitution[]),
    // רק fixtures — בלי standings כבדים; לא חוסם את הטעינה אם נכשל
    Promise.resolve(
      supabase.from("ifa_cache").select("fixtures").eq("id", "current").maybeSingle()
    )
      .then((res) => {
        if (res.error) return [] as IfaFixture[];
        return ((res.data as { fixtures?: IfaFixture[] } | null)?.fixtures ?? []) as IfaFixture[];
      })
      .catch(() => [] as IfaFixture[]),
  ]);
  if (sqRes.error) throw new Error(sqRes.error.message);
  if (mRes.error) throw new Error(mRes.error.message);
  const matches = (mRes.data ?? []) as Match[];
  return {
    events,
    players,
    squad: (sqRes.data ?? []) as SquadPlayer[],
    matches,
    substitutions,
    matchesCount: matches.length,
    fixtures: cache,
  };
}
