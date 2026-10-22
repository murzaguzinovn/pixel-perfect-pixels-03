import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { CATEGORIES } from "@/lib/catalog";

export const Route = createFileRoute("/admin/partners")({
  head: () => ({
    meta: [
      { title: "Партнёры — панель MebelTap" },
      { name: "description", content: "Модерация анкет мебельщиков." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Партнёры — панель MebelTap" },
      { property: "og:description", content: "Модерация анкет мебельщиков." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPartners,
});

type Partner = Tables<"partners">;
const STATUS = [
  { value: "pending", label: "На проверке" },
  { value: "approved", label: "Одобрена" },
  { value: "rejected", label: "Отклонена" },
];
const cat = (v: string) => CATEGORIES.find((c) => c.value === v)?.label ?? v;

function AdminPartners() {
  const navigate = useNavigate();
  const [state, setState] = useState<"loading" | "denied" | "ready">("loading");
  const [rows, setRows] = useState<Partner[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("partners").select("*").order("created_at", { ascending: false });
    if (error) setError("Не удалось загрузить анкеты.");
    else setRows(data);
  }, []);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return navigate({ to: "/admin/login" });
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", session.user.id).eq("role", "admin").maybeSingle();
      if (!data) return setState("denied");
      setState("ready");
      load();
    })();
  }, [navigate, load]);

  async function setStatus(id: string, status: string) {
    const { error } = await supabase.from("partners").update({ status }).eq("id", id);
    if (error) return setError("Не удалось изменить статус.");
    load();
  }

  if (state === "loading") return <div className="container-page py-16"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (state === "denied") return <div className="container-page py-16">Нет доступа.</div>;

  return (
    <section className="container-page py-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-medium">Анкеты мебельщиков</h1>
        <Link to="/admin" className="text-sm hover:underline">← К заявкам</Link>
      </div>
      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
      {rows.length === 0 && <p className="mt-8 text-muted-foreground">Анкет пока нет.</p>}
      <div className="mt-6 grid gap-4">
        {rows.map((p) => (
          <article key={p.id} className="rounded-2xl border bg-card p-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-base font-medium">{p.name}</p>
              <select value={p.status} onChange={(e) => setStatus(p.id, e.target.value)} className="rounded-lg border bg-background px-2 py-1">
                {STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <p className="mt-2"><a href={`tel:${p.phone}`} className="hover:underline">{p.phone}</a> · <a href={`https://wa.me/${p.phone.replace("+", "")}`} target="_blank" rel="noopener noreferrer" className="hover:underline">WhatsApp</a></p>
            <p className="mt-1 text-muted-foreground">Города: {p.cities.join(", ")}</p>
            <p className="text-muted-foreground">Специализация: {p.categories.map(cat).join(", ")}</p>
            {p.experience_years != null && <p className="text-muted-foreground">Опыт: {p.experience_years} лет</p>}
            {p.about && <p className="mt-2 whitespace-pre-line">{p.about}</p>}
            <p className="mt-2 text-xs text-muted-foreground">{new Date(p.created_at).toLocaleString("ru-RU")}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
