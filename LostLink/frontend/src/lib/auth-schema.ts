import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email().max(255));
const length = (value: string) => Array.from(value).length;

export const signInSchema = z.strictObject({
  email,
  password: z.string().min(1).refine((v) => length(v) <= 128, "Password too long"),
});

export const registerSchema = z.strictObject({
  name: z.string().trim().refine((v) => length(v) >= 2 && length(v) <= 120,
    "Enter a name between 2 and 120 characters"),
  email,
  password: z.string()
    .refine((v) => length(v) >= 8, "Use at least 8 characters")
    .refine((v) => new TextEncoder().encode(v).length <= 72,
      "Password must not exceed 72 UTF-8 bytes"),
});

// Zod strips all other profile properties before they reach a client.
export const userSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
  role: z.enum(["USER", "ADMIN"]),
  isActive: z.literal(true),
});

export const authSessionSchema = z.object({
  accessToken: z.string().regex(/^[\w-]+\.[\w-]+\.[\w-]+$/),
  tokenType: z.literal("Bearer"),
  expiresIn: z.number().int().positive(),
  user: userSchema,
});

export type AuthUser = z.infer<typeof userSchema>;
export type Role = AuthUser["role"];
export type SignInValues = z.infer<typeof signInSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type AuthSession = z.infer<typeof authSessionSchema>;
