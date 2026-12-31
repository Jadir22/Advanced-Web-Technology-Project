import { z } from "zod";

export const uuid = z.uuid();
export const conversation = z.object({
  id: uuid, matchId: uuid, createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
});
export const message = z.object({
  id: uuid, conversationId: uuid, senderId: uuid,
  content: z.string(), createdAt: z.iso.datetime(),
});
export const history = z.object({
  messages: z.array(message), total: z.number().int().nonnegative(),
  page: z.number().int().positive(), limit: z.number().int().positive(),
});
export const match = z.object({
  matches: z.array(z.object({
    id: uuid, status: z.literal("CONFIRMED"),
    ownReport: z.object({ title: z.string(), reportType: z.enum(["LOST", "FOUND"]) }),
  })),
});
export const chatInput = z.strictObject({ content: z.string().trim().min(1).max(2000) });
export const createInput = z.strictObject({ matchId: uuid });
export type Message = z.infer<typeof message>;
export type History = z.infer<typeof history>;
export type Conversation = {
  id: string; matchId: string; title: string; partner: string;
  preview: string; timestamp: string;
};
