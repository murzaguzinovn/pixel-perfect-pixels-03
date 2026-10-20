import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Новый пароль — MebelTap" },
      { name: "description", content: "Установка нового пароля администратора MebelTap." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Новый пароль — MebelTap" },
      { property: "og:description", content: "Установка нового пароля." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get("password") ?? "");
    const confirm = String(fd.get("confirm") ?? "");
    if (password.length < 8) return setError("Пароль должен быть не короче 8 символов.");
    if (password !== confirm) return setError("Пароли не совпадают.");
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError("Не удалось сохранить пароль. Откройте ссылку из письма ещё раз.");
    navigate({ to: "/admin" });
  }

  return (
    <section className="container-page max-w-sm py-16">
      <h1 className="text-2xl font-medium">Новый пароль</h1>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Пароль</span>
          <input name="password" type="password" required minLength={8} autoComplete="new-password" className="field" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Повторите пароль</span>
          <input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="field" />
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Сохранить пароль"}
        </button>
      </form>
    </section>
  );
}
