import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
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

type Partner = Pick<Tables<"partners">, "id" | "name" | "status" | "phone" | "cities" | "categories" | "experience_years" | "about" | "created_at">;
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

  const [page, setPage] = useState(0);
  const [total, setTotal] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, refresh] = useState(0);
  const size = 25;

  useEffect(() => {
    if (state !== "ready") return;
    let active = true;
    setLoading(true);
    setError(null);
    setRows([]);
    setTotal(null);
    async function readPage() {
      const query = supabase.from("partners")
        .select("id,name,status,phone,cities,categories,experience_years,about,created_at", { count: "exact" });
      
      const { data, count, error } = await query
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(page * size, (page + 1) * size - 1);
      if (!active) return;
      if (page && (error?.code === "PGRST103" || (!error && !data?.length))) {
        setPage(0);
        return;
      }
      if (error || count === null) setError("Не удалось загрузить список. Попробуйте ещё раз.");
      else {
        setRows(data ?? []);
        setTotal(count);
      }
      setLoading(false);
    }
    void readPage();
    return () => { active = false; };
  }, [state, page, revision]);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return navigate({ to: "/admin/login" });
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", session.user.id).eq("role", "admin").maybeSingle();
      if (!data) return setState("denied");
      setState("ready");

    })();
  }, [navigate]);

  async function setStatus(id: string, status: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error } = await supabase.from("partners").update({ status })
        .eq("id", id).select("id").single();
      if (error) setError("Смена статуса не подтверждена. Обновите список.");
      else refresh((v) => v + 1);
    } finally {
      setBusy(false);
    }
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
      <button className="btn-outline mt-3" disabled={busy || loading} onClick={() => refresh((v) => v + 1)}>Обновить</button>
      {loading && <p>Загрузка…</p>}
      {total === 0 && <p className="mt-8 text-muted-foreground">Анкет пока нет.</p>}
      <div className="mt-6 grid gap-4">
        {rows.map((p) => (
          <article key={p.id} className="rounded-2xl border bg-card p-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-base font-medium">{p.name}</p>
              <select disabled={busy} value={p.status} onChange={(e) => setStatus(p.id, e.target.value)} className="rounded-lg border bg-background px-2 py-1">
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
      {total !== null && total > size && (
        <nav aria-label="Страницы" className="mt-6 flex items-center gap-3">
          <button className="btn-outline" disabled={busy || !page} onClick={() => setPage(page - 1)}>Назад</button>
          <span>{page + 1} из {Math.ceil(total / size)}</span>
          <button className="btn-outline" disabled={busy || (page + 1) * size >= total} onClick={() => setPage(page + 1)}>Далее</button>
        </nav>
      )}
    </section>
  );
}
