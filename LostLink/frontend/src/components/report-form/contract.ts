import { z } from "zod";

export const categories = z.array(z.object({ id: z.uuid(), name: z.string().min(1) }));
export const fields = z.array(z.object({
  id: z.uuid(), label: z.string(), required: z.boolean(),
  fieldType: z.enum(["text", "select", "number"]),
  options: z.array(z.string()).nullable().optional(),
  sortOrder: z.number(),
})).max(30);
export type Category = z.infer<typeof categories>[number];
export type Field = z.infer<typeof fields>[number];

const text = (n: number) => z.string().trim().min(1).max(n);
export const reportInput = z.strictObject({
  reportType: z.literal("LOST"), categoryId: z.uuid(), title: text(200),
  description: text(2000), eventDate: z.iso.date(),
  areas: z.array(z.strictObject({ areaName: text(150), specificPlace: text(255).optional() })).min(1).max(5),
  attributes: z.array(z.strictObject({ categoryFieldId: z.uuid(), value: text(500) })).max(30),
});
export const maxImage = 5 * 1024 * 1024;
export function imageError(file: File) {
  if (!["image/jpeg", "image/png"].includes(file.type)) return "Select a JPG or PNG image.";
  if (!file.size || file.size > maxImage) return "Select a non-empty image up to 5 MB.";
  return "";
}
