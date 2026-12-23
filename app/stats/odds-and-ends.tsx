import Image from "next/image";
import type { ReactNode } from "react";

import {
  MIN_RANKED_GAMES,
  funStats,
  multikills,
  type ChampionTally,
  type Duo,
  type Multikills,
  type PlayerAverage,
  type SingleGameRecord,
} from "@/db/queries";
import { championIconUrl, championLabel, championNames } from "@/lib/champions";

import { SpotlightLink } from "./spotlight-link";

/** The bits below the ladder: nothing load-bearing, all of it fun. */
export async function OddsAndEnds() {
  const [fun, champions, multi] = await Promise.all([
    funStats(),
    championNames(),
    multikills(),
  ]);

  const hasAnything =
    fun.mostBanned.length > 0 ||
    fun.mostPlayed.length > 0 ||
    fun.records.kills !== null;

  if (!hasAnything) return null;

  return (
    <section className="mt-8">
      <h2 className="mb-3 text-xs font-semibold text-ink-dim uppercase">
        Odds and ends
      </h2>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Card title="Most played">
          <Champions tally={fun.mostPlayed} champions={champions} noun="game" />
        </Card>

        <Card title="Most banned">
          <Champions tally={fun.mostBanned} champions={champions} noun="ban" />
        </Card>

        <Card title="Single-game records">
          <ul className="space-y-1.5">
            <Record label="Kills" record={fun.records.kills} champions={champions} />
            <Record label="Deaths" record={fun.records.deaths} champions={champions} />
            <Record
              label="Assists"
              record={fun.records.assists}
              champions={champions}
            />
            <Record
              label="Damage"
              record={fun.records.damage}
              champions={champions}
              format={(value) => `${Math.round(value / 1000)}k`}
            />
            <Record label="CS" record={fun.records.cs} champions={champions} />
          </ul>
        </Card>

        <Card title="Kills the most" note="per game">
          <Leaders players={fun.leaders.kills} unit="kills" />
        </Card>

        <Card title="Dies the most" note="per game">
          <Leaders players={fun.leaders.deaths} unit="deaths" />
        </Card>

        <Card title="Assists the most" note="per game">
          <Leaders players={fun.leaders.assists} unit="assists" />
        </Card>

        <Card title="Best farmer" note="CS per minute, support games aside">
          <Leaders players={fun.leaders.csPerMinute} unit="cs/min" />
        </Card>

        <Card title="Best duo" note={`win rate together, ${MIN_RANKED_GAMES}+ games`}>
          <Duos duos={fun.duos} />
        </Card>

        <Card title="Biggest champion pool" note="different champions played">
          <Leaders
            players={fun.leaders.championPool}
            unit="champs"
            format={(value) => String(value)}
          />
        </Card>

        <Card title="Multikills">
          <MultikillBoard multi={multi} />
        </Card>

        <Card title="Which side wins">
          {fun.sides.blue + fun.sides.red === 0 ? (
            <Empty />
          ) : (
            <>
              <div className="flex h-2 overflow-hidden rounded-full bg-raised">
                <div
                  className="bg-blue-side"
                  style={{
                    width: `${(fun.sides.blue / (fun.sides.blue + fun.sides.red)) * 100}%`,
                  }}
                />
                <div className="flex-1 bg-red-side" />
              </div>
              <p className="mt-2 flex justify-between text-sm">
                <span className="text-blue-side">Blue {fun.sides.blue}</span>
                <span className="text-red-side">{fun.sides.red} Red</span>
              </p>
            </>
          )}
        </Card>

        <Card title="Game length">
          {fun.longestGameSeconds === null ? (
            <Empty />
          ) : (
            <ul className="space-y-1.5 text-sm">
              <li className="flex items-baseline gap-2">
                <span className="mr-auto text-ink-dim">Longest</span>
                <span className="font-medium tabular-nums">
                  {minutes(fun.longestGameSeconds)}
                </span>
              </li>
              <li className="flex items-baseline gap-2">
                <span className="mr-auto text-ink-dim">Average</span>
                <span className="font-medium tabular-nums">
                  {minutes(fun.averageGameSeconds)}
                </span>
              </li>
              <li className="flex items-baseline gap-2">
                <span className="mr-auto text-ink-dim">Shortest</span>
                <span className="font-medium tabular-nums">
                  {minutes(fun.shortestGameSeconds)}
                </span>
              </li>
            </ul>
          )}
        </Card>
      </div>
    </section>
  );
}

function Leaders({
  players,
  unit,
  format = (value) => value.toFixed(1),
}: {
  players: PlayerAverage[];
  unit: string;
  format?: (value: number) => string;
}) {
  if (players.length === 0) return <Empty />;

  return (
    <ol className="space-y-1.5">
      {players.map((player) => (
        <li key={player.name} className="flex items-baseline gap-2 text-sm">
          <SpotlightLink name={player.name} className="mr-auto truncate" />
          <span className="font-medium tabular-nums">
            {format(player.value)}
          </span>
          <span className="w-12 shrink-0 text-xs text-ink-dim">{unit}</span>
        </li>
      ))}
    </ol>
  );
}

/** How many players the multikill card names. */
const MULTIKILL_BOARD_SIZE = 5;

const MULTIKILL_COLUMNS = [
  { key: "pentas", short: "P", long: "Penta kills" },
  { key: "quadras", short: "Q", long: "Quadra kills" },
  { key: "triples", short: "T", long: "Triple kills" },
  { key: "doubles", short: "D", long: "Double kills" },
] as const;

function MultikillBoard({ multi }: { multi: Multikills }) {
  if (multi.players.length === 0) return <Empty />;

  return (
    <>
      <p className="mb-2 flex flex-wrap gap-x-3 text-xs text-ink-dim">
        {MULTIKILL_COLUMNS.map(({ key, long }) => (
          <span key={key}>
            <span className="font-medium text-ink tabular-nums">{multi.total[key]}</span>{" "}
            {long.split(" ")[0].toLocaleLowerCase()}
            {multi.total[key] === 1 ? "" : "s"}
          </span>
        ))}
      </p>

      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-ink-dim">
            <th scope="col" className="text-left font-normal">
              <span className="sr-only">Player</span>
            </th>
            {MULTIKILL_COLUMNS.map(({ key, short, long }) => (
              <th key={key} scope="col" title={long} className="w-8 text-right font-normal">
                {short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {multi.players.slice(0, MULTIKILL_BOARD_SIZE).map((player) => (
            <tr key={player.name}>
              <td className="max-w-0 truncate py-0.5">
                <SpotlightLink name={player.name} />
              </td>
              {MULTIKILL_COLUMNS.map(({ key }) => (
                <td
                  key={key}
                  className={`text-right tabular-nums ${player[key] === 0 ? "text-ink-dim" : "font-medium"}`}
                >
                  {player[key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Duos({ duos }: { duos: Duo[] }) {
  if (duos.length === 0) return <Empty />;

  return (
    <ol className="space-y-1.5">
      {duos.map((duo) => (
        <li key={duo.names.join("+")} className="flex items-baseline gap-2 text-sm">
          <span className="mr-auto min-w-0 truncate">
            <SpotlightLink name={duo.names[0]} />
            <span className="text-ink-dim"> + </span>
            <SpotlightLink name={duo.names[1]} />
          </span>
          <span className="font-medium tabular-nums">
            {Math.round((duo.wins / duo.games) * 100)}%
          </span>
          <span className="w-12 shrink-0 text-xs text-ink-dim tabular-nums">
            {duo.wins}W–{duo.games - duo.wins}L
          </span>
        </li>
      ))}
    </ol>
  );
}

function Card({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-line bg-panel p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      {note ? <p className="mb-2 text-xs text-ink-dim">{note}</p> : null}
      <div className={note ? "" : "mt-2"}>{children}</div>
    </div>
  );
}

function Champions({
  tally,
  champions,
  noun,
}: {
  tally: ChampionTally[];
  champions: Map<number, string>;
  noun: string;
}) {
  if (tally.length === 0) return <Empty />;

  return (
    <ol className="space-y-1.5">
      {tally.map((entry) => {
        const icon = championIconUrl(entry.championId);
        const name = championLabel(champions, entry.championId);

        return (
          <li key={entry.championId} className="flex items-center gap-2 text-sm">
            {icon === null ? null : (
              <Image
                src={icon}
                alt={name}
                width={20}
                height={20}
                unoptimized
                className="size-5 shrink-0 rounded"
              />
            )}
            <span className="mr-auto truncate">{name}</span>
            <span className="font-medium tabular-nums">{entry.games}</span>
            <span className="text-xs text-ink-dim">
              {entry.games === 1 ? noun : `${noun}s`}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Record({
  label,
  record,
  champions,
  format = (value) => String(value),
}: {
  label: string;
  record: SingleGameRecord | null;
  champions: Map<number, string>;
  format?: (value: number) => string;
}) {
  const icon = record === null ? null : championIconUrl(record.championId);
  const champion =
    record === null ? null : championLabel(champions, record.championId);

  return (
    <li className="flex items-center gap-2 text-sm">
      <span className="w-14 shrink-0 text-xs text-ink-dim">{label}</span>
      {record === null ? (
        <span className="text-ink-dim">—</span>
      ) : (
        <>
          {/* The portrait leads the row, as it does in the champion cards, so
              the squares line up down the column. */}
          <span className="mr-auto flex min-w-0 items-center gap-1.5">
            {icon === null ? null : (
              <Image
                src={icon}
                // Decorative: the champion is named in the text beside it.
                alt=""
                width={20}
                height={20}
                unoptimized
                className="size-5 shrink-0 rounded"
              />
            )}
            {/*
              Each of these truncates itself rather than sharing a clipping
              parent: an overflow:hidden ancestor would cut the focus ring off
              the link inside it, which leaves a sliver rather than a box.
            */}
            <SpotlightLink name={record.name} className="truncate" />
            <span className="truncate text-xs text-ink-dim">{champion}</span>
          </span>
          <span className="font-medium tabular-nums">{format(record.value)}</span>
        </>
      )}
    </li>
  );
}

function Empty() {
  return <p className="text-sm text-ink-dim">Nothing tracked yet.</p>;
}

function minutes(seconds: number | null): string {
  if (seconds === null) return "—";
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
