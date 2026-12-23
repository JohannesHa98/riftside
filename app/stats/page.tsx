import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import { EmptyState, PageHeader } from "@/components/ui";
import {
  MIN_RANKED_GAMES,
  countMatchesWithoutWinner,
  isRanked,
  kdaRatio,
  pairRecords,
  playerStats,
  spotlight,
  winRate,
  type PlayerStats,
} from "@/db/queries";
import { championIconUrl, championLabel, championNames } from "@/lib/champions";

import { LadderTable } from "./ladder-table";
import { OddsAndEnds } from "./odds-and-ends";
import { PlayerSpotlight } from "./player-spotlight";
import { SpotlightLink } from "./spotlight-link";

export default function StatsPage() {
  return (
    <div>
      <PageHeader
        title="Stats"
        description={`Ranked by win rate, after ${MIN_RANKED_GAMES} games with a recorded result. A tie goes to whoever held the rate over more games.`}
      />

      <Suspense fallback={<StatsSkeleton />}>
        <Table />
      </Suspense>

      {/* Each has its own boundary, so neither holds up the ladder. */}
      <Suspense fallback={null}>
        <Spotlight />
      </Suspense>

      <Suspense fallback={null}>
        <OddsAndEnds />
      </Suspense>
    </div>
  );
}

async function Table() {
  const [stats, champions, unrecorded] = await Promise.all([
    playerStats(),
    championNames(),
    countMatchesWithoutWinner(),
  ]);

  if (stats.length === 0) {
    return <EmptyState>No games recorded yet, so there is nothing to count.</EmptyState>;
  }

  return (
    <>
      <LadderTable
        entries={withRanks(stats).map(({ player, rank }) => {
          const rate = winRate(player);

          return {
            id: player.playerId,
            ranked: rank !== null,
            values: {
              name: player.name,
              power: player.power,
              games: player.decided,
              // Sorted as printed, to the whole percent, for the same reason
              // the ladder is: a decimal nobody can see should not reorder it.
              winRate: rate === null ? null : Math.round(rate * 100),
              kda: kdaRatio(player),
            },
            row: <Row player={player} rank={rank} champions={champions} />,
          };
        })}
      />

      {unrecorded > 0 ? (
        <p className="mt-3 text-sm text-ink-dim">
          {unrecorded} {unrecorded === 1 ? "game has" : "games have"} no winner
          recorded, so {unrecorded === 1 ? "it is" : "they are"} left out
          entirely.{" "}
          <Link href="/history" className="text-gold underline">
            Add the results
          </Link>{" "}
          to count {unrecorded === 1 ? "it" : "them"}.
        </p>
      ) : null}
    </>
  );
}

/** Positions count the ranked players only, so the ladder reads 1, 2, 3. */
function withRanks(stats: PlayerStats[]): Array<{
  player: PlayerStats;
  rank: number | null;
}> {
  let position = 0;

  return stats.map((player) => ({
    player,
    rank: isRanked(player) ? ++position : null,
  }));
}

async function Spotlight() {
  const [data, names, pairs] = await Promise.all([
    spotlight(),
    championNames(),
    pairRecords(),
  ]);

  if (data.views.all.players.length === 0) return null;

  // A Map does not survive the trip to a client component; an object does.
  const champions = Object.fromEntries(names);

  return (
    <PlayerSpotlight
      views={data.views}
      defaults={data.defaults}
      champions={champions}
      pairs={pairs}
    />
  );
}

/** How many champions each player's row shows. */
const MOST_PLAYED_SHOWN = 3;

function Row({
  player,
  rank,
  champions,
}: {
  player: PlayerStats;
  rank: number | null;
  champions: Map<number, string>;
}) {
  const rate = winRate(player);
  const kda = kdaRatio(player);

  return (
    <tr className={player.archived ? "opacity-60" : undefined}>
      <td
        className="px-2 py-2 text-center text-ink-dim tabular-nums"
        title={
          rank === null
            ? `Unranked until ${MIN_RANKED_GAMES} games with a result`
            : undefined
        }
      >
        {rank ?? "—"}
      </td>

      <td className="px-2 py-2">
        <SpotlightLink name={player.name} className="font-medium" />
        {player.archived ? (
          <span className="ml-1 text-xs text-ink-dim">retired</span>
        ) : null}
      </td>

      <td
        title="Power level, used by the balancer"
        className="px-2 py-2 text-center text-gold tabular-nums"
      >
        {player.power}
      </td>

      <td
        className="px-2 py-2 text-center tabular-nums"
        title={
          player.games > player.decided
            ? `${player.games - player.decided} further game(s) have no winner recorded`
            : undefined
        }
      >
        {player.decided}
      </td>

      <td className="px-2 py-2 text-center tabular-nums">
        {rate === null ? (
          <span className="text-ink-dim">—</span>
        ) : (
          <span className={rate >= 0.5 ? "text-good" : "text-ink"}>
            {Math.round(rate * 100)}%
            <span className="ml-1 text-xs text-ink-dim">
              {player.wins}W–{player.decided - player.wins}L
            </span>
          </span>
        )}
      </td>

      <td className="px-2 py-2 text-center tabular-nums">
        {kda === null ? (
          <span className="text-ink-dim">—</span>
        ) : (
          <span title={`${player.kills}/${player.deaths}/${player.assists} over ${player.tracked} tracked games`}>
            {kda.toFixed(1)}
          </span>
        )}
      </td>

      <td className="px-4 py-2 text-center">
        {player.champions.length === 0 ? (
          <span className="text-ink-dim">—</span>
        ) : (
          <span className="flex items-center justify-center gap-1.5">
            {player.champions.slice(0, MOST_PLAYED_SHOWN).map((champion) => {
              const icon = championIconUrl(champion.championId);
              const name = championLabel(champions, champion.championId);

              return (
                <span
                  key={champion.championId}
                  title={`${name} — ${champion.games} game${champion.games === 1 ? "" : "s"}`}
                  className="flex items-center gap-1"
                >
                  {icon === null ? null : (
                    <Image
                      src={icon}
                      alt={name}
                      width={20}
                      height={20}
                      unoptimized
                      className="size-5 rounded"
                    />
                  )}
                  <span className="text-xs text-ink-dim tabular-nums">
                    {champion.games}
                  </span>
                </span>
              );
            })}
          </span>
        )}
      </td>
    </tr>
  );
}

function StatsSkeleton() {
  return (
    <div className="h-64 animate-pulse rounded-lg border border-line bg-panel/60" aria-hidden />
  );
}
