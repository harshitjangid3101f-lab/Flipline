import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  HelpCircle,
  LogOut,
  Menu,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  Swords,
  Users,
  Volume2,
} from "lucide-react";

import { PlayerSeat } from "./PlayerSeat";
import { FACE_DOWN, PlayingCard, cardLabel } from "./PlayingCard";
import { avatarSrc } from "./avatars";
import { canPlay } from "@/lib/game/engine";
import type { Card, PlayerView } from "@/lib/game/types";
import type { ActionInput, ConnectionStatus } from "@/lib/transport";
import { cn } from "@/lib/utils";

const COLORS = ["red", "yellow", "green", "blue"] as const;
type Colour = (typeof COLORS)[number];

const STATUS_TEXT: Record<ConnectionStatus, string> = {
  connected: "CONNECTED",
  syncing: "SYNCING",
  reconnecting: "RECONNECTING",
  disconnected: "DISCONNECTED",
};

type Props = {
  view: PlayerView;
  status: ConnectionStatus;
  pending: boolean;
  error: string | null;
  onAction: (input: ActionInput) => void;
  onLeave: () => void;
};

export function GameTable({ view, status, pending, error, onAction, onLeave }: Props) {
  const me = view.you;
  const hand = me?.hand ?? [];
  const myPlayer = view.players.find((p) => p.id === me?.id) ?? null;
  const isMyTurn = view.currentPlayerId === me?.id && view.phase === "playing";
  const opponents = view.players.filter((p) => p.id !== me?.id);
  const [selected, setSelected] = useState<string | null>(null);
  const [wildCard, setWildCard] = useState<Card | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const lastEventRef = useRef(0);

  const challengeMine = view.pendingChallenge?.targetId === me?.id;
  const unoMine = view.unoState?.playerId === me?.id && !view.unoState.called && myPlayer?.handCount === 1;
  const catchSeconds = view.unoState
    ? Math.max(0, (view.unoState.catchWindowUntil - view.serverTime) / 1000)
    : 0;

  useEffect(() => {
    const latest = view.events[view.events.length - 1];
    if (!latest || latest.id === lastEventRef.current) return;
    lastEventRef.current = latest.id;
    if (["skip", "reverse", "draw2", "wild4", "penalty", "challenge", "reshuffle", "uno", "win", "catch"].includes(latest.kind)) {
      setBanner(latest.text);
      const timer = setTimeout(() => setBanner(null), 2200);
      return () => clearTimeout(timer);
    }
  }, [view.events]);

  const playable = useMemo(() => {
    const result = new Set<string>();
    if (!isMyTurn || view.pendingChallenge) return result;
    for (const card of hand) {
      if (view.pendingDrawCardId && card.id !== view.pendingDrawCardId) continue;
      const rest = hand.filter((c) => c.id !== card.id);
      if (canPlay(card, view.topCard, view.activeColor, rest)) result.add(card.id);
    }
    return result;
  }, [hand, isMyTurn, view.activeColor, view.pendingChallenge, view.pendingDrawCardId, view.topCard]);

  const play = (card: Card, colour?: Colour) => {
    if (card.color === "wild" && !colour) {
      setWildCard(card);
      return;
    }
    setWildCard(null);
    setSelected(null);
    onAction({ action: "play", cardId: card.id, color: colour ?? null, declareUno: false });
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(view.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // Clipboard may be unavailable on insecure previews.
    }
  };

  const positions = opponents.length === 1 ? ["top"] : opponents.length === 2 ? ["left", "right"] : ["left", "top", "right"];
  const recentEvents = view.events.slice(-5).reverse();

  return (
    <div className="flipline-shell relative h-[100dvh] w-full overflow-hidden text-white touch-manipulation">
      <div className="arena-backdrop pointer-events-none absolute inset-0" />
      <div className="arena-vignette pointer-events-none absolute inset-0" />
      <div className="arena-stars pointer-events-none absolute inset-0" />

      {/* Top HUD */}
      <header className="absolute inset-x-0 top-0 z-50 flex items-start justify-between px-5 pt-4">
        <div className="flex flex-col gap-3">
          <button onClick={copyCode} className="hud-box room-box flex items-center gap-3 text-left">
            <div>
              <div className="hud-kicker">ROOM CODE</div>
              <div className="room-code">{view.code}</div>
            </div>
            {copied ? <Check className="size-5 text-emerald-300" /> : <Copy className="size-5 text-white/70" />}
          </button>
          <div className="hud-box flex w-fit items-center gap-3">
            <Users className="size-4" />
            <span className="font-black">{view.players.length}/4</span>
            <span className="hud-divider" />
            <span className="font-black tracking-wide">CLASSIC</span>
          </div>
        </div>

        <div className="absolute left-1/2 top-4 flex -translate-x-1/2 flex-col items-center">
          <div className="player-nameplate">{opponents[1]?.name ?? opponents[0]?.name ?? "ShadowStrike"}</div>
          <div className="hero-avatar-wrap">
            <img src={avatarSrc(opponents[1]?.avatar ?? opponents[0]?.avatar ?? "fox")} alt="" className="hero-avatar" />
            <span className="hero-count">{opponents[1]?.handCount ?? opponents[0]?.handCount ?? 7}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hud-icon-row">
            <button className="hud-icon" aria-label="Chat"><MessageCircle /></button>
            <button className="hud-icon" aria-label="Sound"><Volume2 /></button>
            <button className="hud-icon" aria-label="Help"><HelpCircle /></button>
            <button className="hud-icon" aria-label="Menu"><Menu /></button>
            <button onClick={onLeave} className="hud-icon" aria-label="Leave"><LogOut /></button>
          </div>
          <div className={cn("connection-pill", status !== "connected" && "connection-warn")}>
            {status !== "connected" && <RefreshCw className="size-3 animate-spin" />}
            <span>{STATUS_TEXT[status]}</span>
          </div>
        </div>
      </header>

      <main className="relative z-10 h-full w-full">
        {/* Rule panel */}
        <section className="reference-panel rule-panel">
          <div className="panel-title">RULE:</div>
          <p>WILD +4 CAN BE PLAYED<br />ON ANY CARD/COLOR</p>
          <div className="challenge-badge">+4 CHALLENGE: {view.settings.challenge ? "ON" : "OFF"}</div>
        </section>

        {/* 3D table */}
        <div className="reference-table" aria-hidden="true">
          <div className="table-neon-ring ring-one" />
          <div className="table-neon-ring ring-two" />
          <div className="table-neon-ring ring-three" />
          <div className="table-core" />
          <div className="table-logo">FLIPLINE</div>
          <div className="table-rune rune-a">✦</div>
          <div className="table-rune rune-b">◇</div>
          <div className="table-rune rune-c">龍</div>
        </div>

        {/* Opponent seats */}
        <div className="absolute inset-0 z-30">
          {opponents.map((p, i) => (
            <div key={p.id} className={cn("reference-seat", positions[i % positions.length])}>
              <PlayerSeat
                player={p}
                isCurrent={p.id === view.currentPlayerId}
                compact={false}
                onCatch={
                  view.phase === "playing" &&
                  view.unoState?.playerId === p.id &&
                  !view.unoState.called
                    ? () => onAction({ action: "catch", targetId: p.id })
                    : undefined
                }
              />
            </div>
          ))}
        </div>

        {/* Center piles */}
        <div className="center-piles absolute left-1/2 top-[55%] z-40 flex -translate-x-1/2 -translate-y-1/2 items-center gap-7">
          <button
            type="button"
            disabled={!isMyTurn || pending || !!view.pendingDrawCardId || !!view.pendingChallenge}
            onClick={() => onAction({ action: "draw" })}
            className={cn("center-deck", !isMyTurn && "opacity-75")}
          >
            <span className="deck-layer layer-a" />
            <span className="deck-layer layer-b" />
            <PlayingCard card={FACE_DOWN} faceDown />
            <span className="center-count">{view.drawPileCount}</span>
          </button>

          <div className="discard-zone">
            <div className="active-color-pill reference-active-color">
              <span className="size-3 rounded-full border border-white/80" style={{ backgroundColor: `var(--suit-${view.activeColor ?? "wild"})` }} />
              <span>{view.activeColor ?? "—"}</span>
            </div>
            <div key={view.topCard?.id} className="reference-top-card animate-play-in">
              {view.topCard ? <PlayingCard card={view.topCard} /> : null}
            </div>
            <div className="turn-pill reference-turn-pill">
              {view.phase === "ended" ? "ROUND OVER" : isMyTurn ? "YOUR TURN" : `${view.players.find((p) => p.id === view.currentPlayerId)?.name ?? "…"}'S TURN`}
            </div>
          </div>
        </div>

        {banner && <div className="event-banner reference-banner animate-pop">{banner}</div>}

        {/* One-card warning */}
        {unoMine && (
          <section className="one-card-alert">
            <div className="alert-title"><span>1</span> CARD LEFT! <b>!</b></div>
            <div className="alert-subtitle">Don't forget to call UNO!</div>
            <div className="alert-progress"><span style={{ width: `${Math.min(100, (catchSeconds / 4) * 100)}%` }} /></div>
            <div className="alert-time">{catchSeconds.toFixed(1)}s</div>
          </section>
        )}

        {/* Catch help */}
        <section className="reference-panel catch-panel">
          <div className="panel-title">HOW TO CATCH</div>
          <div className="catch-content">
            <p>DOUBLE TAP on<br />any player's avatar<br />to catch if they<br />forgot to call UNO!</p>
            <div className="double-tap-icon"><span>☝</span><i>×2</i></div>
          </div>
        </section>

        {/* Event log */}
        <section className="reference-panel event-panel">
          <div className="panel-title">EVENT LOG</div>
          <div className="event-list">
            {recentEvents.length ? recentEvents.map((event) => <div key={event.id}>{event.text}</div>) : <div>Waiting for game events…</div>}
          </div>
          {view.unoState?.playerId && <div className="uno-required">UNO is {view.unoState.called ? "called" : "required"}! <b>{view.unoState.called ? "✓" : "!"}</b></div>}
        </section>

        {/* Your player */}
        <div className="your-player">
          <div className="your-label">You</div>
          <div className={cn("your-avatar-frame", isMyTurn && "your-turn-glow")}>
            {myPlayer && <img src={avatarSrc(myPlayer.avatar)} alt="" className="your-avatar" />}
            <span>{myPlayer?.handCount ?? hand.length}</span>
          </div>
        </div>

        {/* Hand */}
        <div className="reference-hand absolute bottom-[2.5%] left-1/2 z-50 flex -translate-x-1/2 items-end justify-center">
          {hand.map((card, index) => {
            const isPlayable = playable.has(card.id);
            const isSelected = selected === card.id;
            return (
              <button
                key={card.id}
                type="button"
                aria-label={`${cardLabel(card)}${isPlayable ? ", playable" : ", not playable"}`}
                onClick={() => {
                  if (!isPlayable) return;
                  if (isSelected) play(card);
                  else setSelected(card.id);
                }}
                className={cn("reference-hand-card", index > 0 && "-ml-6", isSelected && "-translate-y-7 z-50", !isPlayable && "brightness-50 saturate-50")}
                style={{ zIndex: isSelected ? 50 : index }}
              >
                <PlayingCard card={card} dim={!isPlayable} />
              </button>
            );
          })}
        </div>

        {/* UNO button */}
        <div className="uno-control">
          <button
            type="button"
            onClick={() => onAction({ action: "uno" })}
            disabled={!unoMine || pending}
            className={cn("reference-uno-button", !unoMine && "uno-disabled")}
          >
            <span>UNO!</span>
          </button>
          <div className="uno-call-caption">{unoMine ? "You can call UNO!" : "UNO button"}</div>
        </div>

        {view.pendingDrawCardId && <button type="button" onClick={() => onAction({ action: "pass" })} disabled={pending} className="game-action reference-pass">PASS</button>}

        {/* Portrait guard */}
        <div className="portrait-warning fixed inset-0 z-[100] hidden items-center justify-center bg-[#080718]/95 p-8 text-center">
          <div className="animate-pop"><div className="rotate-phone">⟲</div><h2 className="font-display text-3xl font-black">ROTATE TO LANDSCAPE</h2><p className="mt-2 text-sm text-white/60">FLIPLINE is designed as a horizontal 3D arena.</p></div>
        </div>
      </main>

      {error && <div className="fixed bottom-20 left-1/2 z-[120] -translate-x-1/2 rounded-xl bg-red-500/90 px-4 py-2 text-xs font-black shadow-xl">{error}</div>}

      {wildCard ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#050512]/85 px-6 backdrop-blur-md">
          <div className="anime-modal animate-pop w-full max-w-sm rounded-3xl p-5 text-center">
            <div className="text-xs font-black tracking-[0.3em] text-white/50">WILD POWER</div>
            <h2 className="mt-1 font-display text-3xl font-black">CHOOSE YOUR COLOUR</h2>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {COLORS.map((colour) => <button key={colour} type="button" onClick={() => play(wildCard, colour)} className="h-16 rounded-2xl border-2 border-white/20 text-sm font-black uppercase shadow-xl active:scale-95" style={{ backgroundColor: `var(--suit-${colour})`, color: colour === "yellow" ? "#111" : "white" }}>{colour}</button>)}
            </div>
            <button type="button" onClick={() => setWildCard(null)} className="mt-4 text-xs font-bold text-white/50 underline">Cancel</button>
          </div>
        </div>
      ) : null}

      {challengeMine ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#050512]/85 px-6 backdrop-blur-md">
          <div className="anime-modal animate-pop w-full max-w-sm rounded-3xl p-6 text-center">
            <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-yellow-300 text-black shadow-[0_0_30px_rgba(255,220,60,.6)]"><Swords /></div>
            <h2 className="font-display text-2xl font-black">WILD +4 CHALLENGE</h2>
            <p className="mt-2 text-xs leading-5 text-white/65">Challenge the +4 or accept it. FLIPLINE still allows +4 on any card.</p>
            <div className="mt-5 grid gap-2">
              <button type="button" disabled={pending} onClick={() => onAction({ action: "challenge", doChallenge: true })} className="game-action">CHALLENGE</button>
              <button type="button" disabled={pending} onClick={() => onAction({ action: "challenge", doChallenge: false })} className="game-action secondary-action">ACCEPT +4</button>
            </div>
          </div>
        </div>
      ) : null}

      {view.phase === "ended" ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#050512]/90 px-5 backdrop-blur-md">
          <div className="anime-modal animate-pop w-full max-w-sm rounded-3xl p-6 text-center">
            <div className="text-yellow-200 text-sm font-black tracking-[0.3em]">ROUND COMPLETE</div>
            <h2 className="logo-text font-display mt-1 text-4xl font-black">{view.players.find((p) => p.id === view.winnerId)?.name ?? "Nobody"} WINS!</h2>
            <div className="mt-4 space-y-2 text-left">{view.players.map((p) => <div key={p.id} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-sm"><span>{p.name}</span><span className="font-black">{p.handCount} cards · {p.score} wins</span></div>)}</div>
            {myPlayer?.isHost ? <div className="mt-5 grid gap-2"><button type="button" disabled={pending} onClick={() => onAction({ action: "playAgain" })} className="game-action">PLAY AGAIN</button><button type="button" disabled={pending} onClick={() => onAction({ action: "backToLobby" })} className="game-action secondary-action">ROOM</button></div> : <p className="mt-4 text-xs text-white/50">Waiting for the host…</p>}
          </div>
        </div>
      ) : null}
    </div>
  );
}
