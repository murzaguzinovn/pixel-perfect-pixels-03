import { z } from "zod";
import { BUDGETS, CATEGORIES, CITIES } from "./catalog";

/** Normalizes a Kazakhstan mobile number to +7XXXXXXXXXX, or returns null. */
export function normalizeKzPhone(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.length === 11 && (d.startsWith("8") || d.startsWith("7"))) d = d.slice(1);
  if (d.length !== 10 || !d.startsWith("7")) return null;
  return "+7" + d;
}

export const MAX_PHOTOS = 5;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Returns a Russian error message for an invalid photo selection, or null. */
export function validatePhotos(files: { name: string; size: number; type: string }[]): string | null {
  if (files.length > MAX_PHOTOS) return `Можно прикрепить не более ${MAX_PHOTOS} фото`;
  if (files.some((f) => !PHOTO_TYPES.includes(f.type))) return "Допустимы только JPG, PNG или WEBP";
  if (files.some((f) => !/\.(jpe?g|png|webp)$/i.test(f.name))) return "Допустимы только JPG, PNG или WEBP";
  if (files.some((f) => f.size > MAX_PHOTO_BYTES)) return "Каждое фото должно быть не больше 5 МБ";
  return null;
}

export const requestSchema = z.object({
  customer_name: z.string().trim().min(2, "Укажите имя").max(80, "Слишком длинное имя"),
  customer_phone: z
    .string()
    .trim()
    .refine((v) => normalizeKzPhone(v) !== null, "Введите номер в формате +7 7XX XXX XX XX"),
  city: z.enum(CITIES as unknown as [string, ...string[]], { errorMap: () => ({ message: "Выберите город" }) }),
  category: z.enum(CATEGORIES.map((c) => c.value) as [string, ...string[]], {
    errorMap: () => ({ message: "Выберите категорию" }),
  }),
  description: z.string().trim().min(10, "Опишите заказ хотя бы в двух словах (от 10 символов)").max(2000, "Не более 2000 символов"),
  budget: z.enum(BUDGETS.map((b) => b.value) as [string, ...string[]]).optional().or(z.literal("")),
  desired_deadline: z.string().trim().max(100).optional(),
  district: z.string().trim().max(200).optional(),
  image_url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Ссылка должна начинаться с http:// или https://")
    .optional(),
  wishes: z.string().trim().max(1000, "Не более 1000 символов").optional(),
  consent: z.literal(true, { errorMap: () => ({ message: "Необходимо согласие для отправки заявки" }) }),
});

export type RequestInput = z.infer<typeof requestSchema>;
