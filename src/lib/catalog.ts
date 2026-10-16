import { Armchair, BedDouble, Briefcase, ChefHat, DoorClosed, Hammer, Package, Sofa, ToyBrick, Wrench } from "lucide-react";

export const CATEGORIES = [
  { value: "kitchen", label: "Кухни", form: "Кухня", icon: ChefHat },
  { value: "wardrobe", label: "Шкафы и гардеробные", form: "Шкаф или гардеробная", icon: DoorClosed },
  { value: "bedroom", label: "Спальни", form: "Спальня", icon: BedDouble },
  { value: "living", label: "Гостиные", form: "Гостиная", icon: Armchair },
  { value: "kids", label: "Детская мебель", form: "Детская мебель", icon: ToyBrick },
  { value: "upholstered", label: "Мягкая мебель", form: "Мягкая мебель", icon: Sofa },
  { value: "office", label: "Офисная мебель", form: "Офисная мебель", icon: Briefcase },
  { value: "repair", label: "Ремонт и реставрация", form: "Ремонт или реставрация", icon: Hammer },
  { value: "hardware", label: "Мебельная фурнитура", form: "Мебельная фурнитура", icon: Wrench, formOnly: true },
  { value: "other", label: "Другая мебель", form: "Другое", icon: Package },
] as const;

export type CategoryValue = (typeof CATEGORIES)[number]["value"];

// Fixed ranges for now; min/max kept so a free-form range can replace them later.
export const BUDGETS = [
  { value: "lt100", label: "до 100 000 ₸", min: null, max: 100000 },
  { value: "100-300", label: "100 000–300 000 ₸", min: 100000, max: 300000 },
  { value: "300-500", label: "300 000–500 000 ₸", min: 300000, max: 500000 },
  { value: "gt500", label: "более 500 000 ₸", min: 500000, max: null },
  { value: "unknown", label: "пока не определён", min: null, max: null },
] as const;

export const CITIES = [
  "Алматы", "Астана", "Шымкент", "Караганда", "Актобе", "Тараз", "Павлодар", "Усть-Каменогорск",
  "Семей", "Атырау", "Костанай", "Кызылорда", "Уральск", "Петропавловск", "Актау", "Туркестан",
  "Кокшетау", "Талдыкорган", "Экибастуз", "Жезказган", "Конаев",
] as const;

export const DEFAULT_CITY = "Алматы";

export const STATUSES = [
  { value: "new", label: "Новая" },
  { value: "in_progress", label: "В работе" },
  { value: "completed", label: "Выполнена" },
  { value: "cancelled", label: "Отменена" },
] as const;
