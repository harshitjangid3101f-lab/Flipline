import {
  callUno,
  catchUno,
  createLobby,
  currentPlayer,
  drawCard,
  GameError,
  logEvent,
  makePlayer,
  passTurn,
  playCard,
  resolveChallenge,
  startGame,
  toPlayerView,
} from "./engine";
import type { GameState, PlayerView, RoomSettings } from "./types";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_RETRIES = 6;
const IDLE_MS = 25_000;

function randomCode(len = 5) {
  let out = "";
  for (let i = 0; i < len; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

function randomId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

type Row = { id: string; code: string; revision: number; state: GameState };

async function loadRow(code: string): Promise<Row> {
  const db = await admin();
  const { data, error } = await db
    .from("fliphouse_rooms")
    .select("id, code, revision, state")
    .eq("code", code.toUpperCase())
    .maybeSingle();
  if (error) throw new GameError("Could not reach the game server");
  if (!data) throw new GameError("Room not found");
  return data as unknown as Row;
}

function markPresence(state: GameState) {
  const now = Date.now();
  for (const p of state.players) {
    p.connected = now - p.lastSeen < IDLE_MS;
  }
}

function view(state: GameState, revision: number, token: string | null): PlayerView {
  markPresence(state);
  const playerId = token ? (state.tokens[token] ?? null) : null;
  return toPlayerView(state, revision, playerId);
}

/**
 * Authoritative mutation with optimistic-concurrency retry.
 * Every accepted mutation bumps `revision` exactly once.
 */
async function mutate(
  code: string,
  token: string | null,
  actionId: string | null,
  fn: (state: GameState, playerId: string | null) => void,
): Promise<PlayerView> {
  const db = await admin();
  for (let attempt = 0; attempt < MAX_RETRIES; attempt += 1) {
    const row = await loadRow(code);
    const state: GameState = JSON.parse(JSON.stringify(row.state));
    const playerId = token ? (state.tokens[token] ?? null) : null;

    if (actionId && state.processed.includes(actionId)) {
      return view(state, row.revision, token);
    }

    fn(state, playerId);

    if (playerId) {
      const me = state.players.find((p) => p.id === playerId);
      if (me) me.lastSeen = Date.now();
    }
    if (actionId) {
      state.processed = [...state.processed, actionId].slice(-80);
    }
    state.updatedAt = Date.now();
    markPresence(state);

    const nextRevision = row.revision + 1;
    const { data, error } = await db
      .from("fliphouse_rooms")
      .update({
        state: state as never,
        revision: nextRevision,
        phase: state.phase,
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id)
      .eq("revision", row.revision)
      .select("id")
      .maybeSingle();

    if (error) throw new GameError("Could not save the move, try again");
    if (data) return toPlayerView(state, nextRevision, playerId);
    // Someone else wrote first — reload and replay the action.
  }
  throw new GameError("The table is busy, try again");
}

export async function createRoom(input: {
  name: string;
  avatar: string;
  token: string;
  challenge: boolean;
}) {
  const db = await admin();
  const settings: RoomSettings = { challenge: input.challenge, unoPenalty: 2 };
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = randomCode();
    const state = createLobby(code, settings);
    const playerId = randomId();
    state.players.push(makePlayer(playerId, input.name, input.avatar, true));
    state.tokens[input.token] = playerId;
    logEvent(state, "lobby", `${input.name} created the table`);
    const { data, error } = await db
      .from("fliphouse_rooms")
      .insert({ code, state: state as never, phase: "lobby", revision: 1 })
      .select("id, revision")
      .maybeSingle();
    if (!error && data) {
      return { code, view: toPlayerView(state, data.revision, playerId) };
    }
    if (error && !`${error.message}`.includes("duplicate")) {
      throw new GameError("Could not create the table");
    }
  }
  throw new GameError("Could not create the table, try again");
}

export async function joinRoom(input: {
  code: string;
  name: string;
  avatar: string;
  token: string;
}) {
  return mutate(input.code, input.token, null, (state) => {
    const existing = state.tokens[input.token];
    if (existing && state.players.some((p) => p.id === existing)) {
      const me = state.players.find((p) => p.id === existing)!;
      me.name = input.name || me.name;
      me.avatar = input.avatar || me.avatar;
      me.connected = true;
      return;
    }
    if (state.phase !== "lobby") throw new GameError("That game has already started");
    if (state.players.length >= 10) throw new GameError("This table is full");
    if (
      state.players.some((p) => p.name.toLowerCase() === input.name.trim().toLowerCase())
    ) {
      throw new GameError("That name is taken in this room");
    }
    const playerId = randomId();
    state.players.push(makePlayer(playerId, input.name, input.avatar, false));
    state.players[state.players.length - 1]!.ready = false;
    state.tokens[input.token] = playerId;
    logEvent(state, "lobby", `${input.name} joined the table`);
  });
}

export async function getState(code: string, token: string | null): Promise<PlayerView> {
  const row = await loadRow(code);
  const state: GameState = row.state;
  const playerId = token ? (state.tokens[token] ?? null) : null;
  // Refresh presence lazily so polling doesn't create write traffic or revisions.
  if (playerId) {
    const me = state.players.find((p) => p.id === playerId);
    if (me && Date.now() - me.lastSeen > 8_000) {
      me.lastSeen = Date.now();
      const db = await admin();
      await db
        .from("fliphouse_rooms")
        .update({ state: state as never })
        .eq("id", row.id)
        .eq("revision", row.revision);
    }
  }
  return view(state, row.revision, token);
}

function requirePlayer(state: GameState, playerId: string | null) {
  const me = state.players.find((p) => p.id === playerId);
  if (!me) throw new GameError("You are not seated at this table");
  return me;
}

export function actions() {
  return {
    setReady: (code: string, token: string, ready: boolean) =>
      mutate(code, token, null, (state, id) => {
        const me = requirePlayer(state, id);
        if (state.phase !== "lobby") throw new GameError("The game already started");
        me.ready = ready;
      }),

    start: (code: string, token: string, actionId: string) =>
      mutate(code, token, actionId, (state, id) => {
        const me = requirePlayer(state, id);
        if (!me.isHost) throw new GameError("Only the host can start the game");
        if (state.phase === "playing") throw new GameError("The game is already running");
        if (state.players.some((p) => !p.ready)) throw new GameError("Everyone must be ready");
        startGame(state);
      }),

    play: (
      code: string,
      token: string,
      actionId: string,
      cardId: string,
      color: string | null,
      declareUno: boolean,
    ) =>
      mutate(code, token, actionId, (state, id) => {
        const me = requirePlayer(state, id);
        playCard(state, me.id, cardId, color, declareUno);
      }),

    draw: (code: string, token: string, actionId: string) =>
      mutate(code, token, actionId, (state, id) => {
        const me = requirePlayer(state, id);
        drawCard(state, me.id);
      }),

    pass: (code: string, token: string, actionId: string) =>
      mutate(code, token, actionId, (state, id) => {
        const me = requirePlayer(state, id);
        passTurn(state, me.id);
      }),

    uno: (code: string, token: string, actionId: string) =>
      mutate(code, token, actionId, (state, id) => {
        const me = requirePlayer(state, id);
        callUno(state, me.id);
      }),

    catch: (code: string, token: string, actionId: string, targetId: string) =>
      mutate(code, token, actionId, (state, id) => {
        const me = requirePlayer(state, id);
        catchUno(state, me.id, targetId);
      }),

    challenge: (code: string, token: string, actionId: string, doChallenge: boolean) =>
      mutate(code, token, actionId, (state, id) => {
        const me = requirePlayer(state, id);
        resolveChallenge(state, me.id, doChallenge);
      }),

    playAgain: (code: string, token: string, actionId: string) =>
      mutate(code, token, actionId, (state, id) => {
        const me = requirePlayer(state, id);
        if (!me.isHost) throw new GameError("Only the host can deal a new round");
        if (state.phase !== "ended") throw new GameError("Finish this round first");
        startGame(state);
      }),

    backToLobby: (code: string, token: string, actionId: string) =>
      mutate(code, token, actionId, (state, id) => {
        const me = requirePlayer(state, id);
        if (!me.isHost) throw new GameError("Only the host can return to the lobby");
        state.phase = "lobby";
        state.winnerId = null;
        state.pendingChallenge = null;
        state.pendingDraw = null;
        state.unoState = null;
        state.discard = [];
        state.deck = [];
        state.activeColor = null;
        for (const p of state.players) {
          p.hand = [];
          p.calledUno = false;
          p.ready = p.isHost;
        }
        logEvent(state, "lobby", "Back to the lobby");
      }),

    leave: (code: string, token: string) =>
      mutate(code, token, null, (state, id) => {
        const idx = state.players.findIndex((p) => p.id === id);
        if (idx === -1) return;
        const me = state.players[idx]!;
        // Return their cards so the deck stays complete.
        state.deck = [...state.deck, ...me.hand];
        me.hand = [];
        const wasCurrent = currentPlayer(state)?.id === me.id;
        state.players.splice(idx, 1);
        delete state.tokens[token];
        logEvent(state, "lobby", `${me.name} left the table`);
        if (me.isHost && state.players.length) state.players[0]!.isHost = true;
        if (state.players.length < 2 && state.phase === "playing") {
          state.phase = "ended";
          state.winnerId = state.players[0]?.id ?? null;
          logEvent(state, "win", "Not enough players — round ended");
        } else if (state.phase === "playing") {
          if (state.turnIndex >= state.players.length || (wasCurrent && idx <= state.turnIndex)) {
            state.turnIndex = state.turnIndex % state.players.length;
          }
          if (state.pendingChallenge) state.pendingChallenge = null;
          if (state.pendingDraw?.playerId === me.id) state.pendingDraw = null;
        }
      }),
  };
}
