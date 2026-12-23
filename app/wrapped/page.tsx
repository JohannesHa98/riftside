import { Suspense } from "react";

import { EmptyState, PageHeader } from "@/components/ui";
import { wrapped } from "@/db/queries";
import { championNames } from "@/lib/champions";

import { WrappedSlides } from "./wrapped-slides";

export default function WrappedPage() {
  return (
    <div>
      <PageHeader title="Wrapped" description="The year on the Rift, one slide at a time." />

      <Suspense fallback={<WrappedSkeleton />}>
        <Deck />
      </Suspense>
    </div>
  );
}

async function Deck() {
  const [data, names] = await Promise.all([wrapped(), championNames()]);

  if (data === null) {
    return <EmptyState>No games yet, so there is nothing to wrap.</EmptyState>;
  }

  // A Map does not survive the trip to a client component; an object does.
  return <WrappedSlides data={data} champions={Object.fromEntries(names)} />;
}

function WrappedSkeleton() {
  return (
    <div
      aria-hidden
      className="mx-auto h-[min(42rem,calc(100dvh-13rem))] min-h-[30rem] w-full max-w-md animate-pulse rounded-2xl border border-line bg-panel/60"
    />
  );
}
