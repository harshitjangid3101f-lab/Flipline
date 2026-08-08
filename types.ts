export type CardColor = "red" | "yellow" | "green" | "blue" | "wild";
export type CardKind = "number" | "skip" | "reverse" | "draw2" | "wild" | "wild4";

export type Card = {
  id: string;
  color: CardColor;
  kind: CardKind;
  value: number | null;
};

export type PlayerState = {
  id: string;
  name: string;
  avatar: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  lastSeen: number;
  hand: Card[];
  calledUno: boolean;
  score: number;
};

export type RoomSettings = {
  challenge: boolean;
  unoPenalty: number;
};

export type PendingChallenge = {
  playerId: string;
  targetId: string;
  wasIllegal: boolean;
};

export type PendingDraw = {
  playerId: string;
  cardId: string;
};

export type UnoState = {
  playerId: string;
  called: boolean;
  catchWindowUntil: number;
  caught: boolean;
};

export type GameEvent = {
  id: number;
  kind: string;
  text: string;
  at: number;
};

export type GameState = {
  version: 1;
  code: string;
  phase: "lobby" | "playing" | "ended";
  settings: RoomSettings;
  players: PlayerState[];
  deck: Card[];
  discard: Card[];
  activeColor: Exclude<CardColor, "wild"> | null;
  direction: 1 | -1;
  turnIndex: number;
  pendingChallenge: PendingChallenge | null;
  pendingDraw: PendingDraw | null;
  unoState: UnoState | null;
  winnerId: string | null;
  events: GameEvent[];
  processed: string[];
  /** Secret: private client token -> playerId. Never leaves the server. */
  tokens: Record<string, string>;
  eventSeq: number;
  updatedAt: number;
};

/** Player view: other hands are replaced by counts. Never send raw state to a client. */
export type PublicPlayer = Omit<PlayerState, "hand"> & { handCount: number };

export type PlayerView = {
  revision: number;
  code: string;
  phase: GameState["phase"];
  settings: RoomSettings;
  players: PublicPlayer[];
  you: { id: string; hand: Card[] } | null;
  topCard: Card | null;
  activeColor: Exclude<CardColor, "wild"> | null;
  direction: 1 | -1;
  currentPlayerId: string | null;
  drawPileCount: number;
  discardCount: number;
  pendingChallenge: PendingChallenge | null;
  pendingDrawCardId: string | null;
  unoState: UnoState | null;
  winnerId: string | null;
  events: GameEvent[];
  serverTime: number;
};
