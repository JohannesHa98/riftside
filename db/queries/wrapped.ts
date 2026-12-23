/** Wrapped: the year on the Rift, as a handful of headlines. */

import { desc, eq, sql } from "drizzle-orm";

import { db } from "../index";
import { matchBans, matchPlayers, matches, players } from "../schema";

import { type Role } from "@/lib/types";

import { MIN_RANKED_GAMES } from "./ladder";
import { rolesByParticipant } from "./shared";

/**
 * The group plays in the evening in Sweden, so a year and a night are both
 * taken in Stockholm time — and a night runs until six in the morning, so a
 * game that starts after midnight still belongs to the evening it was part of.
 */
const TIME_ZONE = "Europe/Stockholm";

/**
 * Players left out of Wrapped by the group's choice: no slide names them and
 * they get no title. Their games still count towards the group's totals,
 * because those games happened. Compared without the invisible direction
 * marks some Riot names carry.
 */
const LEFT_OUT = new Set(["makima", "ceasefire"]);

/**
 * Players the group wants roasted: they never get a flattering award, only
 * one of the roasts, whatever they happen to top.
 */
const ROAST_ONLY = new Set(["crazyratzi"]);

/** A name as the lists above hold it: no direction marks, lower case. */
function plainName(name: string): string {
  return name.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "").trim().toLowerCase();
}

function leftOut(name: string | null): boolean {
  return name !== null && LEFT_OUT.has(plainName(name));
}

function roastOnly(name: string): boolean {
  return ROAST_ONLY.has(plainName(name));
}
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
  /**
   * The evening with the most games, already worded for display, and how
   * many different champions it got through — the number that means
   * something in fearless draft, where nobody repeats a pick.
   */
  bigNight: { label: string; games: number; champions: number } | null;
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
  /** Who drew first blood most often, and on what. */
  firstBlood: { name: string; count: number; of: number; championId: number | null } | null;
  /** The single biggest critical strike of the year. */
  biggestCrit: { name: string; damage: number; championId: number } | null;
  /**
   * One award each for the regulars nobody else on the deck names, for
   * whatever they topped among everyone with as many games.
   */
  regulars: RegularAward[];
  /**
   * A title and a card for everyone who played this year, to look up from
   * the page in place of the deck.
   */
  cards: PlayerCard[];
  /** The best win rate on a champion, over the ladder's minimum of games. */
  bestChampion: WrappedChampion | null;
  /**
   * A champion to put behind each slide that has no champion of its own,
   * each picked from the games that slide is about — with who played it, or
   * how often, so the slide can say why it is there.
   */
  art: {
    intro: WrappedArt | null;
    time: WrappedArt | null;
    night: WrappedArt | null;
    present: WrappedArt | null;
    multikills: WrappedArt | null;
    duo: WrappedArt | null;
    sides: WrappedArt | null;
    outro: WrappedArt | null;
  };
}

export const AWARD_KEYS = [
  // First in the list wins when someone tops more than one.
  "kills",
  "surrenders",
  "physicalDamage",
  "bigPhysical",
  "bigObjective",
  "objectives",
  "jungleCamps",
  "winRate",
  "kda",
  "assists",
  "damage",
  "farming",
  "vision",
  "survival",
  "participation",
  "pool",
  "bestGame",
  "wards",
  "tank",
  "healing",
  "crowdControl",
  "turrets",
  "streak",
  "championRecord",
  "roleRecord",
] as const;
export type AwardKey = (typeof AWARD_KEYS)[number];

/**
 * Awards for coming last, given only to someone near the top of nothing:
 * the lowest win rate, or the most deaths a game. A Wrapped can roast.
 */
export type RoastKey = "underdog" | "respawner";

/**
 * The year's best game on a role, by anyone. Handed out before every other
 * award: holding the best ADC game of the year beats leading a table.
 */
export type RoleGameKey = "bestRoleGame";

/**
 * Titles for someone who stands out on nothing: their best game, a winning
 * record, a short year, a favourite champion, or never the same one twice. Given in that order, the
 * first still free, so no two people share one.
 */
export const PERSONAL_KEYS = ["bestGame", "luckyCharm", "cameo", "theMain", "wildcard"] as const;
export type PersonalKey = (typeof PERSONAL_KEYS)[number];

export interface RegularAward {
  name: string;
  award: AwardKey | RoastKey | RoleGameKey | PersonalKey;
  /** For the best game on a role: which role. */
  role: Role | null;
  /** The figure the award is for, unformatted. */
  value: number;
  /** Their place among the regulars on it, 1 being the best. */
  rank: number;
  of: number;
  games: number;
  /**
   * True when nothing put them near the top, so the slide is their own best
   * game shown as a personal record, with no place attached.
   */
  personal: boolean;
  /** For the best-game award: the game itself. */
  game: { kills: number; deaths: number; assists: number; championId: number | null } | null;
  /** For a single-game award: the champion that game was on. */
  on: number | null;
  /** For the champion and role records: which, and the record on it. */
  record: { championId: number | null; role: Role | null; wins: number; decided: number } | null;
  art: WrappedArt | null;
}

/** More games than this in the year earns a title and a card: everyone who played. */
export const CARD_GAMES = 0;

/** The headline slides a title can come from, most special first. */
export const HEADLINES = [
  "pentas",
  "biggestGame",
  "crit",
  "firstBlood",
  "oneTrick",
  "feeder",
  "duo",
  "everPresent",
] as const;
export type Headline = (typeof HEADLINES)[number];

export interface PlayerCard {
  name: string;
  /** Where the title comes from: a headline slide, or an award. */
  headline: Headline | null;
  award: Omit<RegularAward, "art"> | null;
  games: number;
  wins: number;
  decided: number;
  kills: number;
  deaths: number;
  assists: number;
  /** Their most-played champion, which goes behind the card. */
  topChampion: { championId: number; games: number } | null;
  best: { kills: number; deaths: number; assists: number; championId: number | null } | null;
}

/** Games in the year that make someone a regular, worth a slide of their own. */
export const REGULAR_GAMES = 10;

export interface WrappedArt {
  championId: number;
  /** Who played it, where one player is the point. */
  who: string | null;
  /** How many games, where a count is the point. */
  count: number | null;
  /** The line they put up, where it was one game. */
  kda: { kills: number; deaths: number; assists: number } | null;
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

  const [games, allRows, bans, multi, extras, everyone] = await Promise.all([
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
        id: matchPlayers.id,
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
        cs: matchPlayers.cs,
        damage: matchPlayers.damage,
        visionScore: matchPlayers.visionScore,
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
    yearExtras(year),
    // Every participant, linked or not: a role takes a whole side to work
    // out, and a team's kills include whoever is not on the roster.
    db
      .select({
        id: matchPlayers.id,
        matchId: matchPlayers.matchId,
        team: matchPlayers.team,
        kills: matchPlayers.kills,
        roleQuestItem: matchPlayers.roleQuestItem,
        cs: matchPlayers.cs,
      })
      .from(matchPlayers)
      .innerJoin(matches, eq(matches.id, matchPlayers.matchId))
      .where(inYear),
  ]);

  if (games.length === 0) return null;

  // Totals count everyone's games; anything that names a player uses these.
  const rows = allRows.filter((row) => !leftOut(row.name));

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
  for (const row of allRows) {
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

  for (const row of allRows) kills += row.kills ?? 0;

  for (const row of rows) {
    if (row.kills === null) continue;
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
      extras.firstBlood?.championId,
      extras.biggestCrit?.championId,
      championOfYear?.championId,
      banCounts[0]?.[0],
      oneTrick?.championId,
      feeder?.championId,
      biggestGame?.championId,
      multi.art?.championId,
      bestChampion?.championId,
    ].filter((id): id is number => typeof id === "number" && id > 0),
  );

  const fresh = (choices: WrappedArt[]): WrappedArt | null => {
    const pick =
      choices.find((choice) => !used.has(choice.championId)) ?? choices[0] ?? null;
    if (pick !== null) used.add(pick.championId);
    return pick;
  };

  // --- Regulars ------------------------------------------------------------

  const roles = rolesByParticipant(everyone);
  const teamKills = new Map<string, number>();
  for (const row of everyone) {
    const key = `${row.matchId}:${row.team}`;
    teamKills.set(key, (teamKills.get(key) ?? 0) + (row.kills ?? 0));
  }

  const mentioned = new Set<string>(
    [
      ...everPresent.map((entry) => entry.name),
      biggestGame?.name,
      ...multi.pentaNames,
      extras.firstBlood?.name,
      extras.biggestCrit?.name,
      ...(duo?.names ?? []),
      oneTrick?.name,
      feeder?.name,
    ].filter((name): name is string => typeof name === "string"),
  );

  const art: Wrapped["art"] = {
    intro:
      bestChampion === null
        ? null
        : { championId: bestChampion.championId, who: null, count: bestChampion.decided, kda: null },
    time:
      longest === undefined
        ? null
        : fresh(standouts(rows.filter((row) => row.matchId === longest.id))),
    night:
      busiest === undefined
        ? null
        : // Fearless draft means a champion is picked once a series, so how
          // often one was picked says nothing. The night's best game does.
          fresh(standouts(rows.filter((row) => nightKey(row.playedAt) === busiest.key))),
    present:
      everPresent[0] === undefined
        ? null
        : fresh(
            picksByCount(rows.filter((row) => row.name === everPresent[0].name)).map(
              (choice) => ({ ...choice, who: everPresent[0].name }),
            ),
          ),
    multikills: multi.art,
    duo: fresh(picksByCount(duoGames)),
    sides: fresh(
      picksByCount(rows.filter((row) => row.team === winningSide && row.winner === winningSide)),
    ),
    outro:
      lastGame === undefined
        ? null
        : fresh(standouts(rows.filter((row) => row.matchId === lastGame.id))),
  };

  for (const entry of Object.values(art)) {
    if (entry?.who) mentioned.add(entry.who);
  }

  const regulars = regularAwards(rows, roles, teamKills, extras.raw, mentioned).map((award) => ({
    ...award,
    // The champion the award is about, where it is about one; otherwise
    // their own most-played.
    art:
      award.award === "bestGame" && award.game?.championId
        ? fresh([{ championId: award.game.championId, who: award.name, count: null, kda: null }])
        : award.award === "championRecord" && award.record?.championId
          ? fresh([{ championId: award.record.championId, who: award.name, count: null, kda: null }])
          : award.on !== null
            ? fresh([{ championId: award.on, who: award.name, count: null, kda: null }])
            : fresh(
            picksByCount(rows.filter((row) => row.name === award.name)).map((choice) => ({
              ...choice,
              who: award.name,
            })),
          ),
  }));

  // --- Cards ----------------------------------------------------------------

  // A headline title for everyone a headline slide names, the most special
  // one where they are named on several.
  const headlineOf = new Map<string, Headline>();
  const claim = (name: string | null | undefined, headline: Headline) => {
    if (name && !headlineOf.has(name)) headlineOf.set(name, headline);
  };
  for (const headline of HEADLINES) {
    if (headline === "pentas") multi.pentaNames.forEach((name) => claim(name, headline));
    if (headline === "biggestGame") claim(biggestGame?.name, headline);
    if (headline === "crit") claim(extras.biggestCrit?.name, headline);
    if (headline === "firstBlood") claim(extras.firstBlood?.name, headline);
    if (headline === "oneTrick") claim(oneTrick?.name, headline);
    if (headline === "feeder") claim(feeder?.name, headline);
    if (headline === "duo") duo?.names.forEach((name) => claim(name, headline));
    if (headline === "everPresent") claim(everPresent[0]?.name, headline);
  }

  // Everyone else past the bar gets an award, by the same rules as the deck,
  // never one a regular's slide already holds.
  const titled = new Set<string>([...headlineOf.keys(), ...regulars.map((award) => award.name)]);
  const rest = regularAwards(
    rows,
    roles,
    teamKills,
    extras.raw,
    titled,
    CARD_GAMES + 1,
    new Set(
      regulars
        .map((award) => award.award)
        .filter((key) => key !== "bestRoleGame"),
    ),
  );
  const awardOf = new Map<string, Omit<RegularAward, "art">>(
    [...regulars, ...rest].map((award) => [award.name, award]),
  );

  const cards: PlayerCard[] = [...gamesByName]
    .filter(([, played]) => played > CARD_GAMES)
    .map(([name]) => {
      const mine = rows.filter((row) => row.name === name);
      const tracked = mine.filter((row) => row.kills !== null);
      const [top] = picksByCount(mine);
      const best = [...tracked].sort((a, b) => score(b) - score(a))[0];

      return {
        name,
        headline: headlineOf.get(name) ?? null,
        award: headlineOf.has(name) ? null : (awardOf.get(name) ?? null),
        games: mine.length,
        wins: mine.filter((row) => row.winner !== null && row.winner === row.team).length,
        decided: mine.filter((row) => row.winner !== null).length,
        kills: tracked.reduce((sum, row) => sum + (row.kills ?? 0), 0),
        deaths: tracked.reduce((sum, row) => sum + (row.deaths ?? 0), 0),
        assists: tracked.reduce((sum, row) => sum + (row.assists ?? 0), 0),
        topChampion: top === undefined ? null : { championId: top.championId, games: top.count ?? 0 },
        best:
          best === undefined
            ? null
            : {
                kills: best.kills ?? 0,
                deaths: best.deaths ?? 0,
                assists: best.assists ?? 0,
                championId: best.championId,
              },
      };
    })
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));

  return {
    year,
    games: games.length,
    players: new Set(allRows.map((row) => row.name)).size,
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
            champions: new Set(
              rows
                .filter((row) => nightKey(row.playedAt) === busiest.key)
                .map((row) => row.championId)
                .filter((id) => id !== null && id > 0),
            ).size,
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
    regulars,
    cards,
    firstBlood: extras.firstBlood,
    biggestCrit: extras.biggestCrit,
    bestChampion,
    art,
  };
}

/** How good a game was: kills in full, assists at half, deaths taken off. */
function score(row: { kills: number | null; deaths: number | null; assists: number | null }) {
  return (row.kills ?? 0) + (row.assists ?? 0) / 2 - (row.deaths ?? 0);
}

/** Champions picked in some games, most often first, with how often. */
function picksByCount(rows: Array<{ championId: number | null }>): WrappedArt[] {
  const counts = count(
    rows
      .map((row) => row.championId)
      .filter((id): id is number => id !== null && id > 0),
  );
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .map(([championId, games]) => ({ championId, who: null, count: games, kda: null }));
}

/** Champions in some games, the best-played game's first, with who played it. */
function standouts(
  rows: Array<{
    name: string;
    championId: number | null;
    kills: number | null;
    deaths: number | null;
    assists: number | null;
  }>,
): WrappedArt[] {
  return rows
    .filter((row) => row.kills !== null && row.championId !== null && row.championId > 0)
    .sort((a, b) => score(b) - score(a))
    .map((row) => ({
      championId: row.championId!,
      who: row.name,
      count: null,
      kda: { kills: row.kills ?? 0, deaths: row.deaths ?? 0, assists: row.assists ?? 0 },
    }));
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
): Promise<Wrapped["multikills"] & { art: WrappedArt | null }> {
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
  // Whichever champion a penta was on, and whose, or failing that a quadra.
  let penta: WrappedArt | null = null;
  let quadra: WrappedArt | null = null;

  for (const row of result.rows) {
    pentas += row.pentas;
    quadras += row.quadras;
    if (row.name !== null && row.pentas > 0 && !leftOut(row.name)) pentaNames.push(row.name);
    if (penta === null && row.penta_champion !== null) {
      penta = { championId: row.penta_champion, who: row.name, count: null, kda: null };
    }
    if (quadra === null && row.quadra_champion !== null) {
      quadra = { championId: row.quadra_champion, who: row.name, count: null, kda: null };
    }
  }

  return {
    pentas,
    quadras,
    pentaNames: pentaNames.sort((a, b) => a.localeCompare(b)),
    art: penta ?? quadra,
  };
}

/**
 * Stats the site records nowhere else, read from the archived client
 * response like the multikills: who drew first blood, and the biggest crit.
 * One row per participant of the year's games, which is a few hundred.
 */
async function yearExtras(
  year: number,
): Promise<Pick<Wrapped, "firstBlood" | "biggestCrit"> & { raw: Map<string, RawTotals> }> {
  const result = await db.execute<{
    name: string | null;
    champion_id: number | null;
    first_blood: boolean | null;
    crit: number | null;
    wards: number | null;
    taken: number | null;
    surrendered: boolean | null;
    physical: number | null;
    objectives: number | null;
    jungle: number | null;
    heal: number | null;
    cc: number | null;
    turrets: number | null;
  }>(sql`
    select
      p.name,
      (part->>'championId')::int as champion_id,
      (part->'stats'->>'firstBloodKill')::boolean as first_blood,
      (part->'stats'->>'largestCriticalStrike')::int as crit,
      (part->'stats'->>'wardsPlaced')::int as wards,
      (part->'stats'->>'totalDamageTaken')::int as taken,
      (part->'stats'->>'totalHeal')::int as heal,
      (part->'stats'->>'timeCCingOthers')::int as cc,
      (part->'stats'->>'turretKills')::int as turrets,
      (part->'stats'->>'gameEndedInSurrender')::boolean as surrendered,
      (part->'stats'->>'physicalDamageDealtToChampions')::int as physical,
      (part->'stats'->>'damageDealtToObjectives')::int as objectives,
      (part->'stats'->>'neutralMinionsKilled')::int as jungle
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
  `);

  const bloods = new Map<string, { count: number; champions: Map<number, number> }>();
  const gamesBy = new Map<string, number>();
  const raw = new Map<string, RawTotals>();
  let biggestCrit: Wrapped["biggestCrit"] = null;

  for (const row of result.rows) {
    // Someone not on the roster has no name to put on a slide.
    if (row.name === null || leftOut(row.name)) continue;
    gamesBy.set(row.name, (gamesBy.get(row.name) ?? 0) + 1);

    const totals = raw.get(row.name) ?? {
      games: 0, wards: 0, taken: 0, heal: 0, cc: 0, turrets: 0,
      surrenders: 0, physical: 0, objectives: 0, jungle: 0,
      bigPhysical: { value: 0, championId: null },
      bigObjective: { value: 0, championId: null },
    };
    totals.games += 1;
    totals.wards += row.wards ?? 0;
    totals.taken += row.taken ?? 0;
    totals.heal += row.heal ?? 0;
    totals.cc += row.cc ?? 0;
    totals.turrets += row.turrets ?? 0;
    // Both sides of a surrendered game carry the flag: this counts games
    // that ended that way, not who typed it.
    if (row.surrendered === true) totals.surrenders += 1;
    totals.physical += row.physical ?? 0;
    totals.objectives += row.objectives ?? 0;
    totals.jungle += row.jungle ?? 0;
    if ((row.physical ?? 0) > totals.bigPhysical.value) {
      totals.bigPhysical = { value: row.physical ?? 0, championId: row.champion_id };
    }
    if ((row.objectives ?? 0) > totals.bigObjective.value) {
      totals.bigObjective = { value: row.objectives ?? 0, championId: row.champion_id };
    }
    raw.set(row.name, totals);

    if (row.first_blood === true) {
      const entry = bloods.get(row.name) ?? { count: 0, champions: new Map() };
      entry.count += 1;
      if (row.champion_id !== null) {
        entry.champions.set(row.champion_id, (entry.champions.get(row.champion_id) ?? 0) + 1);
      }
      bloods.set(row.name, entry);
    }

    if (
      row.crit !== null &&
      row.champion_id !== null &&
      (biggestCrit === null || row.crit > biggestCrit.damage)
    ) {
      biggestCrit = { name: row.name, damage: row.crit, championId: row.champion_id };
    }
  }

  const [leader] = [...bloods].sort(
    (a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]),
  );

  return {
    firstBlood:
      leader === undefined
        ? null
        : {
            name: leader[0],
            count: leader[1].count,
            of: gamesBy.get(leader[0]) ?? leader[1].count,
            championId: [...leader[1].champions].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
          },
    // A crit of a few hundred is just an auto attack; it only earns a slide
    // when someone actually built for it.
    biggestCrit: biggestCrit !== null && biggestCrit.damage >= 500 ? biggestCrit : null,
    raw,
  };
}

/** Per-player sums of the stats only the archived client response has. */
interface RawTotals {
  games: number;
  wards: number;
  taken: number;
  heal: number;
  cc: number;
  turrets: number;
  surrenders: number;
  physical: number;
  objectives: number;
  jungle: number;
  /** Their single biggest game on each, and the champion it was on. */
  bigPhysical: { value: number; championId: number | null };
  bigObjective: { value: number; championId: number | null };
}

type AwardRow = {
  id: number;
  matchId: number;
  playedAt: Date;
  name: string;
  team: string;
  winner: string | null;
  durationSeconds: number | null;
  championId: number | null;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  cs: number | null;
  damage: number | null;
  visionScore: number | null;
};

/**
 * An award each for the regulars the rest of the deck does not name.
 *
 * Everyone with `REGULAR_GAMES` is ranked on every award, so a place means
 * something against the whole group, not just the unnamed. Awards then go
 * out best place first: whoever is closest to the top of anything gets that,
 * and no award is given twice while any are left. CS counts only games off
 * support, as everywhere else on the site.
 */
function regularAwards(
  rows: AwardRow[],
  roles: Map<number, Role | null>,
  teamKills: Map<string, number>,
  raw: Map<string, RawTotals>,
  mentioned: Set<string>,
  minimum = REGULAR_GAMES,
  /** Titles already given elsewhere, which stay taken here too. */
  taken: ReadonlySet<string> = new Set(),
): Omit<RegularAward, "art">[] {
  interface Totals {
    games: number;
    decided: number;
    wins: number;
    tracked: number;
    kills: number;
    deaths: number;
    assists: number;
    damage: number;
    minutes: number;
    cs: number;
    farmMinutes: number;
    vision: number;
    visionMinutes: number;
    share: number;
    shareGames: number;
    champions: Set<number>;
    best: { kills: number; deaths: number; assists: number; championId: number | null } | null;
    /** Wins and decided games per champion, and per role. */
    byChampion: Map<number, { wins: number; decided: number }>;
    byRole: Map<Role, { wins: number; decided: number }>;
    streak: number;
    run: number;
  }

  const byName = new Map<string, Totals>();

  // In the order played, so a win streak is a real run of games.
  const ordered = [...rows].sort((a, b) => a.playedAt.getTime() - b.playedAt.getTime());

  for (const row of ordered) {
    const t = byName.get(row.name) ?? {
      games: 0, decided: 0, wins: 0, tracked: 0, kills: 0, deaths: 0, assists: 0,
      damage: 0, minutes: 0, cs: 0, farmMinutes: 0, vision: 0, visionMinutes: 0,
      share: 0, shareGames: 0, champions: new Set<number>(), best: null,
      byChampion: new Map(), byRole: new Map(), streak: 0, run: 0,
    };
    byName.set(row.name, t);

    t.games += 1;
    if (row.winner !== null) {
      const won = row.winner === row.team;
      t.decided += 1;
      if (won) t.wins += 1;

      t.run = won ? t.run + 1 : 0;
      t.streak = Math.max(t.streak, t.run);

      if (row.championId !== null && row.championId > 0) {
        const c = t.byChampion.get(row.championId) ?? { wins: 0, decided: 0 };
        c.decided += 1;
        if (won) c.wins += 1;
        t.byChampion.set(row.championId, c);
      }
      const role = roles.get(row.id) ?? null;
      if (role !== null) {
        const r = t.byRole.get(role) ?? { wins: 0, decided: 0 };
        r.decided += 1;
        if (won) r.wins += 1;
        t.byRole.set(role, r);
      }
    }
    if (row.championId !== null && row.championId > 0) t.champions.add(row.championId);
    if (row.kills === null) continue;

    const deaths = row.deaths ?? 0;
    const assists = row.assists ?? 0;
    const minutes = (row.durationSeconds ?? 0) / 60;

    t.tracked += 1;
    t.kills += row.kills;
    t.deaths += deaths;
    t.assists += assists;
    t.damage += row.damage ?? 0;
    t.minutes += minutes;
    if (roles.get(row.id) !== "support") {
      t.cs += row.cs ?? 0;
      t.farmMinutes += minutes;
    }
    if (row.visionScore !== null) {
      t.vision += row.visionScore;
      t.visionMinutes += minutes;
    }

    const side = teamKills.get(`${row.matchId}:${row.team}`) ?? 0;
    if (side > 0) {
      t.share += (row.kills + assists) / side;
      t.shareGames += 1;
    }

    const game = { kills: row.kills, deaths, assists, championId: row.championId };
    if (t.best === null || score(game) > score(t.best)) t.best = game;
  }

  const regulars = [...byName].filter(([, t]) => t.games >= minimum);

  const rate = (a: number, b: number) => (b === 0 ? null : a / b);
  const measures: Record<
    AwardKey,
    { value: (t: Totals, r: RawTotals | undefined) => number | null; higher: boolean }
  > = {
    winRate: { value: (t) => rate(t.wins, t.decided), higher: true },
    kda: { value: (t) => (t.tracked === 0 ? null : (t.kills + t.assists) / Math.max(t.deaths, 1)), higher: true },
    assists: { value: (t) => rate(t.assists, t.tracked), higher: true },
    damage: { value: (t) => rate(t.damage, t.minutes), higher: true },
    farming: { value: (t) => (t.farmMinutes < 60 ? null : t.cs / t.farmMinutes), higher: true },
    vision: { value: (t) => rate(t.vision, t.visionMinutes), higher: true },
    survival: { value: (t) => rate(t.deaths, t.tracked), higher: false },
    participation: { value: (t) => rate(t.share, t.shareGames), higher: true },
    pool: { value: (t) => t.champions.size, higher: true },
    bestGame: { value: (t) => (t.best === null ? null : score(t.best)), higher: true },
    // Per game, from the archived client response.
    wards: { value: (_, r) => (r === undefined ? null : r.wards / r.games), higher: true },
    tank: { value: (_, r) => (r === undefined ? null : r.taken / r.games), higher: true },
    healing: { value: (_, r) => (r === undefined ? null : r.heal / r.games), higher: true },
    crowdControl: { value: (_, r) => (r === undefined ? null : r.cc / r.games), higher: true },
    turrets: { value: (_, r) => (r === undefined ? null : r.turrets / r.games), higher: true },
    streak: { value: (t) => (t.streak < 3 ? null : t.streak), higher: true },
    kills: { value: (t) => rate(t.kills, t.tracked), higher: true },
    surrenders: { value: (_, r) => (r === undefined ? null : r.surrenders / r.games), higher: true },
    physicalDamage: { value: (_, r) => (r === undefined ? null : r.physical / r.games), higher: true },
    bigPhysical: { value: (_, r) => r?.bigPhysical.value ?? null, higher: true },
    bigObjective: { value: (_, r) => r?.bigObjective.value ?? null, higher: true },
    objectives: { value: (_, r) => (r === undefined ? null : r.objectives / r.games), higher: true },
    jungleCamps: { value: (_, r) => (r === undefined ? null : r.jungle / r.games), higher: true },
    championRecord: { value: (t) => bestRecord(t.byChampion, 4)?.rate ?? null, higher: true },
    roleRecord: { value: (t) => bestRecord(t.byRole, 5)?.rate ?? null, higher: true },
  };

  // Every regular's place on every award.
  const places = new Map<string, Map<AwardKey, { value: number; rank: number; of: number }>>();
  for (const key of AWARD_KEYS) {
    const { value, higher } = measures[key];
    const field = regulars
      .map(([name, t]) => ({ name, value: value(t, raw.get(name)) }))
      .filter((entry): entry is { name: string; value: number } => entry.value !== null);

    for (const entry of field) {
      const ahead = field.filter((other) =>
        higher ? other.value > entry.value : other.value < entry.value,
      ).length;
      const mine = places.get(entry.name) ?? new Map();
      mine.set(key, { value: entry.value, rank: ahead + 1, of: field.length });
      places.set(entry.name, mine);
    }
  }

  const unnamed = regulars.map(([name]) => name).filter((name) => !mentioned.has(name));
  // Awards another tier already holds stay taken here too.
  const given = new Set<string>(taken);
  const awards: Omit<RegularAward, "art">[] = [];
  const waiting = new Set(unnamed);

  // The best game of the year on each role, among everyone on the roster.
  const roleBest = new Map<Role, AwardRow>();
  for (const row of rows) {
    const role = roles.get(row.id) ?? null;
    if (role === null || row.kills === null) continue;
    const held = roleBest.get(role);
    if (held === undefined || score(row) > score(held)) roleBest.set(role, row);
  }
  for (const [role, row] of roleBest) {
    if (!waiting.has(row.name)) continue;
    waiting.delete(row.name);
    awards.push({
      name: row.name,
      award: "bestRoleGame",
      role,
      value: score(row),
      rank: 1,
      of: 0,
      games: byName.get(row.name)?.games ?? 0,
      personal: false,
      game: {
        kills: row.kills ?? 0,
        deaths: row.deaths ?? 0,
        assists: row.assists ?? 0,
        championId: row.championId,
      },
      on: row.championId,
      record: null,
    });
  }

  while (waiting.size > 0) {
    // Once every award is taken, they may be given again.
    if (AWARD_KEYS.every((key) => given.has(key))) AWARD_KEYS.forEach((key) => given.delete(key));

    let pick: { name: string; key: AwardKey; rank: number; of: number; value: number } | null = null;
    for (const name of waiting) {
      for (const [key, place] of places.get(name) ?? []) {
        if (given.has(key)) continue;
        if (pick === null || place.rank < pick.rank || (place.rank === pick.rank && name < pick.name)) {
          pick = { name, key, ...place };
        }
      }
    }
    if (pick === null) break;

    waiting.delete(pick.name);
    const t = byName.get(pick.name)!;

    // Not near the top of anything that is left: no slide should say
    // someone was ninth. Coming dead last is a standout of its own, and gets
    // a roast; failing that, their own best game stands in as a personal
    // record.
    const fallback = pick.rank > STANDOUT_PLACE || roastOnly(pick.name);
    const mine = places.get(pick.name);
    const last = (key: AwardKey) => {
      const place = mine?.get(key);
      return place !== undefined && place.of > 1 && place.rank === place.of ? place : null;
    };
    const roast: { key: RoastKey; value: number; of: number } | null = !fallback
      ? null
      : last("winRate") !== null && !given.has("underdog")
        ? { key: "underdog", value: last("winRate")!.value, of: last("winRate")!.of }
        : last("survival") !== null && !given.has("respawner")
          ? { key: "respawner", value: last("survival")!.value, of: last("survival")!.of }
          : null;
    const personal = fallback && roast === null;

    const [main] = [...count(rows.filter((row) => row.name === pick!.name && row.championId !== null && row.championId > 0).map((row) => row.championId!))]
      .sort((a, b) => b[1] - a[1]);
    const eligible: Record<PersonalKey, boolean> = {
      bestGame: t.best !== null,
      luckyCharm: t.decided > 0 && t.wins / t.decided >= 0.5,
      cameo: t.games <= 2,
      theMain: main !== undefined && main[1] >= 2,
      wildcard: t.games >= 2 && t.champions.size === t.games,
    };
    const personalKey: PersonalKey =
      PERSONAL_KEYS.find((key) => eligible[key] && !given.has(key)) ?? "bestGame";

    const award: AwardKey | RoastKey | PersonalKey =
      roast?.key ?? (personal ? personalKey : pick.key);
    given.add(award);

    const champion = award === "championRecord" ? bestRecord(t.byChampion, 4) : null;
    const role = award === "roleRecord" ? bestRecord(t.byRole, 5) : null;

    awards.push({
      name: pick.name,
      award,
      role: null,
      value:
        roast?.value ??
        (!personal
          ? pick.value
          : award === "luckyCharm"
            ? t.wins / t.decided
            : award === "cameo"
              ? t.games
              : award === "theMain"
                ? (main?.[1] ?? 0)
                : award === "wildcard"
                  ? t.champions.size
                : score(t.best ?? { kills: 0, deaths: 0, assists: 0 })),
      // A roast is last place, said as such; a personal record has none.
      rank: roast !== null ? roast.of : personal ? 0 : pick.rank,
      of: roast?.of ?? pick.of,
      games: t.games,
      personal,
      game: award === "bestGame" ? t.best : null,
      on:
        award === "theMain"
          ? (main?.[0] ?? null)
          : award === "bigPhysical"
          ? (raw.get(pick.name)?.bigPhysical.championId ?? null)
          : award === "bigObjective"
            ? (raw.get(pick.name)?.bigObjective.championId ?? null)
            : null,
      record:
        award === "luckyCharm"
          ? { championId: null, role: null, wins: t.wins, decided: t.decided }
          : champion !== null
          ? { championId: champion.key, role: null, wins: champion.wins, decided: champion.decided }
          : role !== null
            ? { championId: null, role: role.key, wins: role.wins, decided: role.decided }
            : null,
    });
  }

  // Firsts first, then seconds and thirds, then personal records, then roasts.
  const order = (award: Omit<RegularAward, "art">) =>
    award.award === "underdog" || award.award === "respawner"
      ? 200
      : award.personal
        ? 100
        : award.rank;
  return awards.sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
}

/** Below this place, an award is not a standout and is not given. */
const STANDOUT_PLACE = 3;

/**
 * Someone's best win rate on any one champion or role, over at least
 * `minimum` decided games on it; ties go to the bigger sample.
 */
function bestRecord<K>(
  records: Map<K, { wins: number; decided: number }>,
  minimum: number,
): { key: K; wins: number; decided: number; rate: number } | null {
  let best: { key: K; wins: number; decided: number; rate: number } | null = null;
  for (const [key, record] of records) {
    if (record.decided < minimum) continue;
    const rate = record.wins / record.decided;
    if (best === null || rate > best.rate || (rate === best.rate && record.decided > best.decided)) {
      best = { key, ...record, rate };
    }
  }
  return best;
}
