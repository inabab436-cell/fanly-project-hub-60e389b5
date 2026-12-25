// The app's single data layer. Chats, messages, matching, block and report go through the
// app's server (fanly-chat.functions.ts), never from the browser to the database. The
// browser only signs in and listens to its own private live inbox. The artist choice
// stays on the device.
import { useSyncExternalStore } from "react";
import type { RealtimeChannel, Session } from "@supabase/supabase-js";
import { z } from "zod";
import {
  setFavorite as applyFavorite,
  toggleExtra as applyExtra,
  type Selection,
} from "./selection";
import {
  blockPeerFn,
  cancelMatchFn,
  chatMessagesFn,
  findMatchFn,
  myChatsFn,
  reportPeerFn,
  sendMessageFn,
} from "./fanly-chat.functions";
import { messageRowSchema, type ChatRow, type MessageRow } from "./fanly-rows";
import { forgetSession, getSupabase, keepSession } from "./supabase-browser";

export type Message = { id: string; from: "me" | "them"; text: string; at: number };

export type Chat = {
  id: string;
  artistId: string;
  /** The other fan's number, e.g. "482". */
  alias: string;
  createdAt: number;
  blocked: boolean;
  reported: boolean;
  /** Latest message, for the inbox. */
  last: { text: string; mine: boolean; at: number } | null;
  /** Full history once the chat has been opened. */
  messages: Message[];
  loaded: boolean;
};

/**
 * none: not signed in. guest: chatting without an account (gone when they leave).
 * unfinished: email confirmed, password not chosen yet. saved: a full account.
 */
export type Account = "none" | "guest" | "unfinished" | "saved";

type State = Selection & {
  /** The artist choice has been read from the device. */
  ready: boolean;
  /** We know whether this fan is signed in. */
  authReady: boolean;
  account: Account;
  email: string | null;
  userId: string | null;
  chats: Chat[];
  chatsLoaded: boolean;
};

const KEY = "fanly:v2";
const INITIAL: State = {
  ready: false,
  authReady: false,
  account: "none",
  email: null,
  userId: null,
  favorite: null,
  extras: [],
  chats: [],
  chatsLoaded: false,
};

let state: State = INITIAL;
let started = false;
let inbox: RealtimeChannel | null = null;
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function saveSelection() {
  try {
    const { favorite, extras } = state;
    localStorage.setItem(KEY, JSON.stringify({ favorite, extras }));
  } catch {
    // Storage unavailable: keep working in memory.
  }
}

const savedSchema = z.object({
  favorite: z.string().nullable().catch(null),
  extras: z.array(z.string()).catch([]),
});

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  let saved: Partial<Selection> = {};
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = savedSchema.safeParse(JSON.parse(raw));
      if (parsed.success) saved = parsed.data;
    }
  } catch {
    saved = {};
  }
  state = {
    ...state,
    ready: true,
    favorite: typeof saved.favorite === "string" ? saved.favorite : null,
    extras: Array.isArray(saved.extras) ? saved.extras : [],
  };

  getSupabase()
    .then((sb) => {
      sb.auth.onAuthStateChange((_event, session) => {
        // Never call Supabase from inside this callback; defer to the next tick.
        setTimeout(() => applySession(session), 0);
      });
    })
    .catch(() => set({ authReady: true }));
}

function accountOf(session: Session | null): Account {
  if (!session) return "none";
  const user = session.user;
  if (user.is_anonymous) return "guest";
  return user.user_metadata["fanly_saved"] === true ? "saved" : "unfinished";
}

function applySession(session: Session | null) {
  const userId = session?.user.id ?? null;
  const changed = userId !== state.userId;
  set({
    authReady: true,
    userId,
    account: accountOf(session),
    email: session?.user.email ?? null,
    ...(changed ? { chats: [], chatsLoaded: false } : {}),
  });
  if (!changed) return;
  void stopInbox().then(() => {
    if (!userId) return;
    void loadChats().catch(() => undefined);
    void startInbox().catch(() => undefined);
  });
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFanly(): State {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => INITIAL,
  );
}

// ------------------------------------------------------------ artist choice

export function chooseFavorite(id: string) {
  set(applyFavorite(state, id));
  saveSelection();
}

export function toggleExtraArtist(id: string) {
  set(applyExtra(state, id));
  saveSelection();
}

// ------------------------------------------------------------ chats

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    from: row.sender_id === state.userId ? "me" : "them",
    text: row.body,
    at: Date.parse(row.created_at),
  };
}

export async function loadChats(): Promise<void> {
  const userId = state.userId;
  if (!userId) return;
  let rows: ChatRow[];
  try {
    rows = await myChatsFn();
  } catch {
    throw new Error("load_failed");
  }
  if (state.userId !== userId) return;
  const previous = new Map(state.chats.map((c) => [c.id, c]));
  set({
    chatsLoaded: true,
    chats: rows.map((row) => {
      const old = previous.get(row.chat_id);
      return {
        id: row.chat_id,
        artistId: row.artist_id,
        alias: String(row.peer_alias),
        createdAt: Date.parse(row.created_at),
        blocked: row.blocked,
        reported: row.reported,
        last:
          row.last_body !== null && row.last_at !== null
            ? { text: row.last_body, mine: row.last_mine === true, at: Date.parse(row.last_at) }
            : null,
        messages: old?.messages ?? [],
        loaded: old?.loaded ?? false,
      };
    }),
  });
}

function updateChat(id: string, change: (chat: Chat) => Chat) {
  set({ chats: state.chats.map((c) => (c.id === id ? change(c) : c)) });
}

/** Adds a message once, whether it arrives from our own send or from Realtime. */
function addMessage(row: MessageRow) {
  const chat = state.chats.find((c) => c.id === row.chat_id);
  if (!chat) {
    void loadChats().catch(() => undefined);
    return;
  }
  const message = toMessage(row);
  updateChat(row.chat_id, (c) => {
    const known = c.messages.some((m) => m.id === message.id);
    const isLatest = !c.last || message.at >= c.last.at;
    return {
      ...c,
      messages: known || !c.loaded ? c.messages : [...c.messages, message].toSorted((a, b) => a.at - b.at),
      last: isLatest ? { text: message.text, mine: message.from === "me", at: message.at } : c.last,
    };
  });
  // Newest conversation first.
  const sorted = state.chats.toSorted(
    (a, b) => (b.last?.at ?? b.createdAt) - (a.last?.at ?? a.createdAt),
  );
  set({ chats: sorted });
}

/**
 * One live subscription: this fan's private inbox. Only they may listen to it, and the
 * database pushes every new message of their chats into it.
 */
async function startInbox() {
  const sb = await getSupabase();
  if (inbox || !state.userId) return;
  await sb.realtime.setAuth();
  if (inbox || !state.userId) return;
  inbox = sb
    .channel(`fanly:${state.userId}`, { config: { private: true } })
    .on("broadcast", { event: "message" }, (message) => {
      const row = messageRowSchema.safeParse(message["payload"]);
      if (row.success) addMessage(row.data);
    })
    .subscribe();
}

async function stopInbox() {
  if (!inbox) return;
  const channel = inbox;
  inbox = null;
  const sb = await getSupabase();
  await sb.removeChannel(channel);
}

/** Loads a chat's history. Safe to call again: it also catches up after a lost connection. */
export async function openChat(chatId: string): Promise<void> {
  if (!state.userId) return;
  if (!state.chats.some((c) => c.id === chatId)) await loadChats();
  if (!state.chats.some((c) => c.id === chatId)) return;
  let rows: MessageRow[];
  try {
    rows = await chatMessagesFn({ data: { chatId } });
  } catch {
    throw new Error("load_failed");
  }
  updateChat(chatId, (c) => ({ ...c, loaded: true, messages: rows.map(toMessage) }));
}

export async function sendMessage(chatId: string, text: string): Promise<void> {
  const body = text.trim();
  if (!body) return;
  let row: MessageRow;
  try {
    row = await sendMessageFn({ data: { chatId, body } });
  } catch {
    throw new Error("send_failed");
  }
  addMessage(row);
}

export async function reportChat(id: string): Promise<void> {
  try {
    await reportPeerFn({ data: { chatId: id } });
  } catch {
    throw new Error("report_failed");
  }
  updateChat(id, (c) => ({ ...c, reported: true }));
}

export async function blockChat(id: string): Promise<void> {
  try {
    await blockPeerFn({ data: { chatId: id } });
  } catch {
    throw new Error("block_failed");
  }
  updateChat(id, (c) => ({ ...c, blocked: true }));
}

// ------------------------------------------------------------ matching

let signingIn: Promise<void> | null = null;

async function startSession(): Promise<void> {
  const sb = await getSupabase();
  const { data } = await sb.auth.getSession();
  if (data.session) return;
  const { error } = await sb.auth.signInAnonymously();
  if (error) throw new Error("guest_failed");
}

/**
 * Guests get a session quietly the first time they look for a fan. Two searches
 * starting together share one sign-in, so a fan is never two guests at once.
 */
function ensureSession(): Promise<void> {
  signingIn ??= startSession().finally(() => {
    signingIn = null;
  });
  return signingIn;
}

/** Ask once for a partner; returns the chat id when paired, null while still waiting. */
export async function findMatch(artistIds: string[]): Promise<string | null> {
  await ensureSession();
  let chatId: string | null;
  try {
    chatId = await findMatchFn({ data: { artistIds } });
  } catch {
    throw new Error("match_failed");
  }
  if (chatId) await loadChats();
  return chatId;
}

export async function cancelMatch(): Promise<void> {
  if (!state.userId) return;
  await cancelMatchFn().catch(() => undefined);
}

// ------------------------------------------------------------ account

/**
 * Step 1 of saving: attach an email to the guest. Returns "confirmed" when the
 * email is usable at once, or "pending" when a confirmation link was sent.
 */
export async function saveEmail(email: string): Promise<"confirmed" | "pending"> {
  const sb = await getSupabase();
  const { data, error } = await sb.auth.updateUser(
    { email },
    { emailRedirectTo: `${window.location.origin}/save` },
  );
  if (error) throw new Error("save_failed");
  // Keep the session from now on, so the confirmation link opens the same fan.
  keepSession();
  return data.user.email === email && !data.user.is_anonymous ? "confirmed" : "pending";
}

/** Step 2 of saving: choose the password that opens the account on any device. */
export async function savePassword(password: string): Promise<void> {
  const sb = await getSupabase();
  const { data, error } = await sb.auth.updateUser({ password, data: { fanly_saved: true } });
  if (error) throw new Error("save_failed");
  keepSession();
  set({ account: "saved", email: data.user.email ?? state.email });
}

export async function signIn(email: string, password: string): Promise<void> {
  const sb = await getSupabase();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error("sign_in_failed");
  keepSession();
  // An account that can sign in with a password is a saved one.
  if (data.user.user_metadata["fanly_saved"] !== true) {
    await sb.auth.updateUser({ data: { fanly_saved: true } });
  }
}

export async function signOut(): Promise<void> {
  const sb = await getSupabase();
  await sb.auth.signOut({ scope: "local" });
  forgetSession();
}
