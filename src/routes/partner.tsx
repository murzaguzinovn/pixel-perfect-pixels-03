import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2, LogOut } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { CATEGORIES, CITIES } from "@/lib/catalog";
import { normalizeKzPhone } from "@/lib/request-schema";

export const Route = createFileRoute("/partner")({
  head: () => ({
    meta: [
      { title: "Кабинет мебельщика — MebelTap" },
      { name: "description", content: "Регистрация мебельщиков-партнёров MebelTap и редактирование анкеты." },
      { property: "og:title", content: "Стать партнёром MebelTap" },
      { property: "og:description", content: "Зарегистрируйтесь как мебельщик и получайте заказы по Казахстану." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PartnerPage,
});

const PROFILE_COLUMNS = "id,name,phone,cities,categories,experience_years,about,status,updated_at" as const;
type Partner = Pick<Tables<"partners">, "id" | "name" | "phone" | "cities" | "categories" | "experience_years" | "about" | "status" | "updated_at">;
const STATUS_TEXT: Record<string, string> = {
  pending: "На проверке у администратора",
  approved: "Одобрена",
  rejected: "Отклонена",
};

function PartnerPage() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <section className="container-page max-w-2xl py-16">
      <h1 className="text-3xl font-medium">Кабинет мебельщика</h1>
      {session === undefined ? (
        <Loader2 className="mt-10 h-6 w-6 animate-spin" />
      ) : session ? (
        <ProfileForm key={session.user.id} session={session} />
      ) : (
        <AuthForm />
      )}
    </section>
  );
}

function AuthForm() {
  const authBusy = useRef(false);
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (authBusy.current) return;
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    if (password.length < 8) return setMsg({ ok: false, text: "Пароль — минимум 8 символов." });
    authBusy.current = true;
    setBusy(true);
    setMsg(null);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email, password, options: { emailRedirectTo: `${window.location.origin}/partner` },
        });
        if (error) return setMsg({ ok: false, text: "Не удалось зарегистрироваться. Попробуйте позже." });
        setMsg({ ok: true, text: "Мы отправили письмо. Откройте ссылку из письма (проверьте «Спам»), затем заполните анкету." });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) setMsg({ ok: false, text: "Неверный email или пароль, либо email не подтверждён." });
      }
    } catch {
      setMsg({ ok: false, text: "Не удалось связаться с сервером. Попробуйте ещё раз." });
    } finally {
      authBusy.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="mt-8 rounded-2xl border bg-card p-6">
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => { setMode("signup"); setMsg(null); }} className={mode === "signup" ? "btn-primary" : "btn-secondary"}>Регистрация</button>
        <button type="button" disabled={busy} onClick={() => { setMode("login"); setMsg(null); }} className={mode === "login" ? "btn-primary" : "btn-secondary"}>Вход</button>
      </div>
      <form onSubmit={onSubmit} className="mt-6 grid gap-4">
        <label className="grid gap-1 text-sm">Email
          <input name="email" type="email" autoComplete="email" required maxLength={255} className="rounded-lg border bg-background px-3 py-2" />
        </label>
        <label className="grid gap-1 text-sm">Пароль
          <input name="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={8} className="rounded-lg border bg-background px-3 py-2" />
        </label>
        {msg && <p className={msg.ok ? "text-sm text-wood" : "text-sm text-destructive"}>{msg.text}</p>}
        <button disabled={busy} className="btn-primary inline-flex justify-center">
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {mode === "signup" ? "Зарегистрироваться" : "Войти"}
        </button>
      </form>
    </div>
  );
}

function ProfileForm({ session }: { session: Session }) {
  const [p, setP] = useState<Partner | null | undefined>(undefined);
  const [loadError, setLoadError] = useState(false);
  const [revision, refresh] = useState(0);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    setP(undefined);
    setLoadError(false);
    async function loadProfile() {
      try {
        const { data, error } = await supabase.from("partners").select(PROFILE_COLUMNS)
          .eq("user_id", session.user.id).maybeSingle();
        if (!active) return;
        if (error) setLoadError(true);
        else setP(data);
      } catch {
        if (active) setLoadError(true);
      }
    }
    void loadProfile();
    return () => { active = false; };
  }, [session.user.id, revision]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving.current || p === undefined || loadError) return;
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const phone = normalizeKzPhone(String(f.get("phone") ?? ""));
    const cities = f.getAll("cities").map(String).filter((c) => CITIES.includes(c as never));
    const categories = f.getAll("categories").map(String).filter((c) => CATEGORIES.some((x) => x.value === c));
    const expRaw = String(f.get("experience") ?? "").trim();
    const experience_years = expRaw ? Number(expRaw) : null;
    const about = String(f.get("about") ?? "").trim().slice(0, 2000) || null;
    if (name.length < 2 || name.length > 100) return setMsg({ ok: false, text: "Укажите имя или название мастерской (2–100 символов)." });
    if (!phone) return setMsg({ ok: false, text: "Введите казахстанский номер, например +7 701 234 56 78." });
    if (!cities.length) return setMsg({ ok: false, text: "Выберите хотя бы один город." });
    if (!categories.length) return setMsg({ ok: false, text: "Выберите хотя бы одну специализацию." });
    if (experience_years !== null && (!Number.isInteger(experience_years) || experience_years < 0 || experience_years > 60))
      return setMsg({ ok: false, text: "Опыт — целое число лет от 0 до 60." });

    saving.current = true;
    setBusy(true);
    setMsg(null);
    try {
      const row = { name, phone, cities, categories, experience_years, about };
      const res = p
        ? await supabase.from("partners").update(row).eq("id", p.id).eq("user_id", session.user.id)
          .eq("updated_at", p.updated_at).select(PROFILE_COLUMNS).single()
        : await supabase.from("partners").insert({ ...row, user_id: session.user.id }).select(PROFILE_COLUMNS).single();
      if (res.error || !res.data) {
        setMsg({ ok: false, text: "Не удалось сохранить анкету. Если данные изменились, обновите анкету и повторите попытку." });
        return;
      }
      setP(res.data);
      setMsg({ ok: true, text: res.data.status === "pending" ? "Анкета сохранена и отправлена на проверку." : "Анкета сохранена." });
    } catch {
      setMsg({ ok: false, text: "Не удалось связаться с сервером. Попробуйте ещё раз." });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  if (loadError) return <div className="mt-8"><p role="alert">Не удалось загрузить анкету.</p><button className="btn-outline mt-3" onClick={() => refresh(v => v + 1)}>Повторить</button><button className="btn-outline mt-3 ml-2" onClick={() => supabase.auth.signOut()}>Выйти</button></div>;
  if (p === undefined) return <Loader2 className="mt-10 h-6 w-6 animate-spin" />;

  return (
    <div className="mt-8 rounded-2xl border bg-card p-6">
      <div className="flex items-center justify-between gap-4 text-sm">
        <span className="text-muted-foreground">{session.user.email}</span>
        <button disabled={busy} onClick={() => supabase.auth.signOut()} className="inline-flex items-center gap-1 hover:underline">
          <LogOut className="h-4 w-4" /> Выйти
        </button>
      </div>
      <button type="button" disabled={busy} onClick={() => { if (confirm("Обновить анкету? Несохранённые изменения будут потеряны.")) { setMsg(null); refresh(v => v + 1); } }} className="btn-outline mt-4">Обновить анкету</button>
      {p && <p className="mt-4 rounded-lg bg-muted px-3 py-2 text-sm">Статус анкеты: <b>{STATUS_TEXT[p.status] ?? p.status}</b></p>}
      <form onSubmit={onSubmit} className="mt-6 grid gap-5">
        <fieldset disabled={busy} className="grid gap-5">
        <label className="grid gap-1 text-sm">Имя или название мастерской *
          <input name="name" defaultValue={p?.name ?? ""} maxLength={100} className="rounded-lg border bg-background px-3 py-2" />
        </label>
        <label className="grid gap-1 text-sm">Телефон / WhatsApp *
          <input name="phone" type="tel" defaultValue={p?.phone ?? ""} placeholder="+7 701 234 56 78" className="rounded-lg border bg-background px-3 py-2" />
        </label>
        <fieldset className="text-sm">
          <legend className="mb-2">Города работы *</legend>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {CITIES.map((c) => (
              <label key={c} className="flex items-center gap-2">
                <input type="checkbox" name="cities" value={c} defaultChecked={p?.cities.includes(c)} /> {c}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="text-sm">
          <legend className="mb-2">Специализация *</legend>
          <div className="grid grid-cols-2 gap-1">
            {CATEGORIES.map((c) => (
              <label key={c.value} className="flex items-center gap-2">
                <input type="checkbox" name="categories" value={c.value} defaultChecked={p?.categories.includes(c.value)} /> {c.label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="grid gap-1 text-sm">Опыт, лет
          <input name="experience" type="number" min={0} max={60} defaultValue={p?.experience_years ?? ""} className="w-32 rounded-lg border bg-background px-3 py-2" />
        </label>
        <label className="grid gap-1 text-sm">О себе и ваших работах
          <textarea name="about" rows={4} maxLength={2000} defaultValue={p?.about ?? ""} className="rounded-lg border bg-background px-3 py-2" />
        </label>
        </fieldset>
        {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-sm text-wood" : "text-sm text-destructive"}>{msg.text}</p>}
        <button disabled={busy} className="btn-primary inline-flex justify-center">
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {p ? "Сохранить изменения" : "Отправить анкету"}
        </button>
        <p className="text-xs text-muted-foreground">После любого изменения анкета снова проходит проверку. Данные не публикуются без одобрения.</p>
      </form>
    </div>
  );
}
