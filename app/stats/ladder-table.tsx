"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";

import { ArrowIcon } from "@/components/arrow-icon";

export const SORT_KEYS = ["name", "power", "games", "winRate", "kda"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export interface LadderEntry {
  id: number;
  /** Has a place on the ladder. Everyone else stays below, whatever the sort. */
  ranked: boolean;
  /**
   * What each column sorts by. Null is a player with nothing to show there —
   * no recorded result, no tracked game — and sorts last either way.
   */
  values: Record<Exclude<SortKey, "name">, number | null> & { name: string };
  /** The row, rendered on the server, as on the Players page. */
  row: ReactNode;
}

type Sort = { key: SortKey; descending: boolean } | null;

/**
 * The ladder, re-sortable by any column.
 *
 * Arrives in ladder order, which is what `null` means here and what the #
 * header goes back to. The rank in that column stays each player's place on
 * the ladder whatever the table is sorted by: it is the ladder's verdict, not
 * a row number. Only ranked players are re-sorted; the rest stay below.
 */
export function LadderTable({ entries }: { entries: LadderEntry[] }) {
  const [sort, setSort] = useState<Sort>(null);

  const sorted = useMemo(() => {
    if (sort === null) return entries;

    const { key, descending } = sort;

    return [...entries].sort((a, b) => {
      // Unranked players are not re-sorted: they stay under the ranked ones,
      // in ladder order, as they are when the table is not sorted at all.
      // Sorting them in would put a 100% from two games at the top.
      if (a.ranked !== b.ranked) return a.ranked ? -1 : 1;
      if (!a.ranked) return 0;

      const x = a.values[key];
      const y = b.values[key];

      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;

      const order =
        typeof x === "string" ? x.localeCompare(y as string) : x - (y as number);

      // Ties keep ladder order, which is the useful second key for every
      // column: among equal win rates, the ladder has already said who leads.
      return descending ? -order : order;
    });
  }, [entries, sort]);

  function sortBy(key: SortKey) {
    setSort((current) =>
      current?.key === key
        ? { key, descending: !current.descending }
        : // Names read A to Z; every number reads best first.
          { key, descending: key !== "name" },
    );
  }

  const header = (key: SortKey, label: string, align: "left" | "center" = "center") => {
    const active = sort?.key === key;

    return (
      <th
        scope="col"
        aria-sort={active ? (sort.descending ? "descending" : "ascending") : "none"}
        className={`px-2 py-2 font-medium ${align === "center" ? "text-center" : ""}`}
      >
        <button
          type="button"
          onClick={() => sortBy(key)}
          className={`inline-flex items-center gap-1 uppercase hover:text-ink ${active ? "text-ink" : ""}`}
        >
          {label}
          <span aria-hidden className={active ? "" : "invisible"}>
            <ArrowIcon direction={active && !sort.descending ? "up" : "down"} className="size-3" />
          </span>
        </button>
      </th>
    );
  };

  return (
    <div className="scroll-x rounded-lg border border-line bg-panel">
      <table className="w-full min-w-152 text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-ink-dim uppercase">
            <th
              scope="col"
              aria-sort={sort === null ? "ascending" : "none"}
              className="w-10 px-2 py-2 text-center font-medium"
            >
              <button
                type="button"
                onClick={() => setSort(null)}
                title="Ladder order"
                className={`hover:text-ink ${sort === null ? "text-ink" : ""}`}
              >
                #
              </button>
            </th>
            {header("name", "Player", "left")}
            {header("power", "Power")}
            {header("games", "Games")}
            {header("winRate", "Win rate")}
            {header("kda", "KDA")}
            <th scope="col" className="px-4 py-2 text-center font-medium">
              Most played
            </th>
          </tr>
        </thead>

        <tbody className="divide-y divide-line">
          {sorted.map((entry) => (
            <Fragment key={entry.id}>{entry.row}</Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
