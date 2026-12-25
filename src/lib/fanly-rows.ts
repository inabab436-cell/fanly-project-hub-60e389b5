// Shapes shared by the browser and the server for chat data and chat requests.
import { z } from "zod";

export const chatRowSchema = z.object({
  chat_id: z.string(),
  artist_id: z.string(),
  created_at: z.string(),
  peer_alias: z.union([z.number(), z.string()]),
  last_body: z.string().nullable(),
  last_mine: z.boolean().nullable(),
  last_at: z.string().nullable(),
  blocked: z.boolean(),
  reported: z.boolean(),
});
export type ChatRow = z.infer<typeof chatRowSchema>;

export const messageRowSchema = z.object({
  id: z.string(),
  chat_id: z.string(),
  sender_id: z.string(),
  body: z.string(),
  created_at: z.string(),
});
export type MessageRow = z.infer<typeof messageRowSchema>;

// What the browser may ask for. It never names a user: the server takes the
// fan's identity from the verified session only.
export const chatIdInput = z.object({ chatId: z.uuid() });
export const sendInput = z.object({ chatId: z.uuid(), body: z.string().trim().min(1).max(2000) });
export const matchInput = z.object({
  artistIds: z.array(z.string().regex(/^[a-z]{2,24}$/)).min(1).max(4),
});
