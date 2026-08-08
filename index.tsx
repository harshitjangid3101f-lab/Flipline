import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";

import { AVATAR_KEYS, avatarSrc } from "@/components/game/avatars";
import { FACE_DOWN, PlayingCard } from "@/components/game/PlayingCard";
import { createRoomFn, joinRoomFn } from "@/lib/game.functions";
import { getToken, loadProfile, saveProfile } from "@/lib/transport";
import { cn } from "@/lib/utils";
import type { Card } from "@/lib/game/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FLIPLINE — Online Multiplayer Card Game" },
      {
        name: "description",
        content:
          "Play FLIPLINE, a fast colourful online card game. Create a private room, share the code and battle 2–10 friends on any phone.",
      },
      { property: "og:title", content: "FLIPLINE — Online Multiplayer Card Game" },
      {
        property: "og:description",
        content: "Create a private room, share the code and play FLIPLINE with 2–10 friends.",
      },
    ],
  }),
  component: Home,
});

const HERO_CARDS: Card[] = [
  { id: "h1", color: "red", kind: "number", value: 7 },
  { id: "h2", color: "yellow", kind: "reverse", value: null },
  { id: "h3", color: "wild", kind: "wild4", value: null },
  { id: "h4", color: "green", kind: "draw2", value: null },
  { id: "h5", color: "blue", kind: "skip", value: null },
];

function Home() {
  const navigate = useNavigate();
  const createRoom = useServerFn(createRoomFn);
  const joinRoom = useServerFn(joinRoomFn);

  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState(AVATAR_KEYS[0]!);
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState(true);
  const [mode, setMode] = useState<"create" | "join">("create");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const profile = loadProfile();
    if (profile) {
      setName(profile.name);
      if (AVATAR_KEYS.includes(profile.avatar)) setAvatar(profile.avatar);
    }
  }, []);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Enter a player name");
      return;
    }
    if (mode === "join" && code.trim().length < 4) {
      setError("Enter the room code");
      return;
    }
    setBusy(true);
    setError(null);
    saveProfile({ name: trimmed, avatar });
    try {
      const result =
        mode === "create"
          ? await createRoom({ data: { name: trimmed, avatar, token: getToken(), challenge } })
          : await joinRoom({
              data: { name: trimmed, avatar, token: getToken(), code: code.trim().toUpperCase() },
            });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      await navigate({ to: "/room/$code", params: { code: result.data.code } });
    } catch {
      setError("Could not reach the game server. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="room-bg min-h-[100dvh] w-full max-w-full overflow-x-hidden">
      <main className="safe-top mx-auto flex min-h-[100dvh] w-full max-w-md flex-col gap-5 px-4 pb-8">
        <section className="pt-6 text-center">
          <h1 className="logo-text font-display text-5xl font-black leading-none sm:text-6xl">
            FLIPLINE
          </h1>
          <p className="mt-2 text-sm font-bold text-muted-foreground">
            Match the colour. Match the number. Flip the line.
          </p>
          <div className="mt-5 flex justify-center">
            {HERO_CARDS.map((card, i) => (
              <div
                key={card.id}
                className="animate-pop h-24 w-16 -ml-5 first:ml-0"
                style={{
                  transform: `rotate(${(i - 2) * 9}deg) translateY(${Math.abs(i - 2) * 5}px)`,
                  animationDelay: `${i * 70}ms`,
                  zIndex: i,
                }}
              >
                <PlayingCard card={card} />
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border-2 border-border bg-card p-4">
          <div className="mb-3 grid grid-cols-2 gap-1 rounded-2xl bg-secondary p-1">
            {(["create", "join"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  "rounded-xl py-2 text-sm font-black capitalize",
                  mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                )}
              >
                {m === "create" ? "Create room" : "Join room"}
              </button>
            ))}
          </div>

          <label className="block text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
            Your name
            <input
              value={name}
              maxLength={14}
              onChange={(e) => setName(e.target.value)}
              placeholder="Player one"
              className="mt-1 w-full rounded-2xl border-2 border-input bg-background px-4 py-3 text-base font-bold normal-case tracking-normal text-foreground outline-none focus:border-ring"
            />
          </label>

          <p className="mt-3 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
            Pick an avatar
          </p>
          <div className="mt-2 grid grid-cols-6 gap-2">
            {AVATAR_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                aria-label={`Avatar ${key}`}
                aria-pressed={avatar === key}
                onClick={() => setAvatar(key)}
                className={cn(
                  "rounded-full border-2 p-0.5 transition-transform active:scale-95",
                  avatar === key
                    ? "border-[var(--gold)] shadow-[var(--shadow-glow)]"
                    : "border-transparent opacity-70",
                )}
              >
                <img
                  src={avatarSrc(key)}
                  alt=""
                  width={512}
                  height={512}
                  loading="lazy"
                  className="size-full rounded-full bg-secondary"
                />
              </button>
            ))}
          </div>

          {mode === "join" ? (
            <label className="mt-3 block text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              Room code
              <input
                value={code}
                maxLength={8}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="ABC12"
                className="mt-1 w-full rounded-2xl border-2 border-input bg-background px-4 py-3 text-center text-2xl font-black tracking-[0.3em] text-foreground outline-none focus:border-ring"
              />
            </label>
          ) : (
            <label className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-3">
              <span className="text-xs font-bold">
                Wild +4 challenge
                <span className="block font-normal text-muted-foreground">
                  Next player may challenge an illegal +4
                </span>
              </span>
              <input
                type="checkbox"
                checked={challenge}
                onChange={(e) => setChallenge(e.target.checked)}
                className="size-6 shrink-0 accent-[var(--gold)]"
              />
            </label>
          )}

          {error ? (
            <p role="alert" className="mt-3 text-xs font-bold text-destructive">
              {error}
            </p>
          ) : null}

          <button
            type="button"
            disabled={busy}
            onClick={submit}
            className="mt-4 w-full rounded-2xl bg-primary py-4 text-base font-black text-primary-foreground disabled:opacity-60"
          >
            {busy ? "Dealing…" : mode === "create" ? "Create room" : "Join room"}
          </button>
        </section>

        <section className="rounded-3xl border-2 border-border bg-card/70 p-4">
          <h2 className="font-display text-base font-black">How a round plays</h2>
          <ul className="mt-2 space-y-1 text-xs font-semibold text-muted-foreground">
            <li>Everyone gets 7 cards; match the top card by colour, number or action.</li>
            <li>No match? Draw one card — play it right away or pass.</li>
            <li>Skip, reverse, +2, wild and wild +4 all work the classic way.</li>
            <li>Down to one card? Hit FLIP! before someone catches you.</li>
          </ul>
          <div className="mt-3 flex justify-center gap-1 opacity-70">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 w-9">
                <PlayingCard card={{ ...FACE_DOWN, id: `back-${i}` }} faceDown />
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
