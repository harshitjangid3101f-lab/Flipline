import type { Card, CardColor, GameState, PlayerState, PlayerView, RoomSettings } from "./types";

export const COLORS: Exclude<CardColor, "wild">[] = ["red", "yellow", "green", "blue"];
export const AVATARS = ["fox", "panda", "cat", "robot", "frog", "owl", "shark", "bear"] as const;

export class GameError extends Error {}

function fail(message: string): never {
  throw new GameError(message);
}

let idCounter = 0;
function cardId(prefix: string) {
  idCounter += 1;
  return `${prefix}-${idCounter}-${Math.random().toString(36).slice(2, 8)}`;
}

export function buildDeck(): Card[] {
  const deck: Card[] = [];
  for (const color of COLORS) {
    deck.push({ id: cardId(color), color, kind: "number", value: 0 });
    for (let v = 1; v <= 9; v += 1) {
      for (let n = 0; n < 2; n += 1) {
        deck.push({ id: cardId(color), color, kind: "number", value: v });
      }
    }
    for (const kind of ["skip", "reverse", "draw2"] as const) {
      for (let n = 0; n < 2; n += 1) {
        deck.push({ id: cardId(color), color, kind, value: null });
      }
    }
  }
  for (let n = 0; n < 4; n += 1) {
    deck.push({ id: cardId("wild"), color: "wild", kind: "wild", value: null });
    deck.push({ id: cardId("wild4"), color: "wild", kind: "wild4", value: null });
  }
  return deck;
}

/** Fisher-Yates, server side only. */
export function shuffle<T>(items: T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = out[i]!;
    out[i] = out[j]!;
    out[j] = a;
  }
  return out;
}

export function createLobby(code: string, settings: RoomSettings): GameState {
  return {
    version: 1,
    code,
    phase: "lobby",
    settings,
    players: [],
    deck: [],
    discard: [],
    activeColor: null,
    direction: 1,
    turnIndex: 0,
    pendingChallenge: null,
    pendingDraw: null,
    unoState: null,
    winnerId: null,
    events: [],
    processed: [],
    tokens: {},
    eventSeq: 0,
    updatedAt: Date.now(),
  };
}

export function makePlayer(
  id: string,
  name: string,
  avatar: string,
  isHost: boolean,
): PlayerState {
  return {
    id,
    name,
    avatar,
    isHost,
    ready: isHost,
    connected: true,
    lastSeen: Date.now(),
    hand: [],
    calledUno: false,
    score: 0,
  };
}

export function logEvent(state: GameState, kind: string, text: string) {
  state.eventSeq += 1;
  state.events.push({ id: state.eventSeq, kind, text, at: Date.now() });
  if (state.events.length > 30) state.events = state.events.slice(-30);
}

export function topCard(state: GameState): Card | null {
  return state.discard.length ? state.discard[state.discard.length - 1]! : null;
}

export function currentPlayer(state: GameState): PlayerState | null {
  if (state.phase !== "playing" || !state.players.length) return null;
  return state.players[state.turnIndex % state.players.length] ?? null;
}

export function canPlay(
  card: Card,
  top: Card | null,
  activeColor: GameState["activeColor"],
  hand: Card[],
): boolean {
  if (card.kind === "wild") return true;
  if (card.kind === "wild4") {
    // FLIPLINE house rule: Wild +4 is always playable.
    return true;
  }
  if (!top) return true;
  if (card.color === activeColor) return true;
  if (card.kind === "number" && top.kind === "number" && card.value === top.value) return true;
  if (card.kind !== "number" && card.kind === top.kind) return true;
  return false;
}

function refillDeck(state: GameState) {
  if (state.deck.length > 0) return;
  const top = state.discard.pop();
  const rest = state.discard.map((c) =>
    c.color === "wild" ? { ...c, color: "wild" as const } : c,
  );
  state.deck = shuffle(rest);
  state.discard = top ? [top] : [];
  if (state.deck.length) logEvent(state, "reshuffle", "Discard pile reshuffled into the draw pile");
}

function drawCards(state: GameState, player: PlayerState, count: number): Card[] {
  const drawn: Card[] = [];
  for (let i = 0; i < count; i += 1) {
    refillDeck(state);
    const card = state.deck.pop();
    if (!card) break;
    player.hand.push(card);
    drawn.push(card);
  }
  if (player.hand.length > 1) player.calledUno = false;
  return drawn;
}

function advance(state: GameState, steps: number) {
  const n = state.players.length;
  if (!n) return;
  state.turnIndex = (((state.turnIndex + steps * state.direction) % n) + n) % n;
}

function nextPlayer(state: GameState): PlayerState {
  const n = state.players.length;
  const idx = (((state.turnIndex + state.direction) % n) + n) % n;
  return state.players[idx]!;
}

export function startGame(state: GameState) {
  if (state.players.length < 2) fail("Need at least 2 players to start");
  if (state.players.length > 10) fail("Rooms support up to 10 players");
  state.deck = shuffle(buildDeck());
  state.discard = [];
  state.winnerId = null;
  state.pendingChallenge = null;
  state.pendingDraw = null;
  state.unoState = null;
  state.direction = 1;
  state.turnIndex = 0;
  for (const p of state.players) {
    p.hand = [];
    p.calledUno = false;
    p.ready = true;
  }
  for (let i = 0; i < 7; i += 1) {
    for (const p of state.players) drawCards(state, p, 1);
  }
  // Opening card: never start on a wild draw four; put it back and pick another.
  let first = state.deck.pop()!;
  let guard = 0;
  while (first.kind === "wild4" && guard < 200) {
    state.deck = shuffle([...state.deck, first]);
    first = state.deck.pop()!;
    guard += 1;
  }
  state.discard = [first];
  state.phase = "playing";
  state.activeColor = first.color === "wild" ? COLORS[Math.floor(Math.random() * 4)]! : first.color;

  if (first.kind === "skip") {
    logEvent(state, "skip", `${state.players[0]!.name} was skipped by the opening card`);
    advance(state, 1);
  } else if (first.kind === "reverse") {
    state.direction = -1;
    state.turnIndex = state.players.length - 1;
    logEvent(state, "reverse", "The opening card reversed the direction of play");
  } else if (first.kind === "draw2") {
    const victim = state.players[0]!;
    drawCards(state, victim, 2);
    logEvent(state, "draw2", `${victim.name} drew 2 from the opening card`);
    advance(state, 1);
  } else if (first.kind === "wild") {
    logEvent(state, "wild", `Opening colour is ${state.activeColor}`);
  }
  logEvent(state, "start", "Round started — 7 cards each");
}

function endTurnAfterPlay(state: GameState, player: PlayerState, chosenColor?: string) {
  const card = topCard(state)!;
  if (card.kind === "wild" || card.kind === "wild4") {
    state.activeColor = chosenColor as GameState["activeColor"];
  } else {
    state.activeColor = card.color as GameState["activeColor"];
  }

  if (player.hand.length === 0) {
    state.unoState = null;
    state.phase = "ended";
    state.winnerId = player.id;
    player.score += 1;
    logEvent(state, "win", `${player.name} won the round!`);
    return;
  }

  switch (card.kind) {
    case "skip": {
      const victim = nextPlayer(state);
      logEvent(state, "skip", `${victim.name} was skipped`);
      advance(state, 2);
      break;
    }
    case "reverse": {
      if (state.players.length === 2) {
        logEvent(state, "reverse", "Reverse acts as a skip with 2 players");
        advance(state, 2);
      } else {
        state.direction = state.direction === 1 ? -1 : 1;
        logEvent(state, "reverse", "Direction reversed");
        advance(state, 1);
      }
      break;
    }
    case "draw2": {
      const victim = nextPlayer(state);
      drawCards(state, victim, 2);
      logEvent(state, "draw2", `${victim.name} drew 2 and lost their turn`);
      advance(state, 2);
      break;
    }
    case "wild4": {
      const victim = nextPlayer(state);
      if (state.settings.challenge && state.pendingChallenge) {
        logEvent(state, "wild4", `${victim.name} may challenge the +4`);
        advance(state, 1);
      } else {
        drawCards(state, victim, 4);
        logEvent(state, "wild4", `${victim.name} drew 4 and lost their turn`);
        advance(state, 2);
      }
      break;
    }
    default:
      advance(state, 1);
  }
}

export function playCard(
  state: GameState,
  playerId: string,
  cardIdToPlay: string,
  chosenColor: string | null,
  declareUno: boolean,
) {
  if (state.phase !== "playing") fail("The game is not running");
  if (state.pendingChallenge) fail("Waiting for the +4 challenge decision");
  const player = state.players.find((p) => p.id === playerId) ?? fail("You are not in this room");
  const active = currentPlayer(state);
  if (!active || active.id !== playerId) fail("It is not your turn");

  const idx = player.hand.findIndex((c) => c.id === cardIdToPlay);
  if (idx === -1) fail("That card is not in your hand");
  const card = player.hand[idx]!;

  if (state.pendingDraw) {
    if (state.pendingDraw.playerId !== playerId) fail("Stale action");
    if (state.pendingDraw.cardId !== card.id) fail("You may only play the card you just drew");
  }

  const handWithout = player.hand.filter((c) => c.id !== card.id);
  if (!canPlay(card, topCard(state), state.activeColor, handWithout)) {
    fail("That card can't be played on the current pile");
  }
  if ((card.kind === "wild" || card.kind === "wild4") && !COLORS.includes(chosenColor as never)) {
    fail("Choose a colour for your wild card");
  }

  const colorBefore = state.activeColor;
  player.hand = handWithout;
  state.discard.push(card);
  state.pendingDraw = null;

  if (card.kind === "wild4" && state.settings.challenge) {
    state.pendingChallenge = {
      playerId: player.id,
      targetId: nextPlayer(state).id,
      wasIllegal: handWithout.some((c) => c.color === colorBefore),
    };
  }

  // UNO is a separate action/button. Never auto-declare it from card play.
  player.calledUno = false;
  if (player.hand.length === 1) {
    state.unoState = {
      playerId: player.id,
      called: false,
      catchWindowUntil: Date.now() + 4000,
      caught: false,
    };
  } else if (state.unoState?.playerId === player.id) {
    state.unoState = null;
  } else if (state.unoState && Date.now() > state.unoState.catchWindowUntil) {
    state.unoState = null;
  }
  logEvent(state, "play", `${player.name} played ${describe(card)}`);
  if (player.hand.length === 1 && declareUno) {
    // Backward-compatible server support only; current UI always sends false.
    player.calledUno = true;
    if (state.unoState) state.unoState.called = true;
    logEvent(state, "uno", `${player.name} called UNO!`);
  }
  endTurnAfterPlay(state, player, chosenColor ?? undefined);
}

export function describe(card: Card): string {
  const color = card.color === "wild" ? "" : `${card.color} `;
  if (card.kind === "number") return `${color}${card.value}`;
  if (card.kind === "draw2") return `${color}+2`;
  if (card.kind === "wild4") return "Wild +4";
  if (card.kind === "wild") return "Wild";
  return `${color}${card.kind}`;
}

export function drawCard(state: GameState, playerId: string) {
  if (state.phase !== "playing") fail("The game is not running");
  if (state.pendingChallenge) fail("Waiting for the +4 challenge decision");
  if (state.pendingDraw) fail("Play or pass the card you drew");
  const player = state.players.find((p) => p.id === playerId) ?? fail("You are not in this room");
  const active = currentPlayer(state);
  if (!active || active.id !== playerId) fail("It is not your turn");

  const drawn = drawCards(state, player, 1);
  const card = drawn[0];
  logEvent(state, "draw", `${player.name} drew a card`);
  if (!card) {
    advance(state, 1);
    return;
  }
  const handWithout = player.hand.filter((c) => c.id !== card.id);
  if (canPlay(card, topCard(state), state.activeColor, handWithout)) {
    state.pendingDraw = { playerId, cardId: card.id };
  } else {
    advance(state, 1);
  }
}

export function passTurn(state: GameState, playerId: string) {
  if (state.phase !== "playing") fail("The game is not running");
  if (!state.pendingDraw || state.pendingDraw.playerId !== playerId) fail("Nothing to pass on");
  state.pendingDraw = null;
  advance(state, 1);
}

export function callUno(state: GameState, playerId: string) {
  if (state.phase !== "playing") fail("The game is not running");
  const player = state.players.find((p) => p.id === playerId) ?? fail("You are not in this room");
  if (player.hand.length !== 1) fail("You can only call UNO with exactly one card");
  if (!state.unoState || state.unoState.playerId !== playerId) fail("The UNO call window is not active");
  if (Date.now() > state.unoState.catchWindowUntil) fail("The UNO call window expired");
  if (state.unoState.called || player.calledUno) fail("UNO was already called");
  player.calledUno = true;
  state.unoState.called = true;
  logEvent(state, "uno", `${player.name} called UNO!`);
}

export function catchUno(state: GameState, callerId: string, targetId: string) {
  if (state.phase !== "playing") fail("The game is not running");
  const caller = state.players.find((p) => p.id === callerId) ?? fail("You are not in this room");
  const target = state.players.find((p) => p.id === targetId) ?? fail("No such player");
  if (target.id === caller.id) fail("You can't catch yourself");
  if (!state.unoState || state.unoState.playerId !== targetId) fail("Nothing to catch");
  if (state.unoState.called || target.calledUno || state.unoState.caught) fail("UNO was already called");
  if (Date.now() > state.unoState.catchWindowUntil) fail("The catch window expired");
  if (target.hand.length !== 1) fail("Nothing to catch");
  state.unoState.caught = true;
  drawCards(state, target, state.settings.unoPenalty);
  target.calledUno = false;
  state.unoState = null;
  logEvent(
    state,
    "penalty",
    `${caller.name} caught ${target.name} — ${state.settings.unoPenalty} card penalty`,
  );
}

export function resolveChallenge(state: GameState, playerId: string, challenge: boolean) {
  const pending = state.pendingChallenge ?? fail("Nothing to challenge");
  if (pending.targetId !== playerId) fail("Only the next player can challenge");
  const target = state.players.find((p) => p.id === playerId)!;
  const played = state.players.find((p) => p.id === pending.playerId)!;
  state.pendingChallenge = null;

  if (!challenge) {
    drawCards(state, target, 4);
    logEvent(state, "wild4", `${target.name} accepted the +4`);
    advance(state, 1);
    return;
  }
  if (pending.wasIllegal) {
    drawCards(state, played, 4);
    logEvent(state, "challenge", `Challenge won! ${played.name} draws 4 instead`);
    // target keeps their turn
  } else {
    drawCards(state, target, 6);
    logEvent(state, "challenge", `Challenge failed — ${target.name} draws 6`);
    advance(state, 1);
  }
}

export function toPlayerView(state: GameState, revision: number, playerId: string | null): PlayerView {
  const me = state.players.find((p) => p.id === playerId) ?? null;
  return {
    revision,
    code: state.code,
    phase: state.phase,
    settings: state.settings,
    players: state.players.map(({ hand, ...rest }) => ({ ...rest, handCount: hand.length })),
    you: me ? { id: me.id, hand: me.hand } : null,
    topCard: topCard(state),
    activeColor: state.activeColor,
    direction: state.direction,
    currentPlayerId: currentPlayer(state)?.id ?? null,
    drawPileCount: state.deck.length,
    discardCount: state.discard.length,
    pendingChallenge: state.pendingChallenge,
    pendingDrawCardId:
      state.pendingDraw && me && state.pendingDraw.playerId === me.id
        ? state.pendingDraw.cardId
        : null,
    unoState: state.unoState,
    winnerId: state.winnerId,
    events: state.events.slice(-12),
    serverTime: Date.now(),
  };
}
