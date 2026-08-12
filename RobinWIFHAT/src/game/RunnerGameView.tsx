import { useCallback, useEffect, useRef, useState } from "react";
import { RunnerGame, COSTUMES, type HudData } from "@/game/engine";

type Phase = "home" | "playing" | "dead";

const TAGS = [
  "RobinWIFhat",
  "Czar_ETH",
  "Crypto",
  "LFG",
  "WAGMI",
  "ALPHA",
  "MONEY",
  "ETHEREUM",
  "BLOCKCHAIN",
];

export default function RunnerGameView() {
  const holder = useRef<HTMLDivElement | null>(null);
  const game = useRef<RunnerGame | null>(null);
  const [hud, setHud] = useState<HudData>({
    score: 0,
    coins: 0,
    hats: 0,
    best: 0,
    speed: 0,
  });
  const [phase, setPhase] = useState<Phase>("home");
  const [costume, setCostume] = useState(0);
  const phaseRef = useRef<Phase>("home");
  phaseRef.current = phase;

  useEffect(() => {
    if (!holder.current) return;
    const g = new RunnerGame(holder.current, {
      onHud: setHud,
      onDead: (h) => {
        setHud(h);
        setPhase("dead");
      },
    });
    game.current = g;
    return () => {
      g.dispose();
      game.current = null;
    };
  }, []);

  const pickCostume = useCallback((i: number) => {
    setCostume(i);
    game.current?.setCostume(i);
  }, []);

  const play = useCallback(() => {
    game.current?.start();
    setPhase("playing");
  }, []);

  /* keyboard */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === " " || k.startsWith("arrow")) e.preventDefault();
      if (phaseRef.current !== "playing") {
        if (k === " " || k === "enter") play();
        return;
      }
      if (k === "a" || k === "arrowleft") game.current?.input("left");
      else if (k === "d" || k === "arrowright") game.current?.input("right");
      else if (k === "w" || k === "arrowup" || k === " ") game.current?.input("jump");
      else if (k === "s" || k === "arrowdown") game.current?.input("slide");
    };
    window.addEventListener("keydown", onKey, { passive: false });
    return () => window.removeEventListener("keydown", onKey);
  }, [play]);

  /* touch swipes */
  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    let sx = 0,
      sy = 0,
      st = 0,
      fired = false;
    const down = (e: PointerEvent) => {
      sx = e.clientX;
      sy = e.clientY;
      st = performance.now();
      fired = false;
    };
    const move = (e: PointerEvent) => {
      if (fired || !st) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (Math.abs(dx) < 26 && Math.abs(dy) < 26) return;
      fired = true;
      if (Math.abs(dx) > Math.abs(dy))
        game.current?.input(dx > 0 ? "right" : "left");
      else game.current?.input(dy > 0 ? "slide" : "jump");
    };
    const up = (e: PointerEvent) => {
      if (!fired && performance.now() - st < 300) {
        const dx = e.clientX - sx;
        const dy = e.clientY - sy;
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && phaseRef.current === "playing")
          game.current?.input("jump");
      }
      st = 0;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
    };
  }, []);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-background select-none">
      <div ref={holder} className="absolute inset-0 touch-none" />

      {/* HUD */}
      {phase === "playing" && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-4 sm:p-6">
          <div className="rounded-2xl bg-hud px-4 py-2 backdrop-blur-md">
            <div className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground">
              SCORE
            </div>
            <div className="font-display text-3xl leading-none tabular-nums text-foreground">
              {hud.score}
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-2 rounded-2xl bg-hud px-4 py-2 backdrop-blur-md">
              <span className="grid size-5 place-items-center rounded-full bg-coin text-[11px] font-bold text-primary-foreground shadow-[0_0_12px_var(--coin)]">
                ₿
              </span>
              <span className="font-display text-2xl leading-none tabular-nums text-foreground">
                {hud.coins}
              </span>
            </div>
            <div className="flex items-center gap-2 rounded-2xl bg-hud px-4 py-2 backdrop-blur-md">
              <span className="relative inline-block h-4 w-5">
                <span className="absolute inset-x-0 bottom-1 h-2.5 rounded-t-full bg-[#a9712f]" />
                <span className="absolute inset-x-0 bottom-0 h-1.5 rounded-sm bg-[#c68a45]" />
              </span>
              <span className="font-display text-2xl leading-none tabular-nums text-foreground">
                {hud.hats}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* HOME */}
      {phase === "home" && (
        <Overlay>
          <h1 className="font-display text-5xl tracking-tight text-foreground sm:text-7xl">
            ROBIN<span className="text-primary">WIF</span>HAT
          </h1>
          <p className="mt-3 max-w-sm text-sm text-muted-foreground">
            Endless subway run. Swipe or use A / D / W / S to dodge, jump and slide.
            Grab Bitcoin, snag the rare beanie.
          </p>

          <CostumePicker value={costume} onChange={pickCostume} />

          <button onClick={play} className="btn-play mt-8">
            TAP TO RUN
          </button>
          <p className="mt-6 text-xs text-muted-foreground">Best {hud.best} m</p>

          <div className="mt-8 flex max-w-md flex-wrap justify-center gap-2">
            {TAGS.map((t) => (
              <span
                key={t}
                className="rounded-full border border-border/50 bg-hud px-3 py-1 text-[10px] font-semibold tracking-widest text-muted-foreground uppercase"
              >
                {t}
              </span>
            ))}
          </div>
        </Overlay>
      )}

      {/* GAME OVER */}
      {phase === "dead" && (
        <Overlay>
          <h2 className="font-display text-4xl tracking-tight text-destructive sm:text-6xl">
            GAME OVER
          </h2>
          <div className="mt-6 flex gap-8">
            <Stat label="SCORE" value={`${hud.score}`} />
            <Stat label="₿ COINS" value={`${hud.coins}`} />
            <Stat label="HATS" value={`${hud.hats}`} />
            <Stat label="BEST" value={`${hud.best}`} />
          </div>
          <div className="mt-8 flex gap-3">
            <button onClick={play} className="btn-play">
              RESTART
            </button>
            <button onClick={() => setPhase("home")} className="btn-ghost">
              HOME
            </button>
          </div>
        </Overlay>
      )}
    </div>
  );
}

function CostumePicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (i: number) => void;
}) {
  return (
    <div className="mt-7">
      <div className="text-[10px] font-semibold tracking-[0.25em] text-muted-foreground">
        CHOOSE YOUR RUNNER
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {COSTUMES.map((c, i) => (
          <button
            key={c.id}
            onClick={() => onChange(i)}
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold tracking-wider backdrop-blur-md transition-colors ${
              i === value
                ? "border-primary bg-primary/15 text-foreground"
                : "border-border/50 bg-hud text-muted-foreground hover:text-foreground"
            }`}
          >
            <span
              className="size-3 rounded-full"
              style={{ backgroundColor: `#${c.suit.toString(16).padStart(6, "0")}` }}
            />
            {c.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 flex animate-fade-in flex-col items-center justify-center overflow-y-auto bg-overlay px-6 py-10 text-center backdrop-blur-sm">
      {children}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground">
        {label}
      </div>
      <div className="font-display text-3xl tabular-nums text-foreground">{value}</div>
    </div>
  );
}
