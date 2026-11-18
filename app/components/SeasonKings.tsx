"use client";

import { useEffect, useMemo, useState } from "react";
import { loadSeasonBundle } from "@/lib/db";
import { computeSeasonImpact, computeSeasonMinutesByKey, efficiencyPer90 } from "@/lib/impactScore";
import { matchIdsForTypes, OFFICIAL_MATCH_TYPES } from "@/lib/matchFilter";
import { seasonKingLeaders, toKingPlayer, type KingLeader, type KingPlayer } from "@/lib/seasonKings";
import { isSupabaseConfigured } from "@/lib/supabaseClient";
import { filterFieldSeasonRows } from "@/lib/gk";

function formatValue(leader: KingLeader): string {
  if (leader.id === "outstanding" || leader.id === "attack" || leader.id === "defense") {
    const n = leader.value;
    return `${n > 0 ? "+" : ""}${n.toFixed(1)}`;
  }
  if (leader.id === "minutes") return `${Math.round(leader.value)}`;
  return String(leader.value);
}

export function SeasonKingsBoard() {
  const [leaders, setLeaders] = useState<KingLeader[] | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLeaders([]);
      return;
    }
    void loadSeasonBundle()
      .then((bundle) => {
        const allowed = matchIdsForTypes(bundle.matches, OFFICIAL_MATCH_TYPES);
        const matches = allowed ? bundle.matches.filter((m) => allowed.has(m.id)) : bundle.matches;
        const events = allowed ? bundle.events.filter((e) => allowed.has(e.match_id)) : bundle.events;
        const players = allowed ? bundle.players.filter((p) => allowed.has(p.match_id)) : bundle.players;
        const subs = allowed
          ? bundle.substitutions.filter((s) => allowed.has(s.match_id))
          : bundle.substitutions;
        const rows = filterFieldSeasonRows(
          computeSeasonImpact(events, players, bundle.squad, bundle.players, {
            substitutions: subs,
            matches,
            fixtures: bundle.fixtures,
          }),
          bundle.squad,
          bundle.players
        );
        const minutesByKey = computeSeasonMinutesByKey(players, subs, matches, events, bundle.squad);
        const kings: KingPlayer[] = rows.map((row) => {
          const minutes = minutesByKey.get(row.key) ?? 0;
          return toKingPlayer({
            ...row,
            minutes,
            efficiency: efficiencyPer90(row.score, minutes),
            attackEfficiency: efficiencyPer90(row.attackScore, minutes),
            defenseEfficiency: efficiencyPer90(row.defenseScore, minutes),
          });
        });
        setLeaders(seasonKingLeaders(kings));
      })
      .catch(() => setLeaders([]));
  }, []);

  const items = useMemo(() => leaders ?? [], [leaders]);
  if (leaders === null || items.length === 0) return null;

  const outstanding = items.filter(
    (l) => l.id === "outstanding" || l.id === "attack" || l.id === "defense"
  );
  const rest = items.filter(
    (l) => l.id !== "outstanding" && l.id !== "attack" && l.id !== "defense"
  );

  return (
    <section className="mb-4">
      {outstanding.length > 0 && (
        <>
          <p className="label mb-2">מצטייני העונה</p>
          <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {outstanding.map((leader) => (
              <article key={leader.id} className="king-card is-king">
                <p className="king-title">{leader.title}</p>
                <p className="king-place">{leader.label}</p>
                <p className="king-value">
                  {formatValue(leader)} <span>{leader.unit}</span>
                </p>
                {leader.detail && <p className="mt-1 text-[11px] text-[var(--muted-2)]">{leader.detail}</p>}
              </article>
            ))}
          </div>
        </>
      )}
      {rest.length > 0 && (
        <>
          <p className="label mb-2">כתרי העונה</p>
          <div className="grid grid-cols-2 gap-2">
            {rest.map((leader) => (
              <article key={leader.id} className="king-card is-king">
                <p className="king-title">{leader.title}</p>
                <p className="king-place">{leader.label}</p>
                <p className="king-value">
                  {formatValue(leader)} <span>{leader.unit}</span>
                </p>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
