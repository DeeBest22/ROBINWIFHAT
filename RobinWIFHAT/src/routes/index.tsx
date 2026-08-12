import { createFileRoute } from "@tanstack/react-router";
import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

const RunnerGameView = lazy(() => import("@/game/RunnerGameView"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ROBINWIFHAT — 3D Endless Crypto Subway Runner" },
      {
        name: "description",
        content:
          "Run as RobinWIFhat through an endless neon subway. Collect Bitcoin, grab rare beanies, dodge trains. LFG, WAGMI.",
      },
      { property: "og:title", content: "ROBINWIFHAT — 3D Endless Crypto Subway Runner" },
      {
        property: "og:description",
        content:
          "A fast 3D endless runner: three lanes, trains, Bitcoin coins, hat pickups and rising speed.",
      },
      { property: "og:type", content: "website" },
      {
        name: "keywords",
        content:
          "RobinWIFhat, Czar_ETH, Crypto, LFG, WAGMI, ALPHA, MONEY, ETHEREUM, BLOCKCHAIN",
      },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Loading() {
  return (
    <div className="flex h-[100dvh] w-full items-center justify-center bg-background">
      <div className="font-display text-2xl tracking-widest text-muted-foreground">
        LOADING…
      </div>
    </div>
  );
}

function Index() {
  return (
    <main className="h-[100dvh] w-full overflow-hidden bg-background">
      <h1 className="sr-only">ROBINWIFHAT — 3D endless crypto subway runner</h1>
      <ClientOnly fallback={<Loading />}>
        <Suspense fallback={<Loading />}>
          <RunnerGameView />
        </Suspense>
      </ClientOnly>
    </main>
  );
}
