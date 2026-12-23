/**
 * The site's arrows, drawn rather than typed.
 *
 * Text arrows (← → ▲ ▼) come from whichever font has them and sit at their
 * own height and weight beside the text. These take the text colour and
 * size, with the same rounded strokes as the site's other icons.
 *
 * `left` and `right` are arrows, for moving back and forward. `up` and
 * `down` are small chevrons, for sort order. `again` is a replay loop.
 */
export function ArrowIcon({
  direction,
  className = "size-4",
}: {
  direction: "left" | "right" | "up" | "down" | "again";
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={`inline-block shrink-0 fill-none stroke-current align-[-0.125em] ${className}`}
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[direction]}
    </svg>
  );
}

const PATHS = {
  left: <path d="M19 12H5m6-6-6 6 6 6" />,
  right: <path d="M5 12h14m-6-6 6 6-6 6" />,
  up: <path d="m6 15 6-6 6 6" />,
  down: <path d="m6 9 6 6 6-6" />,
  again: (
    <>
      <path d="M4 12a8 8 0 1 0 2.4-5.7" />
      <path d="M4 4v4h4" />
    </>
  ),
} as const;
