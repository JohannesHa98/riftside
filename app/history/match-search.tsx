"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";

import { SearchInput } from "@/components/search-input";

export interface MatchEntry {
  id: number;
  /**
   * Everything a game can be found by, lower-cased: who played it (names,
   * and Riot IDs for anyone unlinked) and the champions they played.
   */
  haystack: string;
  /** The card, rendered on the server, as on the Players page. */
  card: ReactNode;
}

/**
 * Narrow History to games matching a search.
 *
 * Every word has to match, but each can match anything in the game, so
 * "esox ahri" finds the games Esox played that had an Ahri in them. Bans are
 * left out on purpose: searching a champion means games it was played in.
 */
export function MatchSearch({ entries }: { entries: MatchEntry[] }) {
  const [query, setQuery] = useState("");

  const words = useMemo(
    () => query.toLocaleLowerCase().split(/\s+/).filter((word) => word.length > 0),
    [query],
  );

  const matching = useMemo(
    () =>
      words.length === 0
        ? entries
        : entries.filter((entry) => words.every((word) => entry.haystack.includes(word))),
    [entries, words],
  );

  return (
    <>
      <div className="mb-4">
        <SearchInput
          value={query}
          onChange={setQuery}
          label="Search games"
          placeholder="Search by player or champion — “esox ahri” needs both"
        />
        {words.length > 0 && matching.length > 0 ? (
          <p className="mt-2 text-xs text-ink-dim">
            {matching.length} of {entries.length} games
          </p>
        ) : null}
      </div>

      {matching.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-4 py-10 text-center text-sm text-ink-dim">
          No game matches “{query.trim()}”.
        </p>
      ) : (
        <div className="space-y-3">
          {matching.map((entry) => (
            <Fragment key={entry.id}>{entry.card}</Fragment>
          ))}
        </div>
      )}
    </>
  );
}
