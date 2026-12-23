"use client";

import Image from "next/image";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

import type { Wrapped } from "@/db/queries";

type Tone = "gold" | "blue" | "red";

interface Slide {
  key: string;
  /** A colour wash, or a champion's splash art behind the slide. */
  tone: Tone;
  splash?: number;
  body: ReactNode;
}

/**
 * The year as a deck of slides, one headline each.
 *
 * Click the right of the card or press → for the next, the left or ← to go
 * back. Every slide's text animates in when it arrives — it is keyed on the
 * slide, so each one mounts fresh and the `starting:` styles play.
 */
export function WrappedSlides({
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
    <div className="mx-auto w-full max-w-md">
      <div
        className={`relative h-[min(42rem,calc(100dvh-13rem))] min-h-[30rem] overflow-hidden rounded-2xl border border-line bg-panel ${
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
          className="rounded-md px-2 py-1 text-ink-dim hover:text-ink disabled:opacity-30"
        >
          ← Back
        </button>
        <span className="text-xs text-ink-dim tabular-nums">
          {index + 1} / {slides.length}
        </span>
        <button
          type="button"
          onClick={() => go(index === last ? 0 : index + 1)}
          className="rounded-md px-2 py-1 font-medium text-gold hover:text-gold/80"
        >
          {index === last ? "Again ↺" : "Next →"}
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
          className="object-cover transition duration-1000 starting:scale-105 starting:opacity-0"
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

function buildSlides(data: Wrapped, champions: Record<number, string>): Slide[] {
  const champ = (id: number | null) =>
    id === null || id <= 0 ? "someone" : (champions[id] ?? `champion #${id}`);
  const slides: Slide[] = [];
  // Null when a slide has nothing to show, so it falls back to its colour.
  const art = (id: number | null) => (id !== null && id > 0 ? id : undefined);

  slides.push({
    key: "intro",
    splash: art(data.art.intro),
    tone: "gold",
    body: (
      <>
        <Kicker>Riftside Wrapped</Kicker>
        <Big>{data.year}</Big>
        <Line>
          {plural(data.games, "game")}. {plural(data.players, "player")}. One Rift.
        </Line>
        <Aside>
          {data.bestChampion !== null
            ? `Behind this: ${champ(data.bestChampion.championId)}, the year's winningest champion at ${percent(data.bestChampion.wins, data.bestChampion.decided)}%. `
            : ""}
          Tap the card or press → to start.
        </Aside>
      </>
    ),
  });

  if (data.totalSeconds > 0) {
    const hours = Math.round(data.totalSeconds / 3600);
    slides.push({
      key: "time",
      splash: art(data.art.time),
      tone: "blue",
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
        </>
      ),
    });
  }

  if (data.bigNight !== null && data.bigNight.games > 1) {
    slides.push({
      key: "night",
      splash: art(data.art.night),
      tone: "red",
      body: (
        <>
          <Kicker>The big night</Kicker>
          <Big>
            <CountUp value={data.bigNight.games} /> games
          </Big>
          <Line>on {data.bigNight.label}.</Line>
          <Aside>Nobody went to bed early.</Aside>
        </>
      ),
    });
  }

  const [top, ...chasers] = data.everPresent;
  if (top !== undefined) {
    slides.push({
      key: "present",
      splash: art(data.art.present),
      tone: "gold",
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
        </>
      ),
    });
  }

  if (data.championOfYear !== null) {
    const c = data.championOfYear;
    slides.push({
      key: "champion",
      tone: "gold",
      splash: c.championId,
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
    slides.push({
      key: "banned",
      tone: "red",
      splash: data.mostBanned.championId,
      body: (
        <>
          <Kicker>Public enemy</Kicker>
          <Big>{champ(data.mostBanned.championId)}</Big>
          <Line>Banned {plural(data.mostBanned.bans, "time")}.</Line>
          <Aside>Nobody wanted to deal with it.</Aside>
        </>
      ),
    });
  }

  if (data.kills > 0) {
    const b = data.biggestGame;
    slides.push({
      key: "kills",
      splash: art(data.art.kills),
      tone: "blue",
      body: (
        <>
          <Kicker>The year in kills</Kicker>
          <Big>
            <CountUp value={data.kills} />
          </Big>
          <Line>kills between you.</Line>
          {b !== null ? (
            <Aside>
              The biggest game: {b.name} on {champ(b.championId)}, {b.kills}/{b.deaths}/
              {b.assists}.
            </Aside>
          ) : null}
        </>
      ),
    });
  }

  const m = data.multikills;
  if (m.pentas > 0 || m.quadras > 0) {
    slides.push({
      key: "multikills",
      splash: art(data.art.multikills),
      tone: "gold",
      body:
        m.pentas > 0 ? (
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
        ),
    });
  }

  if (data.duo !== null) {
    const d = data.duo;
    slides.push({
      key: "duo",
      splash: art(data.art.duo),
      tone: "blue",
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
        </>
      ),
    });
  }

  if (data.oneTrick !== null) {
    const o = data.oneTrick;
    slides.push({
      key: "one-trick",
      tone: "gold",
      splash: o.championId,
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
      body: (
        <>
          <Kicker>The feeder award</Kicker>
          <Big>{f.name}</Big>
          <Line>
            {plural(f.deaths, "death")} in a single game, on {champ(f.championId)}.
          </Line>
          <Aside>We will say it was lag.</Aside>
        </>
      ),
    });
  }

  if (data.sides.blue + data.sides.red > 0) {
    const { blue, red } = data.sides;
    slides.push({
      key: "sides",
      splash: art(data.art.sides),
      tone: blue >= red ? "blue" : "red",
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
        </>
      ),
    });
  }

  slides.push({
    key: "outro",
    splash: art(data.art.outro),
    tone: "gold",
    body: (
      <>
        <Kicker>That is a wrap</Kicker>
        <Big>GG</Big>
        <Line>See you on the Rift in {data.year + 1}.</Line>
        <Aside>Tap to watch it again.</Aside>
      </>
    ),
  });

  return slides;
}
