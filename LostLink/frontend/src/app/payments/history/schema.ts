import { z } from "zod";

export const paymentSchema = z.object({
  id: z.uuid(),
  matchId: z.uuid(),
  amount: z.string().regex(/^\d{1,8}\.\d{2}$/),
  currency: z.string().regex(/^[A-Z]{3}$/),
  provider: z.enum(["MOCK", "BKASH"]),
  status: z.enum(["PENDING", "SUCCESS", "FAILED", "CANCELLED"]),
  transactionId: z.string().nullable(),
  paidAt: z.iso.datetime({ offset: true }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
export const PAGE_SIZE = 10;
export const historySchema = z.object({
  payments: z.array(paymentSchema).max(PAGE_SIZE),
  total: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  page: z.number().int().positive(),
  limit: z.literal(PAGE_SIZE),
});
export type PaymentHistory = z.infer<typeof historySchema>;
export type Payment = z.infer<typeof paymentSchema>;
