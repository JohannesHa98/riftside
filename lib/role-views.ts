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

export const ROLE_VIEWS = ["laning", "support", "top", "jungle", "mid", "bot", "all"] as const;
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
 * The view someone is opened on: wherever most of their games are. Someone
 * with more games on support than off it is read as a support, which is the
 * same line the spotlight drew before it had views.
 */
export function defaultView(supportGames: number, otherGames: number): RoleView {
  return supportGames > otherGames ? "support" : "laning";
}
