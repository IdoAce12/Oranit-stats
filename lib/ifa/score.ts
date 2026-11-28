import { ifaMatchKey, namesMatch, type IfaFixture } from "./parse";
import type { Match } from "../types";

/** תוצאת התאחדות היא בית–חוץ, כמו עמודת "משחק": בית - חוץ. */

export interface ParsedIfaScore {
  home: number;
  away: number;
}

export interface HomeAwaySides {
  homeName: string;
  awayName: string;
  homeIsUs: boolean;
  awayIsUs: boolean;
  homeGoals: number | null;
  awayGoals: number | null;
}

export function parseIfaScore(score: string | null | undefined): ParsedIfaScore | null {
  if (!score) return null;
  const m = score.trim().match(/^(\d+)\s*[-:–]\s*(\d+)$/);
  if (!m) return null;
  return { home: Number(m[1]), away: Number(m[2]) };
}

const OUR_LABEL = "אורנית";

/**
 * קבוצת הבית + שערי הבית מול קבוצת החוץ + שערי החוץ.
 * לא מחליפים מספרים לפי מי אורנית — כל צד נשאר עם הקבוצה שלו.
 */
export function homeAwaySides(
  event: { opponent: string; home: boolean | null; score: string | null },
  ourName = OUR_LABEL
): HomeAwaySides {
  const weAreHome = event.home !== false;
  const parsed = parseIfaScore(event.score);
  return {
    homeName: weAreHome ? ourName : event.opponent,
    awayName: weAreHome ? event.opponent : ourName,
    homeIsUs: weAreHome,
    awayIsUs: !weAreHome,
    homeGoals: parsed ? parsed.home : null,
    awayGoals: parsed ? parsed.away : null,
  };
}

export function fixtureForMatch(match: Match, fixtures: IfaFixture[]): IfaFixture | null {
  const key = match.ifa_key?.trim();
  if (key) {
    const byKey = fixtures.find((f) => ifaMatchKey(f.date, f.opponent) === key);
    if (byKey) return byKey;
  }
  return (
    fixtures.find((f) => f.date === match.match_date && namesMatch(f.opponent, match.opponent)) ??
    null
  );
}

function sidesForMatch(match: Match, fixtures: IfaFixture[]) {
  const fixture = fixtureForMatch(match, fixtures);
  if (!fixture) return null;
  return {
    fixture,
    sides: homeAwaySides({
      opponent: fixture.opponent,
      home: fixture.home,
      score: fixture.score,
    }),
  };
}

/**
 * כמה ספגנו לפי תוצאת ההתאחדות. null = אין תוצאה, לא מנחשים.
 * שער נקי רק כשהערך הוא 0.
 */
export function concededGoalsForUs(match: Match, fixtures: IfaFixture[]): number | null {
  const hit = sidesForMatch(match, fixtures);
  if (!hit) return null;
  if (hit.sides.homeIsUs) return hit.sides.awayGoals;
  if (hit.sides.awayIsUs) return hit.sides.homeGoals;
  return null;
}

/** כמה הבקענו לפי תוצאת ההתאחדות. null = אין תוצאה. */
export function scoredGoalsForUs(match: Match, fixtures: IfaFixture[]): number | null {
  const hit = sidesForMatch(match, fixtures);
  if (!hit) return null;
  if (hit.sides.homeIsUs) return hit.sides.homeGoals;
  if (hit.sides.awayIsUs) return hit.sides.awayGoals;
  return null;
}
