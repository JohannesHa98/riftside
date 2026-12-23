import type { CSSProperties } from "react";

import type { RoleView } from "@/lib/role-views";

/**
 * Riot's own position icons, from Community Dragon's mirror of the client.
 *
 * Used as a mask rather than an image, so the shape is Riot's and the colour
 * is ours: it takes the text colour, gold when selected and dim otherwise, in
 * either theme. That works because the mirror sends
 * `Access-Control-Allow-Origin: *`, which a cross-origin mask needs, and the
 * host is named in the img-src of the security policy in next.config.ts.
 *
 * The client's Fill icon stands for All games, and the view without support
 * is the support icon struck through — there is no Riot icon for that.
 */
const ICON_BASE =
  "https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-clash/global/default/assets/images/position-selector/positions";

const ICON_FILE: Record<RoleView, string> = {
  top: "top",
  jungle: "jungle",
  mid: "middle",
  bot: "bottom",
  support: "utility",
  laning: "utility",
  all: "fill",
};

function maskOf(file: string): CSSProperties {
  const image = `url("${ICON_BASE}/icon-position-${file}.png")`;
  return {
    maskImage: image,
    WebkitMaskImage: image,
    maskSize: "contain",
    WebkitMaskSize: "contain",
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
    maskPosition: "center",
    WebkitMaskPosition: "center",
  };
}

export function RoleViewIcon({
  view,
  className = "size-4",
}: {
  view: RoleView;
  className?: string;
}) {
  if (view !== "laning") {
    return (
      <span
        aria-hidden
        style={maskOf(ICON_FILE[view])}
        className={`block shrink-0 bg-current ${className}`}
      />
    );
  }

  return (
    <span aria-hidden className={`relative block shrink-0 ${className}`}>
      <span
        style={maskOf(ICON_FILE.laning)}
        className="absolute inset-0 bg-current opacity-60"
      />
      <svg
        viewBox="0 0 16 16"
        className="absolute inset-0 size-full fill-none stroke-current"
        strokeWidth={1.75}
        strokeLinecap="round"
      >
        <path d="M2 2l12 12" />
      </svg>
    </span>
  );
}
