import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/admin/login")({
  head: () => ({
    meta: [
      { title: "Вход для администратора — MebelTap" },
      { name: "description", content: "Вход в панель управления заявками MebelTap." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Вход для администратора — MebelTap" },
      { property: "og:description", content: "Панель управления заявками." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminLogin,
});

function AdminLogin() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);

  async function onForgot() {
    const input = document.querySelector<HTMLInputElement>('input[name="email"]');
    const email = input?.value.trim() ?? "";
    setInfo(null);
    if (!email) return setError("Сначала введите email.");
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error) return setError("Не удалось отправить письмо. Попробуйте позже.");
    setInfo("Письмо со ссылкой отправлено. Проверьте почту и папку «Спам».");
  }


  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({
      email: String(fd.get("email") ?? "").trim(),
      password: String(fd.get("password") ?? ""),
    });
    setBusy(false);
    if (error) return setError("Неверный email или пароль.");
    navigate({ to: "/admin" });
  }

  return (
    <section className="container-page max-w-sm py-16">
      <h1 className="text-2xl font-medium">Вход для администратора</h1>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Email</span>
          <input name="email" type="email" required autoComplete="email" className="field" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Пароль</span>
          <input name="password" type="password" required autoComplete="current-password" className="field" />
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {info && <p role="status" className="text-sm text-muted-foreground">{info}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Войти"}
        </button>
        <button type="button" onClick={onForgot} disabled={busy} className="w-full text-sm text-muted-foreground underline hover:text-foreground">
          Забыли пароль?
        </button>
      </form>
    </section>
  );
}
