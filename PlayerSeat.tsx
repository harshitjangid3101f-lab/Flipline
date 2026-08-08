import { Crown, Wifi, WifiOff, Sparkles } from "lucide-react";
import { useRef } from "react";

import { avatarSrc } from "./avatars";
import { cn } from "@/lib/utils";
import type { PublicPlayer } from "@/lib/game/types";

type Props = {
  player: PublicPlayer;
  isCurrent?: boolean;
  isYou?: boolean;
  showHand?: boolean;
  onCatch?: () => void;
  compact?: boolean;
};

export function PlayerSeat({ player, isCurrent, isYou, onCatch, compact }: Props) {
  const oneCard = player.handCount === 1;
  const lastTapRef = useRef(0);
  const catchable = Boolean(onCatch && oneCard && !player.calledUno);

  const handleAvatarPointer = () => {
    if (!catchable) return;
    const now = Date.now();
    if (now - lastTapRef.current < 360) {
      lastTapRef.current = 0;
      onCatch?.();
      return;
    }
    lastTapRef.current = now;
  };

  return (
    <div
      className={cn(
        "player-seat relative flex min-w-0 flex-col items-center gap-1 rounded-2xl border px-2 py-1.5 transition-all",
        isCurrent ? "player-seat-active" : "border-white/10 bg-black/20",
        !player.connected && "opacity-60",
        oneCard && !player.calledUno && "player-seat-danger",
      )}
    >
      <div className="relative">
        <button
          type="button"
          aria-label={catchable ? `Double tap ${player.name} to catch UNO` : `${player.name} avatar`}
          onPointerDown={handleAvatarPointer}
          className={cn(
            "relative block rounded-full transition-transform active:scale-90",
            catchable && "cursor-pointer",
          )}
        >
          <span className="avatar-ring absolute -inset-1 rounded-full" />
          <img
            src={avatarSrc(player.avatar)}
            alt={`${player.name} avatar`}
            width={512}
            height={512}
            loading="lazy"
            className={cn(
              "relative rounded-full border-2 border-white/30 bg-slate-900 object-cover shadow-xl",
              compact ? "size-10" : "size-14",
            )}
          />
        </button>
        {player.isHost ? (
          <Crown className="absolute -right-2 -top-2 size-5 rounded-full bg-slate-950 p-1 text-yellow-300" />
        ) : null}
        <span
          className={cn(
            "absolute -bottom-1 -right-1 rounded-full border-2 border-slate-950 bg-indigo-500 px-1.5 text-[10px] font-black leading-4 text-white",
            oneCard && "bg-red-500",
          )}
        >
          {player.handCount}
        </span>
      </div>

      <div className="flex max-w-[7rem] items-center gap-1">
        <span className="truncate text-[11px] font-extrabold text-white drop-shadow">
          {player.name}{isYou ? " (you)" : ""}
        </span>
        {player.connected ? <Wifi className="size-3 text-emerald-300" /> : <WifiOff className="size-3 text-white/40" />}
      </div>

      {oneCard ? (
        player.calledUno ? (
          <span className="rounded-full bg-yellow-300 px-2 py-0.5 text-[10px] font-black text-black shadow-lg">
            UNO!
          </span>
        ) : catchable ? (
          <span className="flex items-center gap-1 rounded-full bg-red-500/90 px-2 py-0.5 text-[9px] font-black text-white shadow-lg">
            <Sparkles className="size-3" /> DOUBLE-TAP
          </span>
        ) : (
          <span className="text-[10px] font-bold text-white/60">1 CARD</span>
        )
      ) : null}
    </div>
  );
}
