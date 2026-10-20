// Server-only: sends a privacy-safe "new request" notice via Telegram Bot API.
// Never include customer name, phone, description or photos.
import { CATEGORIES } from "./catalog";

export type NotifyInput = { id: string; city: string; category: string; created_at: string; adminUrl: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function buildMessage(r: NotifyInput): string {
  const cat = CATEGORIES.find((c) => c.value === r.category)?.form ?? r.category;
  const time = new Date(r.created_at).toLocaleString("ru-RU", { timeZone: "Asia/Almaty" });
  return [
    "🔔 <b>Новая заявка на MebelTap</b>",
    "",
    `🆔 Номер: <code>${esc(r.id.slice(0, 8))}</code>`,
    `📍 Город: ${esc(r.city)}`,
    `🪑 Категория: ${esc(cat)}`,
    `⏰ Время: ${esc(time)}`,
    "",
    `🔒 Подробности — в админ-панели: ${esc(r.adminUrl)}`,
  ].join("\n");
}

export async function sendTelegram(text: string): Promise<void> {
  const token = process.env["TELEGRAM_BOT_TOKEN"];
  const chatId = process.env["TELEGRAM_CHAT_ID"];
  if (!token || !chatId) throw new Error("Telegram secrets are not configured");
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    // Status/description only; the URL containing the token is never logged.
    throw new Error(`Telegram rejected message [${res.status}]: ${body.slice(0, 300)}`);
  }
}
