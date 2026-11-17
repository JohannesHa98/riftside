"use server";

import { and, count, eq, isNull, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { revalidatePath } from "next/cache";

import { db, matchPlayers, players } from "@/db";
import { isSignedIn, requireSignedIn } from "@/lib/auth";
import { parsePuuid, parseRiotId, riotIdKey } from "@/lib/riot-id";
import { COMFORTS, MAX_POWER, MIN_POWER, ROLES, type Comfort } from "@/lib/types";

export type PlayerFormState = { ok: true; at: number } | { error: string } | null;

const SIGNED_OUT = {
  error: "You are signed out. Sign in again to save this.",
} as const;

/** Postgres unique-violation. */
const UNIQUE_VIOLATION = "23505";

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === UNIQUE_VIOLATION
  );
}

function parseComfort(value: FormDataEntryValue | null): Comfort {
  const comfort = String(value ?? "ok");
  return (COMFORTS as readonly string[]).includes(comfort)
    ? (comfort as Comfort)
    : "ok";
}

interface ParsedPlayer {
  name: string;
  power: number;
  riotId: string | null;
  puuid: string | null;
  topComfort: Comfort;
  jungleComfort: Comfort;
  midComfort: Comfort;
  botComfort: Comfort;
  supportComfort: Comfort;
  archived: boolean;
}

function parsePlayerForm(
  formData: FormData,
): { values: ParsedPlayer } | { error: string } {
  const name = String(formData.get("name") ?? "").trim();
  if (name.length === 0) return { error: "Give the player a name." };
  if (name.length > 40) return { error: "That name is a bit long." };

  const power = Number(formData.get("power"));
  if (!Number.isInteger(power) || power < MIN_POWER || power > MAX_POWER) {
    return { error: `Power has to be a whole number from ${MIN_POWER} to ${MAX_POWER}.` };
  }

  const riotId = parseRiotId(formData.get("riotId"));
  if (!riotId.ok) return { error: riotId.error };

  const puuid = parsePuuid(formData.get("puuid"));
  if (!puuid.ok) return { error: puuid.error };

  const [top, jungle, mid, bot, support] = ROLES.map((role) =>
    parseComfort(formData.get(role)),
  );

  return {
    values: {
      name,
      power,
      riotId: riotId.value,
      puuid: puuid.value,
      topComfort: top,
      jungleComfort: jungle,
      midComfort: mid,
      botComfort: bot,
      supportComfort: support,
      archived: formData.get("archived") === "on",
    },
  };
}

/**
 * Ingest links a participant only when the game first arrives, so games
 * played before someone's Riot ID was on file stay unlinked. Saving the ID is
 * what can change that, so saving is when those games are claimed — matched
 * the way ingest matches, PUUID or Riot ID, skipping any game the player is
 * already linked in.
 */
async function linkPastGames(id: number, values: ParsedPlayer): Promise<void> {
  const key = riotIdKey(values.riotId);
  const byIdentity = or(
    values.puuid === null ? undefined : eq(matchPlayers.puuid, values.puuid),
    key === null ? undefined : sql`lower(trim(${matchPlayers.riotId})) = ${key}`,
  );
  if (byIdentity === undefined) return;

  const alreadyIn = alias(matchPlayers, "already_in");

  await db
    .update(matchPlayers)
    .set({ playerId: id, powerAtTime: values.power })
    .where(
      and(
        isNull(matchPlayers.playerId),
        byIdentity,
        notExists(
          db
            .select({ id: alreadyIn.id })
            .from(alreadyIn)
            .where(
              and(eq(alreadyIn.matchId, matchPlayers.matchId), eq(alreadyIn.playerId, id)),
            ),
        ),
      ),
    );
}

export async function createPlayer(
  _previous: PlayerFormState,
  formData: FormData,
): Promise<PlayerFormState> {
  if (!(await isSignedIn())) return SIGNED_OUT;

  const parsed = parsePlayerForm(formData);
  if ("error" in parsed) return parsed;

  let id: number;
  try {
    [{ id }] = await db
      .insert(players)
      .values(parsed.values)
      .returning({ id: players.id });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { error: `There is already a player called ${parsed.values.name}.` };
    }
    throw error;
  }

  await linkPastGames(id, parsed.values);

  revalidatePath("/players");
  revalidatePath("/new-game");
  revalidatePath("/history");
  revalidatePath("/stats");
  return { ok: true, at: Date.now() };
}

export async function updatePlayer(
  id: number,
  _previous: PlayerFormState,
  formData: FormData,
): Promise<PlayerFormState> {
  if (!(await isSignedIn())) return SIGNED_OUT;

  const parsed = parsePlayerForm(formData);
  if ("error" in parsed) return parsed;

  try {
    await db.update(players).set(parsed.values).where(eq(players.id, id));
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { error: `There is already a player called ${parsed.values.name}.` };
    }
    throw error;
  }

  await linkPastGames(id, parsed.values);

  revalidatePath("/players");
  revalidatePath("/new-game");
  revalidatePath("/history");
  revalidatePath("/stats");
  return { ok: true, at: Date.now() };
}

/**
 * Remove a player. Someone who has already played is retired instead of
 * deleted, so past matches keep their full rosters.
 */
export async function deletePlayer(id: number): Promise<void> {
  await requireSignedIn();

  const [{ played }] = await db
    .select({ played: count() })
    .from(matchPlayers)
    .where(eq(matchPlayers.playerId, id));

  if (played > 0) {
    await db.update(players).set({ archived: true }).where(eq(players.id, id));
  } else {
    await db.delete(players).where(eq(players.id, id));
  }

  revalidatePath("/players");
  revalidatePath("/new-game");
}

export async function restorePlayer(id: number): Promise<void> {
  await requireSignedIn();

  await db.update(players).set({ archived: false }).where(eq(players.id, id));

  revalidatePath("/players");
  revalidatePath("/new-game");
}
