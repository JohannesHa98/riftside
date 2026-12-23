import type { ReactNode } from "react";

import type { RoleView } from "@/lib/role-views";

/**
 * A small glyph per role view, drawn here rather than fetched so it takes the
 * text colour — gold when selected, dim otherwise, in either theme.
 *
 * The lanes are a minimap: a faint square with the lane's path lit. Jungle is
 * a leaf, support a shield, and the view without support is that shield
 * struck through. All games has no glyph: the picker writes it as a word.
 */
export function RoleViewIcon({
  view,
  className = "size-4",
}: {
  view: Exclude<RoleView, "all">;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className={`${className} shrink-0 fill-none stroke-current`}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {GLYPHS[view]}
    </svg>
  );
}

/** The minimap behind a lane, faint so the lane reads first. */
const map = <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" opacity={0.35} />;

const shield = <path d="M8 2.25 13 4v4c0 3-2.1 5-5 5.75C5.1 13 3 11 3 8V4Z" />;

const GLYPHS: Record<Exclude<RoleView, "all">, ReactNode> = {
  top: (
    <>
      {map}
      <path d="M3 13V3h10" />
    </>
  ),
  mid: (
    <>
      {map}
      <path d="M3.5 12.5l9-9" />
    </>
  ),
  bot: (
    <>
      {map}
      <path d="M3 13h10V3" />
    </>
  ),
  jungle: (
    <>
      <path d="M8 2.5c3.2 2.6 4.5 5.2 4.5 7.2A4.5 4.5 0 0 1 3.5 9.7c0-2 1.3-4.6 4.5-7.2Z" />
      <path d="M8 6.5v7" />
    </>
  ),
  support: shield,
  laning: (
    <>
      <g opacity={0.6}>{shield}</g>
      <path d="M2.5 2.5l11 11" />
    </>
  ),
};
