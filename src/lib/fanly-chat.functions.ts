import { createServerFn } from "@tanstack/react-start";
import { fanlyAuth } from "./fanly-auth.middleware";
import * as chat from "./fanly-chat.server";
import { chatIdInput, matchInput, sendInput } from "./fanly-rows";

// Every function acts as context.userId, the fan verified by fanlyAuth.

export const myChatsFn = createServerFn({ method: "GET" })
  .middleware([fanlyAuth])
  .handler(async ({ context }) => chat.myChats(context.userId));

export const chatMessagesFn = createServerFn({ method: "GET" })
  .middleware([fanlyAuth])
  .inputValidator((d) => chatIdInput.parse(d))
  .handler(async ({ data, context }) => chat.chatMessages(context.userId, data.chatId));

export const sendMessageFn = createServerFn({ method: "POST" })
  .middleware([fanlyAuth])
  .inputValidator((d) => sendInput.parse(d))
  .handler(async ({ data, context }) => chat.sendMessage(context.userId, data.chatId, data.body));

export const findMatchFn = createServerFn({ method: "POST" })
  .middleware([fanlyAuth])
  .inputValidator((d) => matchInput.parse(d))
  .handler(async ({ data, context }) => chat.findMatch(context.userId, data.artistIds));

export const cancelMatchFn = createServerFn({ method: "POST" })
  .middleware([fanlyAuth])
  .handler(async ({ context }) => chat.cancelMatch(context.userId));

export const blockPeerFn = createServerFn({ method: "POST" })
  .middleware([fanlyAuth])
  .inputValidator((d) => chatIdInput.parse(d))
  .handler(async ({ data, context }) => chat.blockPeer(context.userId, data.chatId));

export const reportPeerFn = createServerFn({ method: "POST" })
  .middleware([fanlyAuth])
  .inputValidator((d) => chatIdInput.parse(d))
  .handler(async ({ data, context }) => chat.reportPeer(context.userId, data.chatId));

export const pingFn = createServerFn({ method: "POST" })
  .middleware([fanlyAuth])
  .handler(async ({ context }) => {
    await chat.touchPresence(context.userId);
    return { ok: true };
  });
