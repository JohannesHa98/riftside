/** Double, triple, quadra and penta kills, read out of the archived games. */

import { sql } from "drizzle-orm";

import { db } from "../index";

export interface MultikillTally {
  name: string;
  doubles: number;
  triples: number;
  quadras: number;
  pentas: number;
}

export interface Multikills {
  /** Players with at least one multikill, best haul first. */
  players: MultikillTally[];
  /** The whole group, everyone linked or not. */
  total: Omit<MultikillTally, "name">;
}

/**
 * Multikills per player.
 *
 * There are no columns for these: they were never pulled out at ingest. But
 * every game keeps the client's whole response in `raw_payload`, which is
 * what it is for, so they are read from there. The client puts stats on
 * `participants` and identities on `participantIdentities`, joined on
 * `participantId` rather than position, and a participant reaches our
 * player through the PUUID ingest already stored on `match_players`.
 *
 * SQL rather than the in-memory aggregation used elsewhere, because pulling
 * every raw payload across to sum four numbers out of each would move
 * megabytes to return a few hundred bytes. The counts are the client's own,
 * passed through as they come.
 */
export async function multikills(): Promise<Multikills> {
  const result = await db.execute<{
    name: string | null;
    doubles: number;
    triples: number;
    quadras: number;
    pentas: number;
  }>(sql`
    select
      p.name,
      sum((part->'stats'->>'doubleKills')::int)::int as doubles,
      sum((part->'stats'->>'tripleKills')::int)::int as triples,
      sum((part->'stats'->>'quadraKills')::int)::int as quadras,
      sum((part->'stats'->>'pentaKills')::int)::int as pentas
    from matches m
    cross join lateral jsonb_array_elements(m.raw_payload->'participants') as part
    cross join lateral (
      select ident->'player'->>'puuid' as puuid
      from jsonb_array_elements(m.raw_payload->'participantIdentities') as ident
      where ident->'participantId' = part->'participantId'
      limit 1
    ) as who
    left join match_players mp
      on mp.match_id = m.id and mp.puuid = who.puuid
    left join players p
      on p.id = mp.player_id
    where m.raw_payload is not null
    group by p.name
  `);

  const total = { doubles: 0, triples: 0, quadras: 0, pentas: 0 };
  const players: MultikillTally[] = [];

  for (const row of result.rows) {
    total.doubles += row.doubles;
    total.triples += row.triples;
    total.quadras += row.quadras;
    total.pentas += row.pentas;

    // Null gathers everyone not on the roster: counted in the group total,
    // but there is no name to put them under.
    if (row.name === null) continue;
    if (row.doubles + row.triples + row.quadras + row.pentas === 0) continue;

    players.push({
      name: row.name,
      doubles: row.doubles,
      triples: row.triples,
      quadras: row.quadras,
      pentas: row.pentas,
    });
  }

  // The biggest multikill wins: one penta outranks any number of doubles.
  players.sort(
    (a, b) =>
      b.pentas - a.pentas ||
      b.quadras - a.quadras ||
      b.triples - a.triples ||
      b.doubles - a.doubles ||
      a.name.localeCompare(b.name),
  );

  return { players, total };
}
