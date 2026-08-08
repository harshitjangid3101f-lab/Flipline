import { Check, Copy, LogOut, ShieldQuestion } from "lucide-react";
import { useState } from "react";

import { PlayerSeat } from "./PlayerSeat";
import type { PlayerView } from "@/lib/game/types";
import type { ActionInput, ConnectionStatus } from "@/lib/transport";
import { cn } from "@/lib/utils";

type Props = {
  view: PlayerView;
  status: ConnectionStatus;
  pending: boolean;
  error: string | null;
  onAction: (input: ActionInput) => void;
  onLeave: () => void;
};

export function Lobby({ view, status, pending, error, onAction, onLeave }: Props) {
  const [copied, setCopied] = useState(false);
  const me = view.players.find((p) => p.id === view.you?.id) ?? null;
  const everyoneReady = view.players.length >= 2 && view.players.every((p) => p.ready);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(view.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="room-bg min-h-[100dvh] w-full max-w-full overflow-x-hidden">
      <div className="safe-top mx-auto flex min-h-[100dvh] w-full max-w-md flex-col gap-4 px-4 pb-6">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 pt-2">
          <h1 className="logo-text font-display truncate text-3xl font-black">FLIPLINE</h1>
          <button
            type="button"
            onClick={onLeave}
            className="flex shrink-0 items-center gap-1 rounded-full bg-secondary px-3 py-2 text-xs font-bold"
          >
            <LogOut className="size-4" /> Leave
          </button>
        </header>

        <button
          type="button"
          onClick={copy}
          className="flex items-center justify-between gap-3 rounded-3xl border-2 border-border bg-card px-4 py-3 text-left active:scale-[0.99]"
        >
          <span className="min-w-0">
            <span className="block text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              Room code — tap to copy
            </span>
            <span className="font-display block text-3xl font-black tracking-[0.3em]">
              {view.code}
            </span>
          </span>
          {copied ? (
            <Check className="size-5 shrink-0 text-accent" />
          ) : (
            <Copy className="size-5 shrink-0 text-muted-foreground" />
          )}
        </button>

        <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
          <span className="text-muted-foreground">
            {view.players.length}/10 players · {status.toUpperCase()}
          </span>
          <span className="flex items-center gap-1 text-muted-foreground">
            <ShieldQuestion className="size-3.5" />
            +4 challenge {view.settings.challenge ? "on" : "off"}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {view.players.map((p) => (
            <div key={p.id} className="relative">
              <PlayerSeat player={p} isYou={p.id === me?.id} />
              <span
                className={cn(
                  "mt-1 block rounded-full py-0.5 text-center text-[10px] font-black",
                  p.ready ? "bg-accent/25 text-accent" : "bg-secondary text-muted-foreground",
                )}
              >
                {p.ready ? "READY" : "WAITING"}
              </span>
            </div>
          ))}
        </div>

        {error ? (
          <p role="alert" className="rounded-xl bg-destructive/20 px-3 py-2 text-xs font-bold text-destructive">
            {error}
          </p>
        ) : null}

        <div className="mt-auto grid gap-2">
          {me && !me.isHost ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => onAction({ action: "setReady", ready: !me.ready })}
              className={cn(
                "rounded-2xl py-4 text-base font-black",
                me.ready ? "bg-secondary" : "bg-accent text-accent-foreground",
              )}
            >
              {me.ready ? "Not ready" : "I'm ready"}
            </button>
          ) : null}
          {me?.isHost ? (
            <button
              type="button"
              disabled={pending || !everyoneReady}
              onClick={() => onAction({ action: "start" })}
              className="rounded-2xl bg-primary py-4 text-base font-black text-primary-foreground disabled:opacity-50"
            >
              {view.players.length < 2
                ? "Waiting for players…"
                : everyoneReady
                  ? "Start game"
                  : "Waiting for everyone to be ready"}
            </button>
          ) : (
            <p className="text-center text-xs font-bold text-muted-foreground">
              Waiting for the host to start…
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
