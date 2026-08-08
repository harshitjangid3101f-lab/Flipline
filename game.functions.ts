import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const name = z.string().trim().min(1).max(14);
const avatar = z.string().trim().min(1).max(20);
const token = z.string().trim().min(8).max(64);
const code = z.string().trim().min(4).max(8);
const actionId = z.string().trim().min(4).max(64);

function toMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "Something went wrong";
  return message.length > 160 ? "Something went wrong" : message;
}

async function guard<T>(run: () => Promise<T>) {
  try {
    return { ok: true as const, data: await run() };
  } catch (error) {
    console.error("[fliplineonline]", error);
    return { ok: false as const, error: toMessage(error) };
  }
}

export const createRoomFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ name, avatar, token, challenge: z.boolean() }).parse(input),
  )
  .handler(async ({ data }) => {
    const { createRoom } = await import("./game/store.server");
    return guard(() => createRoom(data));
  });

export const joinRoomFn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code, name, avatar, token }).parse(input))
  .handler(async ({ data }) => {
    const { joinRoom } = await import("./game/store.server");
    return guard(async () => ({ code: data.code.toUpperCase(), view: await joinRoom(data) }));
  });

export const getStateFn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code, token: token.nullable() }).parse(input))
  .handler(async ({ data }) => {
    const { getState } = await import("./game/store.server");
    return guard(() => getState(data.code, data.token));
  });

export const gameActionFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        code,
        token,
        actionId,
        action: z.enum([
          "setReady",
          "start",
          "play",
          "draw",
          "pass",
          "uno",
          "catch",
          "challenge",
          "playAgain",
          "backToLobby",
          "leave",
        ]),
        cardId: z.string().max(64).optional(),
        color: z.enum(["red", "yellow", "green", "blue"]).nullable().optional(),
        declareUno: z.boolean().optional(),
        ready: z.boolean().optional(),
        targetId: z.string().max(64).optional(),
        doChallenge: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { actions } = await import("./game/store.server");
    const a = actions();
    const { code: room, token: tok, actionId: aid } = data;
    return guard(async () => {
      switch (data.action) {
        case "setReady":
          return a.setReady(room, tok, data.ready ?? false);
        case "start":
          return a.start(room, tok, aid);
        case "play":
          if (!data.cardId) throw new Error("Missing card");
          return a.play(room, tok, aid, data.cardId, data.color ?? null, data.declareUno ?? false);
        case "draw":
          return a.draw(room, tok, aid);
        case "pass":
          return a.pass(room, tok, aid);
        case "uno":
          return a.uno(room, tok, aid);
        case "catch":
          if (!data.targetId) throw new Error("Missing player");
          return a.catch(room, tok, aid, data.targetId);
        case "challenge":
          return a.challenge(room, tok, aid, data.doChallenge ?? false);
        case "playAgain":
          return a.playAgain(room, tok, aid);
        case "backToLobby":
          return a.backToLobby(room, tok, aid);
        case "leave":
          return a.leave(room, tok);
      }
    });
  });
