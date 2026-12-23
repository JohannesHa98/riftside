"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { ComfortBadge } from "@/components/comfort-badge";
import { SearchInput } from "@/components/search-input";
import { glideTo } from "@/lib/glide";
import { TeamCard } from "@/components/team-card";
import {
  PLAYERS_PER_GAME,
  SPLIT_COUNT,
  SUGGESTION_COUNT,
  enumerateSplits,
  rankSplits,
  type BalancePlayer,
  type Suggestion,
} from "@/lib/balance";
import { ROLES } from "@/lib/types";


export function TeamPicker({ roster }: { roster: BalancePlayer[] }) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [page, setPage] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [swapped, setSwapped] = useState<boolean[]>([]);
  const teamsRef = useRef<HTMLDivElement>(null);
  const suggestionsRef = useRef<HTMLElement>(null);
  const router = useRouter();

  // Power is usually adjusted on the Players page in another tab, with this
  // one still open — and a save only refreshes the tab that made it. Fetch
  // the roster again whenever this tab comes back into view. The selection
  // is held here by id, so it survives the refresh and simply picks up the
  // new numbers.
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === "visible") router.refresh();
    }

    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  // The teams appear below the whole player list, so opening a suggestion
  // can leave them off-screen entirely. Bring them into view.
  useEffect(() => {
    if (chosen === null) return;
    if (teamsRef.current !== null) glideTo(teamsRef.current);
  }, [chosen]);

  const selected = useMemo(
    () => roster.filter((player) => selectedIds.includes(player.id)),
    [roster, selectedIds],
  );

  const ready = selected.length === PLAYERS_PER_GAME;

  // The player list is long enough that the suggestions sit below the fold
  // on any screen, so ticking the tenth player looks as though nothing
  // happened. Carry the page down to them instead.
  useEffect(() => {
    if (!ready) return;
    if (suggestionsRef.current !== null) glideTo(suggestionsRef.current);
  }, [ready]);

  // Pure and tiny (126 splits), so it runs here rather than on the server.
  //
  // The balancer always puts the first player picked on Blue, and that is
  // usually whoever has the site open. Which line-up plays which side is
  // drawn at random instead, from coins tossed in the event handler that
  // changed the selection — not during render, which has to stay pure.
  const ranked = useMemo(
    () =>
      ready
        ? rankSplits(enumerateSplits(selected)).map((suggestion, index) =>
            swapped[index]
              ? { ...suggestion, blue: suggestion.red, red: suggestion.blue }
              : suggestion,
          )
        : [],
    [ready, selected, swapped],
  );

  const pageCount = Math.max(1, Math.ceil(ranked.length / SUGGESTION_COUNT));
  const safePage = page % pageCount;
  const shown = ranked.slice(
    safePage * SUGGESTION_COUNT,
    safePage * SUGGESTION_COUNT + SUGGESTION_COUNT,
  );

  function toggle(id: number) {
    setSelectedIds((previous) => {
      // Someone retired since the last refresh no longer holds a place.
      const current = previous.filter((other) =>
        roster.some((player) => player.id === other),
      );

      return current.includes(id)
        ? current.filter((other) => other !== id)
        : current.length >= PLAYERS_PER_GAME
          ? current
          : [...current, id];
    });
    setChosen(null);
    setPage(0);
    setSwapped(tossCoins());
  }

  const needle = query.trim().toLocaleLowerCase();
  const visible = useMemo(
    () =>
      needle.length === 0
        ? roster
        : roster.filter((player) => player.name.toLocaleLowerCase().includes(needle)),
    [roster, needle],
  );

  // Typing a few letters and pressing Enter is quicker than hunting the
  // list for ten names. Only when the search has narrowed to one player, so
  // Enter never picks someone the user could not see was the match.
  function pickOnlyMatch() {
    if (visible.length !== 1) return;

    const [only] = visible;
    if (!selectedIds.includes(only.id) && selected.length >= PLAYERS_PER_GAME) return;

    toggle(only.id);
    setQuery("");
  }

  function reset() {
    setSelectedIds([]);
    setChosen(null);
    setPage(0);
  }

  const chosenSuggestion = chosen === null ? null : ranked[chosen];

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 className="text-xs font-semibold text-ink-dim uppercase">
            Who is playing
          </h2>
          <p className="text-sm">
            <span className={ready ? "font-semibold text-gold" : "font-semibold"}>
              {selected.length}
            </span>
            <span className="text-ink-dim"> / {PLAYERS_PER_GAME} picked</span>
          </p>
        </div>

        {/*
          CSS columns rather than a grid: a grid fills left-right, so a
          power-ordered roster would read 10 10 / 9 9 across the rows. Columns
          flow top-to-bottom, so the left column runs straight down the
          ranking and the right column carries on from the bottom of it.
        */}
        <div className="mb-3">
          <SearchInput
            value={query}
            onChange={setQuery}
            onEnter={pickOnlyMatch}
            label="Find a player"
            placeholder="Find a player — Enter picks them when only one matches"
          />
        </div>

        {visible.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-sm text-ink-dim">
            Nobody matches “{query.trim()}”.
          </p>
        ) : null}

        <div className="columns-1 gap-2 sm:columns-2">
          {visible.map((player) => {
            const isSelected = selectedIds.includes(player.id);
            const full = !isSelected && selected.length >= PLAYERS_PER_GAME;

            return (
              <label
                key={player.id}
                className={`mb-2 flex break-inside-avoid items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
                  isSelected
                    ? "border-gold/50 bg-gold/5"
                    : "border-line bg-panel hover:border-ink-dim/50"
                } ${full ? "opacity-40" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  disabled={full}
                  onChange={() => toggle(player.id)}
                  // A checkbox answers to Space, not Enter — which is the
                  // platform's rule, not an expectation anyone has while
                  // ticking their way down a list of ten names. Enter does
                  // the same thing here; Space still works.
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || full) return;
                    event.preventDefault();
                    toggle(player.id);
                  }}
                  className="size-4 shrink-0 accent-gold"
                />

                <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/10 text-xs font-semibold text-gold">
                  {player.power}
                </span>

                <span className="mr-auto truncate text-sm font-medium">
                  {player.name}
                </span>

                <span className="hidden gap-1 sm:flex">
                  {ROLES.map((role) => (
                    <ComfortBadge
                      key={role}
                      role={role}
                      comfort={player.comfort[role]}
                    />
                  ))}
                </span>
              </label>
            );
          })}
        </div>

        {selected.length > 0 ? (
          <button type="button" onClick={reset} className="mt-3 text-sm text-ink-dim underline">
            Clear selection
          </button>
        ) : null}
      </section>

      {ready ? (
        <section ref={suggestionsRef} className="scroll-mt-4">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-xs font-semibold text-ink-dim uppercase">
              Suggestions
            </h2>

            {ranked.length > SUGGESTION_COUNT ? (
              <button
                type="button"
                onClick={() => {
                  setPage((current) => current + 1);
                  setChosen(null);
                }}
                className="text-sm text-gold underline"
              >
                Reroll ({safePage + 1} of {pageCount})
              </button>
            ) : null}
          </div>

          <div className="space-y-2">
            {shown.map((suggestion, offset) => {
              const index = safePage * SUGGESTION_COUNT + offset;

              return (
                <SuggestionRow
                  key={index}
                  suggestion={suggestion}
                  rank={index + 1}
                  active={chosen === index}
                  onSelect={() => setChosen(chosen === index ? null : index)}
                />
              );
            })}
          </div>

          {ranked.length === 1 ? (
            <p className="mt-2 text-xs text-ink-dim">
              Only one split avoids putting someone on a role they never play.
            </p>
          ) : null}
        </section>
      ) : null}

      {chosenSuggestion ? (
        // scroll-mt leaves a little of the page above the teams, so they do
        // not land flush against the top edge.
        <div ref={teamsRef} className="scroll-mt-4 space-y-6">
          <section className="grid gap-3 sm:grid-cols-2">
            <TeamCard team={chosenSuggestion.blue} side="blue" />
            <TeamCard team={chosenSuggestion.red} side="red" />
          </section>

          <p className="flex flex-wrap items-baseline gap-x-3 text-xs text-ink-dim">
            Sides are drawn at random.
            <button
              type="button"
              onClick={() =>
                setSwapped((current) =>
                  current.map((coin, index) => (index === chosen ? !coin : coin)),
                )
              }
              className="text-sm text-gold underline"
            >
              Swap sides
            </button>
          </p>

        </div>
      ) : null}
    </div>
  );
}

/** One coin per possible split, true meaning the sides are swapped. */
function tossCoins(): boolean[] {
  return Array.from({ length: SPLIT_COUNT }, () => Math.random() < 0.5);
}

function SuggestionRow({
  suggestion,
  rank,
  active,
  onSelect,
}: {
  suggestion: Suggestion;
  rank: number;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border px-4 py-3 text-left transition-colors ${
        active ? "border-gold/60 bg-gold/5" : "border-line bg-panel hover:border-ink-dim/50"
      }`}
    >
      <span className="text-sm font-semibold">#{rank}</span>

      <span className="text-sm">
        <span className="text-blue-side">{suggestion.blue.totalPower}</span>
        <span className="text-ink-dim"> v </span>
        <span className="text-red-side">{suggestion.red.totalPower}</span>
      </span>

      <span className="text-xs text-ink-dim">
        {suggestion.powerDifference === 0
          ? "dead even"
          : `${suggestion.powerDifference} apart`}
      </span>

      <span className="ml-auto text-xs">
        <span className="text-good">{suggestion.goodCount} on main</span>
        {suggestion.badCount > 0 ? (
          <span className="text-bad"> · {suggestion.badCount} never</span>
        ) : null}
      </span>

      <span className="text-xs text-ink-dim">{active ? "Hide" : "Show teams"}</span>
    </button>
  );
}
