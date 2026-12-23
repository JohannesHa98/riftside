import { Suspense } from "react";

import { ComfortBadge } from "@/components/comfort-badge";
import { PlayerName } from "@/components/player-name";
import { EmptyState, PageHeader } from "@/components/ui";
import { listPlayers } from "@/db/queries";
import type { Player } from "@/db/schema";
import { isSignedIn } from "@/lib/auth";
import { comfortOf } from "@/lib/player";
import { ROLES } from "@/lib/types";

import { createPlayer, updatePlayer } from "./actions";
import { DeletePlayerButton } from "./delete-player-button";
import { PlayerForm } from "./player-form";
import { RosterSearch, type RosterEntry } from "./roster-search";

export default function PlayersPage() {
  return (
    <div>
      <PageHeader
        title="Players"
        description="Power is how good someone is overall. The roles they will play only decide who goes where."
      />

      <Suspense fallback={<RosterSkeleton />}>
        <Roster />
      </Suspense>
    </div>
  );
}

async function Roster() {
  const [everyone, canEdit] = await Promise.all([listPlayers(), isSignedIn()]);

  // The rows are rendered here and handed to the client component, so
  // filtering is instant while the rows keep their server-side forms.
  const entries: RosterEntry[] = everyone.map((player) => ({
    id: player.id,
    name: player.name,
    riotId: player.riotId,
    archived: player.archived,
    row: <PlayerRow player={player} canEdit={canEdit} />,
  }));

  return (
    <>
      {canEdit ? (
        <details className="mb-6 rounded-lg border border-line bg-panel">
          <summary className="list-none rounded-lg px-4 py-3 text-sm font-semibold select-none">
            + Add player
          </summary>
          <div className="border-t border-line p-4">
            <PlayerForm
              action={createPlayer}
              submitLabel="Add player"
              resetOnSuccess
            />
          </div>
        </details>
      ) : null}

      {everyone.length === 0 ? (
        <EmptyState>
          {canEdit ? "No players yet. Add the first one above." : "No players yet."}
        </EmptyState>
      ) : (
        <RosterSearch entries={entries} />
      )}
    </>
  );
}

function PlayerRow({ player, canEdit }: { player: Player; canEdit: boolean }) {
  const shell = `rounded-lg border border-line bg-panel ${
    player.archived ? "opacity-60" : ""
  }`;
  const row = "flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3";

  const summary = (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/10 text-sm font-semibold text-gold">
        {player.power}
      </span>

      {/*
        Signed in, the whole row is the toggle that opens the editor, so a
        link in the middle of it would fight the click. Signed out there is
        nothing to open, so the name becomes the profile link.
      */}
      {canEdit ? (
        <span className="mr-auto font-medium">{player.name}</span>
      ) : (
        <PlayerName
          name={player.name}
          riotId={player.riotId}
          className="mr-auto font-medium"
        />
      )}

      {/*
        basis-full drops the roles onto their own line on a phone, always,
        rather than letting them trail after the name and wrap only when the
        name happens to be long — which made the rows line up differently
        from one player to the next. order-last keeps the Edit hint up on the
        name's line. Both are max-sm, so they simply do not exist above a
        phone, where there is room for a single row.
      */}
      <span className="flex flex-wrap gap-1 max-sm:order-last max-sm:basis-full">
        {ROLES.map((role) => (
          <ComfortBadge key={role} role={role} comfort={comfortOf(player, role)} />
        ))}
      </span>
    </>
  );

  if (!canEdit) {
    return (
      <div className={shell}>
        <div className={row}>{summary}</div>
      </div>
    );
  }

  const updateThisPlayer = updatePlayer.bind(null, player.id);

  return (
    <details className={`group ${shell}`}>
      {/* Rounded like its card, so a focus outline follows the corners. */}
      <summary className={`${row} list-none rounded-lg select-none`}>
        {summary}
        <span className="text-xs text-ink-dim group-open:hidden">Edit</span>
      </summary>

      <div className="border-t border-line p-4">
        <PlayerForm
          action={updateThisPlayer}
          player={player}
          submitLabel="Save changes"
          extraActions={<DeletePlayerButton id={player.id} name={player.name} />}
        />
      </div>
    </details>
  );
}

function RosterSkeleton() {
  return (
    <div className="space-y-2" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="h-14 animate-pulse rounded-lg border border-line bg-panel/60"
        />
      ))}
    </div>
  );
}
