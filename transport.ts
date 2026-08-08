import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";

import { gameActionFn, getStateFn } from "./game.functions";
import type { PlayerView } from "./game/types";

export type ConnectionStatus = "connected" | "syncing" | "reconnecting" | "disconnected";

const TOKEN_KEY = "flipline.token";
const PROFILE_KEY = "flipline.profile";

export function getToken(): string {
  if (typeof window === "undefined") return "";
  let token = localStorage.getItem(TOKEN_KEY);
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem(TOKEN_KEY, token);
  }
  return token;
}

export type Profile = { name: string; avatar: string };

export function loadProfile(): Profile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? (JSON.parse(raw) as Profile) : null;
  } catch {
    return null;
  }
}

export function saveProfile(profile: Profile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export function newActionId() {
  return crypto.randomUUID();
}

export type ActionInput = {
  action:
    | "setReady"
    | "start"
    | "play"
    | "draw"
    | "pass"
    | "uno"
    | "catch"
    | "challenge"
    | "playAgain"
    | "backToLobby"
    | "leave";
  cardId?: string;
  color?: "red" | "yellow" | "green" | "blue" | null;
  declareUno?: boolean;
  ready?: boolean;
  targetId?: string;
  doChallenge?: boolean;
  actionId?: string;
};

/**
 * Transport layer: HTTP polling today, swappable for sockets later.
 * The engine and UI only ever see the authoritative `PlayerView`.
 */
export function useGameSync(code: string) {
  const fetchState = useServerFn(getStateFn);
  const sendAction = useServerFn(gameActionFn);

  const [view, setView] = useState<PlayerView | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("syncing");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const revisionRef = useRef(0);
  const failuresRef = useRef(0);
  const inFlightRef = useRef(false);

  const apply = useCallback((next: PlayerView) => {
    // Stale-state protection: never regress the authoritative revision.
    if (next.revision < revisionRef.current) return;
    revisionRef.current = next.revision;
    setView(next);
  }, []);

  const sync = useCallback(
    async (soft = true) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      if (!soft) setStatus("syncing");
      try {
        const result = await fetchState({ data: { code, token: getToken() } });
        if (result.ok) {
          apply(result.data);
          failuresRef.current = 0;
          setStatus("connected");
        } else {
          setError(result.error);
          setStatus("disconnected");
        }
      } catch {
        failuresRef.current += 1;
        setStatus(failuresRef.current > 3 ? "disconnected" : "reconnecting");
      } finally {
        inFlightRef.current = false;
      }
    },
    [apply, code, fetchState],
  );

  const send = useCallback(
    async (input: ActionInput) => {
      if (pending) return null;
      setPending(true);
      setError(null);
      setStatus("syncing");
      const actionId = input.actionId ?? newActionId();
      try {
        const result = await sendAction({
          data: { ...input, actionId, code, token: getToken() },
        });
        if (result.ok) {
          if (result.data) apply(result.data);
          setStatus("connected");
          return result.data ?? null;
        }
        setError(result.error);
        setStatus("connected");
        void sync();
        return null;
      } catch {
        setStatus("reconnecting");
        void sync(false);
        return null;
      } finally {
        setPending(false);
      }
    },
    [apply, code, pending, sendAction, sync],
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;

    const loop = async () => {
      if (cancelled) return;
      if (!document.hidden) await sync();
      const delay = document.hidden ? 8000 : failuresRef.current > 0 ? 2500 : 1200;
      timer = setTimeout(loop, delay);
    };
    void loop();

    const onVisible = () => {
      if (!document.hidden) void sync(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [sync]);

  return { view, status, error, pending, send, resync: sync, clearError: () => setError(null) };
}
