import { z } from "zod";

export const PAGE_SIZE = 10;
export const MAX_PAGE = 100000;

// Unlike the signed-in profile, the list may contain inactive accounts.
export const accountSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
  role: z.enum(["USER", "ADMIN"]),
  isActive: z.boolean(),
  createdAt: z.iso.datetime({ offset: true }),
});
export const usersSchema = z.object({
  users: z.array(accountSchema).max(PAGE_SIZE),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1).max(MAX_PAGE),
  limit: z.literal(PAGE_SIZE),
});
export const statusSchema = z.strictObject({ isActive: z.boolean() });
export type Account = z.infer<typeof accountSchema>;
export type UsersPage = z.infer<typeof usersSchema>;
