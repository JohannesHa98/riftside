/** Wrapped: the year on the Rift, as a handful of headlines. */

import { desc, eq, sql } from "drizzle-orm";

import { db } from "../index";
import { matchBans, matchPlayers, matches, players } from "../schema";

import { MIN_RANKED_GAMES } from "./ladder";

/**
 * The group plays in the evening in Sweden, so a year and a night are both
 * taken in Stockholm time — and a night runs until six in the morning, so a
 * game that starts after midnight still belongs to the evening it was part of.
 */
const TIME_ZONE = "Europe/Stockholm";
const NIGHT_ENDS_HOURS = 6;

export interface WrappedChampion {
  championId: number;
  games: number;
  wins: number;
  decided: number;
}

export interface Wrapped {
  year: number;
  games: number;
  /** Everyone on the roster who played at least once this year. */
  players: number;
  totalSeconds: number;
  longestSeconds: number | null;
  /** The evening with the most games, already worded for display. */
  bigNight: { label: string; games: number } | null;
  /** Who turned up most, and who came closest. */
  everPresent: Array<{ name: string; games: number }>;
  championOfYear: WrappedChampion | null;
  /** Different champions picked across the whole group. */
  championsPlayed: number;
  mostBanned: { championId: number; bans: number } | null;
  kills: number;
  biggestGame: {
    name: string;
    kills: number;
    deaths: number;
    assists: number;
    championId: number | null;
  } | null;
  multikills: { pentas: number; quadras: number; pentaNames: string[] };
  duo: { names: [string, string]; wins: number; games: number } | null;
  /** The biggest share of someone's games on a single champion. */
  oneTrick: { name: string; championId: number; games: number; of: number } | null;
  feeder: { name: string; deaths: number; championId: number | null } | null;
  sides: { blue: number; red: number };
  /** The best win rate on a champion, over the ladder's minimum of games. */
  bestChampion: WrappedChampion | null;
  /**
   * A champion to put behind each slide that has no champion of its own,
   * each picked from the games that slide is about.
   */
  art: {
    intro: number | null;
    time: number | null;
    night: number | null;
    present: number | null;
    kills: number | null;
    multikills: number | null;
    duo: number | null;
    sides: number | null;
    outro: number | null;
  };
}

function yearIn(date: Date): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, year: "numeric" }).format(date),
  );
}

/**
 * The year shown is the year of the latest game, not the calendar: it
 * reads the same whichever day the page is opened, and needs no clock.
 */
export async function wrapped(): Promise<Wrapped | null> {
  const [latest] = await db
    .select({ playedAt: matches.playedAt })
    .from(matches)
    .orderBy(desc(matches.playedAt))
    .limit(1);

  if (latest === undefined) return null;
  const year = yearIn(latest.playedAt);

  const inYear = sql`extract(year from ${matches.playedAt} at time zone ${TIME_ZONE}) = ${year}`;

  const [games, rows, bans, multi] = await Promise.all([
    db
      .select({
        id: matches.id,
        playedAt: matches.playedAt,
        winner: matches.winner,
        durationSeconds: matches.durationSeconds,
      })
      .from(matches)
      .where(inYear),
    db
      .select({
        matchId: matchPlayers.matchId,
        name: players.name,
        team: matchPlayers.team,
        winner: matches.winner,
        playedAt: matches.playedAt,
        durationSeconds: matches.durationSeconds,
        championId: matchPlayers.championId,
        kills: matchPlayers.kills,
        deaths: matchPlayers.deaths,
        assists: matchPlayers.assists,
      })
      .from(matchPlayers)
      .innerJoin(players, eq(players.id, matchPlayers.playerId))
      .innerJoin(matches, eq(matches.id, matchPlayers.matchId))
      .where(inYear),
    db
      .select({ championId: matchBans.championId })
      .from(matchBans)
      .innerJoin(matches, eq(matches.id, matchBans.matchId))
      .where(inYear),
    yearMultikills(year),
  ]);

  if (games.length === 0) return null;

  // --- Time ---------------------------------------------------------------

  const durations = games
    .map((game) => game.durationSeconds)
    .filter((seconds): seconds is number => seconds !== null && seconds > 0);

  const nightOf = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE });
  const nightKey = (playedAt: Date) =>
    nightOf.format(new Date(playedAt.getTime() - NIGHT_ENDS_HOURS * 3_600_000));
  const nights = new Map<string, { games: number; at: Date; key: string }>();
  for (const game of games) {
    const shifted = new Date(game.playedAt.getTime() - NIGHT_ENDS_HOURS * 3_600_000);
    const key = nightKey(game.playedAt);
    const night = nights.get(key) ?? { games: 0, at: shifted, key };
    night.games += 1;
    nights.set(key, night);
  }

  const busiest = [...nights.values()].sort(
    (a, b) => b.games - a.games || a.at.getTime() - b.at.getTime(),
  )[0];

  // --- People -------------------------------------------------------------

  const gamesByName = count(rows.map((row) => row.name));
  const everPresent = [...gamesByName]
    .map(([name, played]) => ({ name, games: played }))
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name))
    .slice(0, 3);

  // --- Champions ----------------------------------------------------------

  const byChampion = new Map<number, WrappedChampion>();
  for (const row of rows) {
    if (row.championId === null || row.championId <= 0) continue;
    const champion = byChampion.get(row.championId) ?? {
      championId: row.championId,
      games: 0,
      wins: 0,
      decided: 0,
    };
    champion.games += 1;
    if (row.winner !== null) {
      champion.decided += 1;
      if (row.winner === row.team) champion.wins += 1;
    }
    byChampion.set(row.championId, champion);
  }

  const championOfYear =
    [...byChampion.values()].sort(
      (a, b) => b.games - a.games || b.wins - a.wins || a.championId - b.championId,
    )[0] ?? null;

  const banCounts = [...count(bans.map((ban) => ban.championId).filter((id) => id > 0))]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0]);

  // --- Kills --------------------------------------------------------------

  let biggestGame: Wrapped["biggestGame"] = null;
  let feeder: Wrapped["feeder"] = null;
  let kills = 0;

  for (const row of rows) {
    if (row.kills === null) continue;
    kills += row.kills;
    const deaths = row.deaths ?? 0;
    const assists = row.assists ?? 0;

    // Most kills, then the cleaner game of the two.
    if (
      biggestGame === null ||
      row.kills > biggestGame.kills ||
      (row.kills === biggestGame.kills && deaths < biggestGame.deaths)
    ) {
      biggestGame = { name: row.name, kills: row.kills, deaths, assists, championId: row.championId };
    }

    if (feeder === null || deaths > feeder.deaths) {
      feeder = { name: row.name, deaths, championId: row.championId };
    }
  }

  // --- Duos and one-tricks -------------------------------------------------

  const duo = bestDuo(rows);

  let oneTrick: Wrapped["oneTrick"] = null;
  const pools = new Map<string, Map<number, number>>();
  for (const row of rows) {
    if (row.championId === null || row.championId <= 0) continue;
    const pool = pools.get(row.name) ?? new Map<number, number>();
    pool.set(row.championId, (pool.get(row.championId) ?? 0) + 1);
    pools.set(row.name, pool);
  }
  for (const [name, pool] of pools) {
    const of = [...pool.values()].reduce((sum, value) => sum + value, 0);
    if (of < MIN_RANKED_GAMES) continue;
    const [championId, onIt] = [...pool].sort((a, b) => b[1] - a[1])[0];
    const share = onIt / of;
    // Ties go to the bigger sample: four of five is less of a habit than
    // sixteen of twenty.
    if (
      oneTrick === null ||
      share > oneTrick.games / oneTrick.of ||
      (share === oneTrick.games / oneTrick.of && of > oneTrick.of)
    ) {
      oneTrick = { name, championId, games: onIt, of };
    }
  }

  // --- Art ----------------------------------------------------------------

  const bestChampion =
    [...byChampion.values()]
      .filter((champion) => champion.decided >= MIN_RANKED_GAMES)
      .sort(
        (a, b) =>
          b.wins / b.decided - a.wins / a.decided || b.decided - a.decided,
      )[0] ?? null;

  const longest = [...games]
    .filter((game) => game.durationSeconds !== null)
    .sort((a, b) => (b.durationSeconds ?? 0) - (a.durationSeconds ?? 0))[0];
  const lastGame = [...games].sort(
    (a, b) => b.playedAt.getTime() - a.playedAt.getTime(),
  )[0];

  const duoGames =
    duo === null
      ? []
      : rows.filter((row) => {
          if (!duo.names.includes(row.name)) return false;
          const partner = duo.names.find((name) => name !== row.name);
          return rows.some(
            (other) =>
              other.matchId === row.matchId &&
              other.team === row.team &&
              other.name === partner,
          );
        });

  const winningSide = games.filter((g) => g.winner === "blue").length >=
    games.filter((g) => g.winner === "red").length
    ? "blue"
    : "red";

  // Some slides are about a particular champion and must show it: the
  // champion of the year, the most banned, the one-trick, the feeder's pick,
  // the biggest game, the penta. The rest only want a fitting one, so they
  // take their first choice not already on another slide — the deck should
  // not show the same art twice.
  const used = new Set<number>(
    [
      championOfYear?.championId,
      banCounts[0]?.[0],
      oneTrick?.championId,
      feeder?.championId,
      biggestGame?.championId,
      multi.artChampionId,
      bestChampion?.championId,
    ].filter((id): id is number => typeof id === "number" && id > 0),
  );

  const fresh = (choices: number[]): number | null => {
    const pick = choices.find((id) => !used.has(id)) ?? choices[0] ?? null;
    if (pick !== null) used.add(pick);
    return pick;
  };

  const art: Wrapped["art"] = {
    intro: bestChampion?.championId ?? null,
    time: longest === undefined ? null : fresh(standouts(rows.filter((row) => row.matchId === longest.id))),
    night:
      busiest === undefined
        ? null
        : fresh(picksByCount(rows.filter((row) => nightKey(row.playedAt) === busiest.key))),
    present:
      everPresent[0] === undefined
        ? null
        : fresh(picksByCount(rows.filter((row) => row.name === everPresent[0].name))),
    kills: biggestGame?.championId ?? null,
    multikills: multi.artChampionId,
    duo: fresh(picksByCount(duoGames)),
    sides: fresh(
      picksByCount(rows.filter((row) => row.team === winningSide && row.winner === winningSide)),
    ),
    outro:
      lastGame === undefined
        ? null
        : fresh(standouts(rows.filter((row) => row.matchId === lastGame.id))),
  };

  return {
    year,
    games: games.length,
    players: gamesByName.size,
    totalSeconds: durations.reduce((sum, seconds) => sum + seconds, 0),
    longestSeconds: durations.length === 0 ? null : Math.max(...durations),
    bigNight:
      busiest === undefined
        ? null
        : {
            label: new Intl.DateTimeFormat("en-GB", {
              timeZone: TIME_ZONE,
              weekday: "long",
              day: "numeric",
              month: "long",
            }).format(busiest.at),
            games: busiest.games,
          },
    everPresent,
    championOfYear,
    championsPlayed: byChampion.size,
    mostBanned:
      banCounts.length === 0 ? null : { championId: banCounts[0][0], bans: banCounts[0][1] },
    kills,
    biggestGame,
    multikills: { pentas: multi.pentas, quadras: multi.quadras, pentaNames: multi.pentaNames },
    duo,
    oneTrick,
    feeder,
    sides: {
      blue: games.filter((game) => game.winner === "blue").length,
      red: games.filter((game) => game.winner === "red").length,
    },
    bestChampion,
    art,
  };
}

/** How good a game was: kills in full, assists at half, deaths taken off. */
function score(row: { kills: number | null; deaths: number | null; assists: number | null }) {
  return (row.kills ?? 0) + (row.assists ?? 0) / 2 - (row.deaths ?? 0);
}

/** Champions picked in some games, most often first. */
function picksByCount(rows: Array<{ championId: number | null }>): number[] {
  const counts = count(
    rows
      .map((row) => row.championId)
      .filter((id): id is number => id !== null && id > 0),
  );
  return [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id]) => id);
}

/** Champions in some games, the best-played game's first. */
function standouts(
  rows: Array<{
    championId: number | null;
    kills: number | null;
    deaths: number | null;
    assists: number | null;
  }>,
): number[] {
  return rows
    .filter((row) => row.kills !== null && row.championId !== null && row.championId > 0)
    .sort((a, b) => score(b) - score(a))
    .map((row) => row.championId!);
}

function count<T>(items: T[]): Map<T, number> {
  const counts = new Map<T, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return counts;
}

/** As on the stats page: the best win rate together over enough games. */
function bestDuo(
  rows: Array<{ matchId: number; name: string; team: string; winner: string | null }>,
): Wrapped["duo"] {
  const sides = new Map<string, { names: string[]; won: boolean }>();
  for (const row of rows) {
    if (row.winner === null) continue;
    const key = `${row.matchId}:${row.team}`;
    const side = sides.get(key) ?? { names: [], won: row.winner === row.team };
    side.names.push(row.name);
    sides.set(key, side);
  }

  const pairs = new Map<string, { names: [string, string]; wins: number; games: number }>();
  for (const { names, won } of sides.values()) {
    const sorted = [...names].sort((a, b) => a.localeCompare(b));
    for (let i = 0; i < sorted.length; i += 1) {
      for (let j = i + 1; j < sorted.length; j += 1) {
        const key = JSON.stringify([sorted[i], sorted[j]]);
        const pair = pairs.get(key) ?? {
          names: [sorted[i], sorted[j]] as [string, string],
          wins: 0,
          games: 0,
        };
        pair.games += 1;
        if (won) pair.wins += 1;
        pairs.set(key, pair);
      }
    }
  }

  const shown = (pair: { wins: number; games: number }) =>
    Math.round((pair.wins / pair.games) * 100);

  return (
    [...pairs.values()]
      .filter((pair) => pair.games >= MIN_RANKED_GAMES)
      .sort((a, b) => shown(b) - shown(a) || b.games - a.games)[0] ?? null
  );
}

/**
 * Quadras and pentas for the year, read out of the archived client response
 * the same way `multikills.ts` does, since there are no columns for them.
 */
async function yearMultikills(
  year: number,
): Promise<Wrapped["multikills"] & { artChampionId: number | null }> {
  const result = await db.execute<{
    name: string | null;
    quadras: number;
    pentas: number;
    penta_champion: number | null;
    quadra_champion: number | null;
  }>(sql`
    select
      p.name,
      sum((part->'stats'->>'quadraKills')::int)::int as quadras,
      sum((part->'stats'->>'pentaKills')::int)::int as pentas,
      (array_agg((part->>'championId')::int order by m.played_at)
        filter (where (part->'stats'->>'pentaKills')::int > 0))[1] as penta_champion,
      (array_agg((part->>'championId')::int order by m.played_at)
        filter (where (part->'stats'->>'quadraKills')::int > 0))[1] as quadra_champion
    from matches m
    cross join lateral jsonb_array_elements(m.raw_payload->'participants') as part
    cross join lateral (
      select ident->'player'->>'puuid' as puuid
      from jsonb_array_elements(m.raw_payload->'participantIdentities') as ident
      where ident->'participantId' = part->'participantId'
      limit 1
    ) as who
    left join match_players mp on mp.match_id = m.id and mp.puuid = who.puuid
    left join players p on p.id = mp.player_id
    where m.raw_payload is not null
      and extract(year from m.played_at at time zone ${TIME_ZONE}) = ${year}
    group by p.name
  `);

  let pentas = 0;
  let quadras = 0;
  const pentaNames: string[] = [];
  // Whichever champion a penta was on, or failing that a quadra.
  let pentaChampion: number | null = null;
  let quadraChampion: number | null = null;

  for (const row of result.rows) {
    pentas += row.pentas;
    quadras += row.quadras;
    if (row.name !== null && row.pentas > 0) pentaNames.push(row.name);
    pentaChampion ??= row.penta_champion;
    quadraChampion ??= row.quadra_champion;
  }

  return {
    pentas,
    quadras,
    pentaNames: pentaNames.sort((a, b) => a.localeCompare(b)),
    artChampionId: pentaChampion ?? quadraChampion,
  };
}
