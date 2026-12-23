/**
 * Which games a stat is taken over.
 *
 * A support finishes on a fraction of a laner's CS and kills by design, so a
 * figure taken over every game says as much about how often someone filled
 * support as about how they play. The spotlight and head to head are read
 * one view at a time instead, and each view is scaled against the same games
 * from everyone else.
 *
 * Pure, like the balancer: no database or React imports.
 */

import { ROLES, ROLE_LABELS, type Role } from "./types";

/** In the order the spotlight shows them. */
export const ROLE_VIEWS = ["laning", "support", "bot", "mid", "jungle", "top", "all"] as const;
export type RoleView = (typeof ROLE_VIEWS)[number];

export const ROLE_VIEW_LABELS: Record<RoleView, string> = {
  laning: "Off support",
  support: ROLE_LABELS.support,
  top: ROLE_LABELS.top,
  jungle: ROLE_LABELS.jungle,
  mid: ROLE_LABELS.mid,
  bot: ROLE_LABELS.bot,
  all: "All games",
};

/**
 * What the picker says beside its icons about the view in use, where the name
 * alone would not say enough. Anything not listed shows its label.
 */
export const ROLE_VIEW_NOTES: Partial<Record<RoleView, string>> = {
  laning: "Support games not counted",
};

/** True for a view that is exactly one role, where two teammates never meet. */
export function isSingleRole(view: RoleView): view is Role {
  return (ROLES as readonly string[]).includes(view);
}

/**
 * Whether a game played on `role` belongs in a view.
 *
 * A game with no role worked out — saved by hand, before the companion, with
 * nothing to go on — counts only towards All games: there is no saying which
 * side of the support line it falls.
 */
export function inView(view: RoleView, role: Role | null): boolean {
  if (view === "all") return true;
  if (role === null) return false;
  if (view === "laning") return role !== "support";
  return role === view;
}

/**
 * The view someone is opened on: Support when it is the role they play most,
 * the off-support view otherwise.
 *
 * Measured against each other role on its own, not against every other game
 * put together. Someone on support in two games of five, with the rest spread
 * over three roles, is a support who sometimes fills — not a laner.
 */
export function defaultView(gamesByRole: Partial<Record<Role, number>>): RoleView {
  const support = gamesByRole.support ?? 0;
  const busiestOther = Math.max(
    0,
    ...ROLES.filter((role) => role !== "support").map((role) => gamesByRole[role] ?? 0),
  );

  return support > busiestOther ? "support" : "laning";
}
