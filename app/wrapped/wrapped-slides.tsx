"use client";

import Image from "next/image";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";

import { ArrowIcon } from "@/components/arrow-icon";
import { SearchInput } from "@/components/search-input";
import type { PlayerCard, RegularAward, Wrapped } from "@/db/queries";
import { ROLE_LABELS } from "@/lib/types";

type Tone = "gold" | "blue" | "red";

interface Slide {
  key: string;
  /** A colour wash, or a champion's splash art behind the slide. */
  tone: Tone;
  splash?: number;
  body: ReactNode;
}

/**
 * The page: the year's deck, or one player's title in its place.
 *
 * Every player who played has a title. Searching one swaps the deck for
 * their card, and clearing the search, or the back link, brings it back.
 */
export function WrappedSlides({
  data,
  champions,
}: {
  data: Wrapped;
  champions: Record<number, string>;
}) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState<string | null>(null);

  const needle = query.trim().toLocaleLowerCase();
  const matches = useMemo(
    () =>
      needle.length === 0
        ? []
        : data.cards.filter((card) => card.name.toLocaleLowerCase().includes(needle)).slice(0, 6),
    [data.cards, needle],
  );

  const card = data.cards.find((entry) => entry.name === shown) ?? null;

  function open(name: string) {
    setShown(name);
    setQuery("");
  }

  return (
    <div className="mx-auto w-full max-w-md">
      <div className="relative mb-4">
        <SearchInput
          value={query}
          onChange={setQuery}
          onEnter={() => {
            if (matches.length === 1) open(matches[0].name);
          }}
          label="Find a player's title"
          placeholder={`Find anyone's ${data.year} title`}
        />
        {matches.length > 0 ? (
          <ul className="absolute z-30 mt-1 w-full overflow-hidden rounded-md border border-line bg-raised shadow-lg">
            {matches.map((entry) => (
              <li key={entry.name}>
                <button
                  type="button"
                  onClick={() => open(entry.name)}
                  className="flex w-full items-baseline gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-panel focus-visible:bg-panel focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-gold focus-visible:ring-inset"
                >
                  <span className="mr-auto truncate">{entry.name}</span>
                  <span className="truncate text-xs text-ink-dim">
                    {cardWords(entry, data, champ(champions)).title}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : needle.length > 0 ? (
          <p className="absolute z-30 mt-1 w-full rounded-md border border-line bg-raised px-3 py-2 text-sm text-ink-dim">
            Nobody by that name played this year.
          </p>
        ) : null}
      </div>

      {card === null ? (
        <Deck data={data} champions={champions} />
      ) : (
        <>
          <TitleCard card={card} data={data} champions={champions} />
          <div className="mt-3 text-sm">
            <button
              type="button"
              onClick={() => setShown(null)}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium text-gold hover:text-gold/80"
            >
              <ArrowIcon direction="left" />
              The whole Wrapped
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Champion id to name, falling back to something readable. */
function champ(champions: Record<number, string>) {
  return (id: number | null) =>
    id === null || id <= 0 ? "someone" : (champions[id] ?? `champion #${id}`);
}

/**
 * The year as a deck of slides, one headline each.
 *
 * Click the right of the card or press → for the next, the left or ← to go
 * back. Every slide's text animates in when it arrives — it is keyed on the
 * slide, so each one mounts fresh and the `starting:` styles play.
 */
function Deck({
  data,
  champions,
}: {
  data: Wrapped;
  champions: Record<number, string>;
}) {
  const slides = buildSlides(data, champions);
  const [index, setIndex] = useState(0);
  const last = slides.length - 1;

  const go = (to: number) => setIndex(Math.max(0, Math.min(last, to)));

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === "ArrowRight") setIndex((at) => Math.min(last, at + 1));
      if (event.key === "ArrowLeft") setIndex((at) => Math.max(0, at - 1));
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  const slide = slides[index];
  const onArt = slide.splash !== undefined;

  return (
    <div>
      <div
        className={`relative aspect-[3/4] overflow-hidden rounded-2xl border border-line bg-panel ${
          onArt ? "text-white" : "text-ink"
        }`}
      >
        <Backdrop slide={slide} />
        {/*
          The next slide's art, loaded out of sight so it is ready by the
          time it is shown rather than fading in late.
        */}
        {slides[index + 1]?.splash !== undefined ? (
          <Image
            src={splashUrl(slides[index + 1].splash!)}
            alt=""
            width={1}
            height={1}
            unoptimized
            aria-hidden
            className="pointer-events-none absolute size-px opacity-0"
          />
        ) : null}

        {/* Progress, one segment per slide, as in a story. */}
        <div className="absolute inset-x-0 top-0 z-10 flex gap-1 p-3" aria-hidden>
          {slides.map((entry, at) => (
            <span
              key={entry.key}
              className={`h-1 flex-1 rounded-full bg-current transition-opacity duration-300 ${
                at <= index ? "opacity-90" : "opacity-20"
              }`}
            />
          ))}
        </div>

        <div
          key={slide.key}
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-end gap-3 p-7 pb-10"
        >
          {slide.body}
        </div>

        {/* Tap zones: the left third goes back, the rest goes on. */}
        <button
          type="button"
          aria-label="Previous slide"
          onClick={() => go(index - 1)}
          disabled={index === 0}
          className="absolute inset-y-0 left-0 z-20 w-1/3 focus-visible:outline-none disabled:cursor-default"
        />
        <button
          type="button"
          aria-label={index === last ? "Back to the start" : "Next slide"}
          onClick={() => go(index === last ? 0 : index + 1)}
          className="absolute inset-y-0 right-0 z-20 w-2/3 focus-visible:outline-none"
        />
      </div>

      <div className="mt-3 flex items-center justify-between text-sm">
        <button
          type="button"
          onClick={() => go(index - 1)}
          disabled={index === 0}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-ink-dim hover:text-ink disabled:opacity-30"
        >
          <ArrowIcon direction="left" />
          Back
        </button>
        <span className="text-xs text-ink-dim tabular-nums">
          {index + 1} / {slides.length}
        </span>
        <button
          type="button"
          onClick={() => go(index === last ? 0 : index + 1)}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium text-gold hover:text-gold/80"
        >
          {index === last ? "Again" : "Next"}
          <ArrowIcon direction={index === last ? "again" : "right"} />
        </button>
      </div>
    </div>
  );
}

function splashUrl(championId: number): string {
  return `https://cdn.communitydragon.org/latest/champion/${championId}/splash-art/centered`;
}

/** A soft glow in the slide's colour, or the champion's art under a shade. */
function Backdrop({ slide }: { slide: Slide }) {
  if (slide.splash !== undefined) {
    return (
      <>
        <Image
          key={slide.splash}
          src={splashUrl(slide.splash)}
          alt=""
          fill
          unoptimized
          priority
          // will-change keeps the art on its own layer after the zoom-in, as
          // it was during it. Without it the browser hands the finished image
          // back to the page and redraws it snapped to whole pixels, and the
          // art visibly jumps a millimetre or two when the animation ends.
          className="object-cover transition-[scale,opacity] duration-1000 will-change-[scale,opacity] starting:scale-105 starting:opacity-0"
        />
        {/*
          Art is light or dark at random, so the text over it is always
          white on a shade, whatever the theme — the one place the page does
          not follow the theme tokens.
        */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/30" />
      </>
    );
  }

  const colour = {
    gold: "var(--color-gold)",
    blue: "var(--color-blue-side)",
    red: "var(--color-red-side)",
  }[slide.tone];

  const glow: CSSProperties = {
    background: `radial-gradient(120% 70% at 85% 0%, color-mix(in oklab, ${colour} 45%, transparent), transparent 70%), radial-gradient(90% 60% at 0% 100%, color-mix(in oklab, ${colour} 25%, transparent), transparent 70%)`,
  };

  return <div key={slide.key} className="absolute inset-0 transition-opacity duration-700 starting:opacity-0" style={glow} />;
}

// --- Slide pieces -----------------------------------------------------------

/** Text that rises in after `delay` milliseconds. */
function Rise({
  delay = 0,
  className = "",
  children,
}: {
  delay?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition duration-700 ease-out starting:translate-y-4 starting:opacity-0 motion-reduce:transition-none ${className}`}
    >
      {children}
    </div>
  );
}

function Kicker({ children }: { children: ReactNode }) {
  return (
    <Rise>
      <p className="text-xs font-semibold tracking-widest uppercase opacity-80">{children}</p>
    </Rise>
  );
}

function Big({ children, delay = 150 }: { children: ReactNode; delay?: number }) {
  return (
    <Rise delay={delay}>
      <p className="text-5xl leading-none font-black tracking-tight break-words sm:text-6xl">
        {children}
      </p>
    </Rise>
  );
}

function Line({ children, delay = 400 }: { children: ReactNode; delay?: number }) {
  return (
    <Rise delay={delay}>
      <p className="text-lg leading-snug font-medium">{children}</p>
    </Rise>
  );
}

function Aside({ children, delay = 650 }: { children: ReactNode; delay?: number }) {
  return (
    <Rise delay={delay}>
      <p className="text-sm leading-snug opacity-75">{children}</p>
    </Rise>
  );
}

/** Counts up to `value` as the slide arrives; straight there if motion is off. */
function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(frame);
    }

    const start = performance.now();
    const duration = 1100;
    let frame = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Ease out, so it slows into the number rather than stopping dead.
      setShown(Math.round(value * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <span className="tabular-nums">{shown.toLocaleString("en-GB")}</span>;
}

// --- The deck ----------------------------------------------------------------

const percent = (wins: number, of: number) => Math.round((wins / Math.max(of, 1)) * 100);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function list(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * Why a champion is the most banned, where there is a story. Keyed by
 * champion id; anything not here gets the generic line.
 */
const BAN_REASONS: Record<number, string> = {
  145: "Banned every game as a courtesy to Splurrp, whose champion pool starts and ends with Kai'Sa.",
};

/** The small line naming the champion behind a slide, and why it is there. */
function ArtNote({ champion, children }: { champion: string; children: ReactNode }) {
  return (
    <Rise delay={850}>
      <p className="text-xs opacity-70">
        <span className="font-semibold">{champion}</span> · {children}
      </p>
    </Rise>
  );
}

function buildSlides(data: Wrapped, champions: Record<number, string>): Slide[] {
  const champ = (id: number | null) =>
    id === null || id <= 0 ? "someone" : (champions[id] ?? `champion #${id}`);
  // Undefined when a slide has nothing to show, so it falls back to its colour.
  const splash = (id: number | null | undefined) =>
    id !== null && id !== undefined && id > 0 ? id : undefined;
  const slides: Slide[] = [];
  const { art } = data;

  slides.push({
    key: "intro",
    tone: "gold",
    splash: splash(art.intro?.championId),
    body: (
      <>
        <Kicker>Riftside Wrapped</Kicker>
        <Big>{data.year}</Big>
        <Line>
          {plural(data.games, "game")}. {plural(data.players, "player")}. One Rift.
        </Line>
        <Aside>
          Tap the card or press <ArrowIcon direction="right" className="size-[1.1em]" /> to start.
        </Aside>
        {data.bestChampion !== null ? (
          <ArtNote champion={champ(data.bestChampion.championId)}>
            {data.bestChampion.wins}–{data.bestChampion.decided - data.bestChampion.wins}, the
            winningest champion of the year
          </ArtNote>
        ) : null}
      </>
    ),
  });

  if (data.totalSeconds > 0) {
    const hours = Math.round(data.totalSeconds / 3600);
    slides.push({
      key: "time",
      tone: "blue",
      splash: splash(art.time?.championId),
      body: (
        <>
          <Kicker>Time on the Rift</Kicker>
          <Big>
            <CountUp value={hours} /> hours
          </Big>
          <Line>
            That is {Math.round(data.totalSeconds / 60).toLocaleString("en-GB")} minutes of
            in-houses, not counting champ select arguments.
          </Line>
          {data.longestSeconds !== null ? (
            <Aside>The longest game dragged on for {Math.round(data.longestSeconds / 60)} minutes.</Aside>
          ) : null}
          {art.time !== null ? (
            <ArtNote champion={champ(art.time.championId)}>
              {art.time.who}, the standout of that longest game
            </ArtNote>
          ) : null}
        </>
      ),
    });
  }

  if (data.bigNight !== null && data.bigNight.games > 1) {
    slides.push({
      key: "night",
      tone: "red",
      splash: splash(art.night?.championId),
      body: (
        <>
          <Kicker>The big night</Kicker>
          <Big>
            <CountUp value={data.bigNight.games} /> games
          </Big>
          <Line>on {data.bigNight.label}.</Line>
          <Aside>
            {data.bigNight.champions} different champions in one night.
          </Aside>
          {art.night !== null && art.night.kda !== null ? (
            <ArtNote champion={champ(art.night.championId)}>
              {art.night.who} went {art.night.kda.kills}/{art.night.kda.deaths}/
              {art.night.kda.assists}, the game of the night
            </ArtNote>
          ) : null}
        </>
      ),
    });
  }

  const [top, ...chasers] = data.everPresent;
  if (top !== undefined) {
    slides.push({
      key: "present",
      tone: "gold",
      splash: splash(art.present?.championId),
      body: (
        <>
          <Kicker>Ever-present</Kicker>
          <Big>{top.name}</Big>
          <Line>{plural(top.games, "game")}, more than anyone.</Line>
          {chasers.length > 0 ? (
            <Aside>
              Then {list(chasers.map((entry) => `${entry.name} (${entry.games})`))}.
            </Aside>
          ) : null}
          {art.present !== null ? (
            <ArtNote champion={champ(art.present.championId)}>
              {top.name}&apos;s go-to, {plural(art.present.count ?? 0, "game")}
            </ArtNote>
          ) : null}
        </>
      ),
    });
  }

  if (data.championOfYear !== null) {
    const c = data.championOfYear;
    slides.push({
      key: "champion",
      tone: "gold",
      splash: splash(c.championId),
      body: (
        <>
          <Kicker>Champion of the year</Kicker>
          <Big>{champ(c.championId)}</Big>
          <Line>
            Picked {plural(c.games, "time")}
            {c.decided > 0 ? `, won ${percent(c.wins, c.decided)}% of them` : ""}.
          </Line>
          <Aside>{data.championsPlayed} different champions were played this year.</Aside>
        </>
      ),
    });
  }

  if (data.mostBanned !== null) {
    const b = data.mostBanned;
    slides.push({
      key: "banned",
      tone: "red",
      splash: splash(b.championId),
      body: (
        <>
          <Kicker>Public enemy</Kicker>
          <Big>{champ(b.championId)}</Big>
          <Line>Banned {plural(b.bans, "time")}.</Line>
          <Aside>{BAN_REASONS[b.championId] ?? "Nobody wanted to deal with it."}</Aside>
        </>
      ),
    });
  }

  if (data.kills > 0) {
    const b = data.biggestGame;
    slides.push({
      key: "kills",
      tone: "blue",
      splash: splash(b?.championId),
      body: (
        <>
          <Kicker>The year in kills</Kicker>
          <Big>
            <CountUp value={data.kills} />
          </Big>
          <Line>kills between you.</Line>
          {b !== null ? (
            <ArtNote champion={champ(b.championId)}>
              {b.name} went {b.kills}/{b.deaths}/{b.assists}, the most kills in one game this year
            </ArtNote>
          ) : null}
        </>
      ),
    });
  }

  const m = data.multikills;
  if (m.pentas > 0 || m.quadras > 0) {
    slides.push({
      key: "multikills",
      tone: "gold",
      splash: splash(art.multikills?.championId),
      body: (
        <>
          {m.pentas > 0 ? (
            <>
              <Kicker>Multikills</Kicker>
              <Big>{plural(m.pentas, "penta")}</Big>
              <Line>{m.pentaNames.length > 0 ? `by ${list(m.pentaNames)}.` : "this year."}</Line>
              <Aside>And {plural(m.quadras, "quadra")} that came up one short.</Aside>
            </>
          ) : (
            <>
              <Kicker>Multikills</Kicker>
              <Big>{plural(m.quadras, "quadra")}</Big>
              <Line>and not a single penta.</Line>
              <Aside>Somebody always steals the last one.</Aside>
            </>
          )}
          {art.multikills !== null ? (
            <ArtNote champion={champ(art.multikills.championId)}>
              {art.multikills.who !== null ? `${art.multikills.who}'s ` : "the "}first{" "}
              {m.pentas > 0 ? "penta" : "quadra"} of the year
            </ArtNote>
          ) : null}
        </>
      ),
    });
  }

  if (data.firstBlood !== null) {
    const f = data.firstBlood;
    slides.push({
      key: "first-blood",
      tone: "red",
      splash: splash(f.championId),
      body: (
        <>
          <Kicker>First blood</Kicker>
          <Big>{f.name}</Big>
          <Line>
            drew first blood {plural(f.count, "time")}, in {percent(f.count, f.of)}% of their
            games.
          </Line>
          <Aside>The game had barely started.</Aside>
          {f.championId !== null ? (
            <ArtNote champion={champ(f.championId)}>their favourite for an early kill</ArtNote>
          ) : null}
        </>
      ),
    });
  }

  if (data.biggestCrit !== null) {
    const c = data.biggestCrit;
    slides.push({
      key: "crit",
      tone: "gold",
      splash: splash(c.championId),
      body: (
        <>
          <Kicker>Biggest crit</Kicker>
          <Big>
            <CountUp value={c.damage} />
          </Big>
          <Line>damage in a single critical strike, from {c.name}.</Line>
          <Aside>Somebody was standing very still.</Aside>
          <ArtNote champion={champ(c.championId)}>the one swinging</ArtNote>
        </>
      ),
    });
  }

  if (data.duo !== null) {
    const d = data.duo;
    slides.push({
      key: "duo",
      tone: "blue",
      splash: splash(art.duo?.championId),
      body: (
        <>
          <Kicker>Dream team</Kicker>
          <Big>
            {d.names[0]}
            <span className="opacity-60"> + </span>
            {d.names[1]}
          </Big>
          <Line>
            {d.wins}–{d.games - d.wins} on the same side. {percent(d.wins, d.games)}%.
          </Line>
          <Aside>The balancer should probably split them up.</Aside>
          {art.duo !== null ? (
            <ArtNote champion={champ(art.duo.championId)}>
              played {plural(art.duo.count ?? 0, "time")} in their games together
            </ArtNote>
          ) : null}
        </>
      ),
    });
  }

  if (data.oneTrick !== null) {
    const o = data.oneTrick;
    slides.push({
      key: "one-trick",
      tone: "gold",
      splash: splash(o.championId),
      body: (
        <>
          <Kicker>One-trick of the year</Kicker>
          <Big>{o.name}</Big>
          <Line>
            {o.games} of {plural(o.of, "game")} on {champ(o.championId)}.
          </Line>
          <Aside>{percent(o.games, o.of)}%. You know what they are picking.</Aside>
        </>
      ),
    });
  }

  if (data.feeder !== null && data.feeder.deaths > 0) {
    const f = data.feeder;
    slides.push({
      key: "feeder",
      tone: "red",
      splash: splash(f.championId),
      body: (
        <>
          <Kicker>The feeder award</Kicker>
          <Big>{f.name}</Big>
          <Line>
            {plural(f.deaths, "death")} in a single game, on {champ(f.championId)}.
          </Line>
          <Aside>Sometimes doing your best is not enough.</Aside>
        </>
      ),
    });
  }

  data.regulars.forEach((award, at) => {
    slides.push({
      key: `regular-${award.name}`,
      tone: (["gold", "blue", "red"] as const)[at % 3],
      splash: splash(award.art?.championId),
      body: <RegularSlide award={award} champ={champ} />,
    });
  });

  if (data.sides.blue + data.sides.red > 0) {
    const { blue, red } = data.sides;
    const winner = blue >= red ? "blue" : "red";
    slides.push({
      key: "sides",
      tone: winner,
      splash: splash(art.sides?.championId),
      body: (
        <>
          <Kicker>Blue versus red</Kicker>
          <Big>
            <span className="text-blue-side">{blue}</span>
            <span className="opacity-50">–</span>
            <span className="text-red-side">{red}</span>
          </Big>
          <Line>
            {blue === red
              ? "Dead even. The Rift has no favourites."
              : `${blue > red ? "Blue" : "Red"} side won ${percent(Math.max(blue, red), blue + red)}% of the games.`}
          </Line>
          {art.sides !== null ? (
            <ArtNote champion={champ(art.sides.championId)}>
              {plural(art.sides.count ?? 0, "win")} on {winner} side, more than any other champion
            </ArtNote>
          ) : null}
        </>
      ),
    });
  }

  slides.push({
    key: "outro",
    tone: "gold",
    splash: splash(art.outro?.championId),
    body: (
      <>
        <Kicker>That is a wrap</Kicker>
        <Big>GG</Big>
        <Line>See you on the Rift in {data.year + 1}.</Line>
        <Aside>Tap to watch it again.</Aside>
        {art.outro !== null ? (
          <ArtNote champion={champ(art.outro.championId)}>
            {art.outro.who}, the standout of the last game of the year
          </ArtNote>
        ) : null}
      </>
    ),
  });

  return slides;
}

function ordinal(place: number): string {
  const tens = place % 100;
  if (tens >= 11 && tens <= 13) return `${place}th`;
  return `${place}${["th", "st", "nd", "rd"][place % 10] ?? "th"}`;
}

/**
 * The award a regular earned, worded for the slide: a title, the figure,
 * and where it placed among everyone with as many games. A personal record
 * carries no place, and a roast says plainly that it is last.
 */
function RegularSlide({
  award: a,
  champ,
}: {
  award: RegularAward;
  champ: (id: number | null) => string;
}) {
  const { title, line } = awardWords(a, champ);
  const aside = awardAside(a, champ);

  // These already name their champion, or are about one game on it.
  const namesItsChampion =
    a.award === "bestGame" ||
    a.award === "bestRoleGame" ||
    a.award === "championRecord" ||
    a.award === "bigPhysical" ||
    a.award === "bigObjective" ||
    a.award === "theMain";

  return (
    <>
      <Kicker>{title}</Kicker>
      <Big>{a.name}</Big>
      <Line>{line}</Line>
      <Aside>{aside}</Aside>
      {a.art !== null && !namesItsChampion ? (
        <ArtNote champion={champ(a.art.championId)}>
          played {a.art.count === 1 ? "once" : `${a.art.count ?? 0} times`} by {a.name}
        </ArtNote>
      ) : null}
    </>
  );
}

/** What the year's best game on each role is called. */
const ROLE_GAME_TITLES = {
  bot: "The One Hit Wonder",
  mid: "The Main Character",
  top: "The Island King",
  jungle: "The Ambush",
  support: "The Guardian Angel",
} as const;

/**
 * What an award is called and says, shared by the deck and the cards.
 * `aside` is set only where the award needs its own; otherwise the caller
 * says where it placed.
 */
function awardWords(
  a: Omit<RegularAward, "art">,
  champ: (id: number | null) => string,
): { title: string; line: string; aside?: string } {
  const pct = (value: number) => `${Math.round(value * 100)}%`;
  const v = a.value;
  const g = a.game;
  const r = a.record;

  // What players call each role; bot lane is the ADC.
  const roleName = (role: RegularAward["role"]) =>
    role === null ? "" : role === "bot" ? "ADC" : ROLE_LABELS[role];

  const words: Record<RegularAward["award"], { title: string; line: string; aside?: string }> = {
    // One great game, not a great year, so the name says highlight rather
    // than "of the year". A name per role, as each role's best game can go
    // to a different player and no two share a title.
    bestRoleGame: {
      title: a.role === null ? "The One Hit Wonder" : ROLE_GAME_TITLES[a.role],
      line:
        g === null
          ? ""
          : `the best ${roleName(a.role)} game of the year: ${g.kills}/${g.deaths}/${g.assists} on ${champ(g.championId)}.`,
      aside: `Nobody played ${roleName(a.role)} better in a single game, all year.`,
    },
    kills: { title: "The Killer", line: `${v.toFixed(1)} kills a game.` },
    surrenders: {
      title: "The Speedrunner",
      line: `${pct(v)} of their games ended in a surrender.`,
      aside: "More than anyone's. Whichever side typed it.",
    },
    physicalDamage: {
      title: "The Bruiser",
      line: `${(v / 1000).toFixed(1)}k physical damage to champions a game.`,
    },
    // Physical damage only: a mixed-damage game can do more in total, so this
    // says what it is rather than calling itself the biggest game.
    bigPhysical: {
      title: "The Heavy Hitter",
      line: `${Math.round(v / 1000)}k physical damage to champions in a single game, on ${champ(a.on)}.`,
      aside: "The most physical damage anyone did in one game this year.",
    },
    bigObjective: {
      title: "The Siege Engine",
      line: `${Math.round(v / 1000)}k damage to objectives in a single game, on ${champ(a.on)}.`,
      aside: "Towers, dragons, Baron. The most anyone did in one game.",
    },
    objectives: {
      title: "The Objective Hunter",
      line: `${(v / 1000).toFixed(1)}k damage to objectives a game.`,
    },
    jungleCamps: { title: "The Forager", line: `${Math.round(v)} jungle monsters a game.` },
    winRate: { title: "The Winner", line: `won ${pct(v)} of their games.` },
    kda: { title: "The Untouchable", line: `a ${v.toFixed(1)} KDA across ${a.games} games.` },
    assists: { title: "The Playmaker", line: `${v.toFixed(1)} assists a game.` },
    damage: { title: "The Wrecking Ball", line: `${Math.round(v)} damage to champions a minute.` },
    farming: { title: "The Farmer", line: `${v.toFixed(1)} CS a minute.` },
    vision: { title: "The Lighthouse", line: `${v.toFixed(2)} vision score a minute.` },
    survival: { title: "The Survivor", line: `only ${v.toFixed(1)} deaths a game.` },
    participation: { title: "The Omnipresent", line: `in on ${pct(v)} of their team's kills.` },
    pool: { title: "The Shapeshifter", line: `${v} different champions this year.` },
    bestGame: {
      title: a.personal ? "The Dark Horse" : "The Showstopper",
      line:
        g === null
          ? ""
          : `${a.personal ? "Their best game of the year" : "The best game of the year"}: ${g.kills}/${g.deaths}/${g.assists} on ${champ(g.championId)}.`,
    },
    wards: { title: "The Ward Bot", line: `${v.toFixed(1)} wards placed a game.` },
    tank: { title: "The Wall", line: `${Math.round(v / 1000)}k damage taken a game.` },
    healing: { title: "The Fountain", line: `${(v / 1000).toFixed(1)}k healing a game.` },
    crowdControl: {
      title: "The Jailer",
      line: `${Math.round(v)} seconds of crowd control on enemies a game.`,
    },
    turrets: { title: "The Demolisher", line: `${v.toFixed(1)} turrets a game.` },
    streak: { title: "The Hot Streak", line: `${v} wins in a row.` },
    championRecord: {
      title: "The Specialist",
      line: r === null ? "" : `${r.wins}–${r.decided - r.wins} on ${champ(r.championId)}.`,
    },
    roleRecord: {
      title: "The Role Model",
      line:
        r === null || r.role === null
          ? ""
          : `${r.wins}–${r.decided - r.wins} on ${ROLE_LABELS[r.role].toLocaleLowerCase()}, ${pct(r.wins / r.decided)}.`,
    },
    underdog: { title: "The Underdog", line: `a ${pct(v)} win rate.` },
    luckyCharm: {
      title: "The Lucky Charm",
      line: r === null ? "" : `won ${r.wins} of their ${r.decided} games.`,
      aside: "The team liked having them around.",
    },
    cameo: {
      title: "The Cameo",
      line: `${a.games === 1 ? "one game" : `${a.games} games`}, and still on the list.`,
      aside: "Short, but it counted.",
    },
    wildcard: {
      title: "The Wildcard",
      line: `${v} games, ${v} different champions.`,
      aside: "Never the same pick twice.",
    },
    theMain: {
      title: "The Main",
      line: `${v} of their ${a.games} games on ${champ(a.on)}.`,
      aside: "They know what they like.",
    },
    respawner: { title: "The Respawner", line: `${v.toFixed(1)} deaths a game.` },
  };

  return words[a.award];
}

/**
 * Where an award placed, or its own line where it has one. Shared by the
 * deck's slides and the cards.
 */
function awardAside(
  a: Omit<RegularAward, "art">,
  champ: (id: number | null) => string,
): string {
  const own = awardWords(a, champ).aside;
  if (own !== undefined) return own;
  if (a.award === "underdog") return "The lowest of anyone, and still turning up every week. Respect.";
  if (a.award === "respawner") return "The most of anyone. The grey screen knows them well.";
  if (a.personal) return "Not the loudest year, but this one counted.";
  return a.rank === 1
    ? "The best of anyone this year."
    : `The ${ordinal(a.rank)} best of anyone this year.`;
}

/**
 * A player's title, a name rather than a stat, and the lines that explain
 * what earned it.
 */
function cardWords(
  card: PlayerCard,
  data: Wrapped,
  champ: (id: number | null) => string,
): { title: string; line: string; aside?: string } {
  if (card.award !== null) {
    const { title, line } = awardWords(card.award, champ);
    return {
      title,
      line: `${line.charAt(0).toUpperCase()}${line.slice(1)}`,
      aside: awardAside(card.award, champ),
    };
  }

  const m = data.multikills;
  const b = data.biggestGame;
  const c = data.biggestCrit;
  const f = data.firstBlood;
  const o = data.oneTrick;
  const d = data.feeder;
  const duo = data.duo;

  switch (card.headline) {
    case "pentas":
      return {
        title: "The Executioner",
        line:
          m.pentaNames.length === 1
            ? m.pentas === 1
              ? "The only pentakill of the year."
              : `The only pentakills of the year: all ${m.pentas} of them.`
            : "One of the year's pentakills.",
      };
    case "biggestGame":
      return {
        title: "The Unstoppable",
        line:
          b === null
            ? ""
            : `The most kills in one game: ${b.kills}/${b.deaths}/${b.assists} on ${champ(b.championId)}.`,
      };
    case "crit":
      return {
        title: "The Sniper",
        line:
          c === null
            ? ""
            : `The biggest crit of the year: ${c.damage.toLocaleString("en-GB")} damage on ${champ(c.championId)}.`,
      };
    case "firstBlood":
      return {
        title: "The Early Bird",
        line: f === null ? "" : `Drew first blood ${f.count} times, more than anyone.`,
      };
    case "oneTrick":
      return {
        title: "The Loyalist",
        line:
          o === null
            ? ""
            : `The year's one-trick: ${o.games} of ${o.of} games on ${champ(o.championId)}.`,
      };
    case "feeder":
      return {
        title: "The Martyr",
        line:
          d === null
            ? ""
            : `The most deaths in one game: ${d.deaths} on ${champ(d.championId)}.`,
        aside: "Sometimes doing your best is not enough.",
      };
    case "duo": {
      const partner = duo?.names.find((name) => name !== card.name) ?? "";
      return {
        title: "The Wingman",
        line:
          duo === null
            ? ""
            : `The best duo of the year: ${duo.wins}–${duo.games - duo.wins} with ${partner}.`,
      };
    }
    case "everPresent":
      return { title: "The Lifer", line: `${card.games} games, more than anyone.` };
    default:
      return { title: "The Regular", line: `${card.games} games this year.` };
  }
}

/** One player's year on a single card, in the deck's own frame. */
function TitleCard({
  card,
  data,
  champions,
}: {
  card: PlayerCard;
  data: Wrapped;
  champions: Record<number, string>;
}) {
  const name = champ(champions);
  const { title, line, aside } = cardWords(card, data, name);
  const splashId = card.topChampion?.championId;
  const slide: Slide = { key: `card-${card.name}`, tone: "gold", splash: splashId, body: null };
  const kda = (card.kills + card.assists) / Math.max(card.deaths, 1);
  // Where the title is already their best game, the card does not say it twice.
  const titleIsBestGame =
    card.headline === "biggestGame" ||
    card.award?.award === "bestGame" ||
    card.award?.award === "bestRoleGame";

  return (
    <div
      className={`relative aspect-[3/4] overflow-hidden rounded-2xl border border-line bg-panel ${
        splashId !== undefined ? "text-white" : "text-ink"
      }`}
    >
      <Backdrop slide={slide} />

      <div
        key={card.name}
        aria-live="polite"
        className="absolute inset-0 z-10 flex flex-col justify-end gap-3 p-7 pb-10"
      >
        <Kicker>{data.year} title</Kicker>
        <Big>{card.name}</Big>
        <Rise delay={300}>
          <p className="text-2xl leading-tight font-bold">{title}</p>
        </Rise>
        <Line delay={450}>{line}</Line>
        {aside !== undefined ? <Aside delay={550}>{aside}</Aside> : null}

        <Rise delay={650}>
          <dl className="mt-2 grid grid-cols-3 gap-3 text-sm">
            <div>
              <dt className="text-xs opacity-70">Games</dt>
              <dd className="font-semibold tabular-nums">{card.games}</dd>
            </div>
            <div>
              <dt className="text-xs opacity-70">Record</dt>
              <dd className="font-semibold tabular-nums">
                {card.wins}–{card.decided - card.wins}
              </dd>
            </div>
            <div>
              <dt className="text-xs opacity-70">KDA</dt>
              <dd className="font-semibold tabular-nums">{kda.toFixed(1)}</dd>
            </div>
          </dl>
        </Rise>

        {card.best !== null && !titleIsBestGame ? (
          <Aside delay={800}>
            Best game: {card.best.kills}/{card.best.deaths}/{card.best.assists} on{" "}
            {name(card.best.championId)}.
          </Aside>
        ) : null}

        {card.topChampion !== null ? (
          <ArtNote champion={name(card.topChampion.championId)}>
            played {card.topChampion.games === 1 ? "once" : `${card.topChampion.games} times`} by{" "}
            {card.name}
          </ArtNote>
        ) : null}
      </div>
    </div>
  );
}
