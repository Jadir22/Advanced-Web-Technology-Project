import { z } from "zod";
import { registerSchema, userSchema } from "@/lib/auth-schema";

export const profileSchema = userSchema.extend({ createdAt: z.iso.datetime({ offset: true }) });
export const renameSchema = registerSchema.pick({ name: true });
export type Profile = z.infer<typeof profileSchema>;
