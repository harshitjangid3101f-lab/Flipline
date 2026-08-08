import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";

import { GameTable } from "@/components/game/GameTable";
import { Lobby } from "@/components/game/Lobby";
import { AVATAR_KEYS } from "@/components/game/avatars";
import { joinRoomFn } from "@/lib/game.functions";
import { getToken, loadProfile, saveProfile, useGameSync } from "@/lib/transport";

export const Route = createFileRoute("/room/$code")({
  head: () => ({
    meta: [
      { title: "FLIPLINE Room — Play with friends" },
      {
        name: "description",
        content:
          "Your FLIPLINE table. Share the room code, get ready and play the classic colour-and-number card game with up to 10 friends.",
      },
      { property: "og:title", content: "FLIPLINE Room — Play with friends" },
      {
        property: "og:description",
        content: "Share your FLIPLINE room code and play a fast colourful card round together.",
      },
    ],
  }),
  component: RoomPage,
});

function RoomPage() {
  const { code } = Route.useParams();
  const navigate = useNavigate();
  const roomCode = code.toUpperCase();
  const { view, status, error, pending, send, clearError } = useGameSync(roomCode);
  const joinRoom = useServerFn(joinRoomFn);

  const [seatError, setSeatError] = useState<string | null>(null);
  const [joinName, setJoinName] = useState("");
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    const profile = loadProfile();
    if (profile) setJoinName(profile.name);
  }, []);

  const onAction = useCallback(
    (input: Parameters<typeof send>[0]) => {
      clearError();
      void send(input);
    },
    [clearError, send],
  );

  const onLeave = useCallback(async () => {
    await send({ action: "leave" });
    await navigate({ to: "/" });
  }, [navigate, send]);

  const takeSeat = async () => {
    const trimmed = joinName.trim();
    if (!trimmed) {
      setSeatError("Enter a player name");
      return;
    }
    setJoining(true);
    setSeatError(null);
    const profile = loadProfile();
    const avatar = profile?.avatar && AVATAR_KEYS.includes(profile.avatar) ? profile.avatar : AVATAR_KEYS[0]!;
    saveProfile({ name: trimmed, avatar });
    try {
      const result = await joinRoom({ data: { code: roomCode, name: trimmed, avatar, token: getToken() } });
      if (!result.ok) setSeatError(result.error);
    } catch {
      setSeatError("Could not reach the game server");
    } finally {
      setJoining(false);
    }
  };

  if (!view) {
    return (
      <div className="room-bg flex min-h-[100dvh] flex-col items-center justify-center gap-3 px-6 text-center">
        <h1 className="logo-text font-display text-4xl font-black">FLIPLINE</h1>
        <p className="text-sm font-bold text-muted-foreground">
          {error ?? `Connecting to room ${roomCode}…`}
        </p>
        {error ? (
          <button
            type="button"
            onClick={() => navigate({ to: "/" })}
            className="rounded-2xl bg-primary px-5 py-3 text-sm font-black text-primary-foreground"
          >
            Back to home
          </button>
        ) : null}
      </div>
    );
  }

  if (!view.you) {
    return (
      <div className="room-bg flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-6">
        <h1 className="logo-text font-display text-4xl font-black">FLIPLINE</h1>
        <div className="w-full max-w-xs rounded-3xl border-2 border-border bg-card p-5 text-center">
          <p className="text-sm font-bold">
            Join room <span className="tracking-[0.3em]">{roomCode}</span>
          </p>
          <input
            value={joinName}
            maxLength={14}
            onChange={(e) => setJoinName(e.target.value)}
            placeholder="Your name"
            className="mt-3 w-full rounded-2xl border-2 border-input bg-background px-4 py-3 text-base font-bold outline-none focus:border-ring"
          />
          {seatError ? (
            <p role="alert" className="mt-2 text-xs font-bold text-destructive">
              {seatError}
            </p>
          ) : null}
          <button
            type="button"
            disabled={joining}
            onClick={takeSeat}
            className="mt-3 w-full rounded-2xl bg-primary py-3 text-sm font-black text-primary-foreground disabled:opacity-60"
          >
            {joining ? "Joining…" : "Take a seat"}
          </button>
          <button
            type="button"
            onClick={() => navigate({ to: "/" })}
            className="mt-3 text-xs font-bold text-muted-foreground underline"
          >
            Back to home
          </button>
        </div>
      </div>
    );
  }

  if (view.phase === "lobby") {
    return (
      <Lobby
        view={view}
        status={status}
        pending={pending}
        error={error}
        onAction={onAction}
        onLeave={onLeave}
      />
    );
  }

  return (
    <GameTable
      view={view}
      status={status}
      pending={pending}
      error={error}
      onAction={onAction}
      onLeave={onLeave}
    />
  );
}
