import { requestPhotos } from "@/lib/admin-photos";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2, LogOut, RefreshCw, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { BUDGETS, CATEGORIES, STATUSES } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [
      { title: "Заявки — панель MebelTap" },
      { name: "description", content: "Управление заявками клиентов MebelTap." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Заявки — панель MebelTap" },
      { property: "og:description", content: "Управление заявками клиентов." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

type Req = Pick<Tables<"requests">, "id" | "created_at" | "customer_name" | "customer_phone" | "city" | "category" | "budget" | "status" | "description" | "desired_deadline" | "district" | "wishes" | "image_url" | "photo_paths">;
type State = "loading" | "denied" | "ready";

const catLabel = (v: string) => CATEGORIES.find((c) => c.value === v)?.form ?? v;
const budgetLabel = (v: string | null) => (v ? BUDGETS.find((b) => b.value === v)?.label ?? v : "—");

function AdminPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<State>("loading");
  const [rows, setRows] = useState<Req[]>([]);
  const [filter, setFilter] = useState<string>("all");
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
      let query = supabase.from("requests")
        .select("id,created_at,customer_name,customer_phone,city,category,budget,status,description,desired_deadline,district,wishes,image_url,photo_paths", { count: "exact" });
      if (filter !== "all") query = query.eq("status", filter);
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
  }, [state, page, filter, revision]);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return navigate({ to: "/admin/login" });
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", session.user.id).eq("role", "admin").maybeSingle();
      if (!data) return setState("denied");
      setState("ready");

    })();
  }, [navigate]);

  async function logout() {
    await supabase.auth.signOut();
    navigate({ to: "/admin/login" });
  }

  async function setStatus(id: string, status: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error } = await supabase.from("requests").update({ status })
        .eq("id", id).select("id").single();
      if (error) setError("Смена статуса не подтверждена. Обновите список.");
      else refresh((v) => v + 1);
    } finally {
      setBusy(false);
    }
  }

  const [warning, setWarning] = useState("");
  async function remove(req: Req) {
    if (busy || !confirm(`Удалить заявку от ${req.customer_name}?`)) return;
    setBusy(true);
    setWarning("");
    try {
      const { data, error } = await supabase.from("requests").delete()
        .eq("id", req.id).select("id,photo_paths").single();
      if (error || !data) return setError("Удаление не подтверждено. Обновите список.");
      refresh((v) => v + 1);
      const paths = requestPhotos(data.id, data.photo_paths);
      let incomplete = paths.length !== data.photo_paths.length;
      if (paths.length) {
        const result = await supabase.storage.from("request-photos").remove(paths);
        incomplete ||= !!result.error || result.data?.length !== paths.length;
      }
      if (incomplete) setWarning("Заявка удалена. Проверьте оставшиеся фото в папке " + data.id);
    } finally {
      setBusy(false);
    }
  }

  if (state === "loading") return <div className="container-page py-16"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (state === "denied")
    return (
      <section className="container-page max-w-md py-16">
        <h1 className="text-2xl font-medium">Нет доступа</h1>
        <p className="mt-3 text-muted-foreground">У этой учётной записи нет прав администратора.</p>
        <button onClick={logout} className="btn-outline mt-6">Выйти</button>
      </section>
    );



  return (
    <section className="container-page py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-medium">Заявки <span className="text-muted-foreground">({total ?? "…"})</span></h1>
        <div className="flex gap-2">
          <button disabled={busy || loading} onClick={() => refresh((v) => v + 1)} className="btn-outline py-2"><RefreshCw className="h-4 w-4" /> Обновить</button>
          <button onClick={logout} className="btn-outline py-2"><LogOut className="h-4 w-4" /> Выйти</button>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap gap-2 text-sm">
        {[{ value: "all", label: "Все" }, ...STATUSES].map((s) => (
          <button key={s.value} disabled={busy} onClick={() => { setFilter(s.value); setPage(0); }}
            className={`rounded-full border px-3 py-1 ${filter === s.value ? "bg-primary text-primary-foreground" : ""}`}>
            {s.label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
      {warning && <p role="alert">{warning}</p>}
      {loading ? <p>Загрузка…</p> : total === 0 ? (
        <p className="mt-10 text-muted-foreground">Заявок пока нет. <Link to="/request" className="underline">Форма заявки</Link></p>
      ) : (
        <div className="mt-6 space-y-4">
          {rows.map((r) => <RequestCard busy={busy} key={r.id} r={r} onStatus={setStatus} onDelete={remove} />)}
        </div>
      )}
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

function RequestCard({ busy, r, onStatus, onDelete }: { busy: boolean; r: Req; onStatus: (id: string, s: string) => void; onDelete: (r: Req) => void }) {
  const [photos, setPhotos] = useState<string[]>([]);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [missing, setMissing] = useState(false);
  async function showPhotos() {
    const paths = requestPhotos(r.id, r.photo_paths);
    if (!paths.length) return setMissing(true);
    setPending(true);
    try {
      const { data } = await supabase.storage.from("request-photos").createSignedUrls(paths, 600);
      const urls = (data ?? []).flatMap((d) => d.signedUrl ? [d.signedUrl] : []);
      setPhotos(urls);
      setMissing(urls.length !== r.photo_paths.length);
    } finally {
      setPending(false);
    }
  }

  return (
    <article className="rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString("ru-RU")}</p>
          <h2 className="mt-1 text-lg font-medium">{r.customer_name} · <a href={`tel:${r.customer_phone}`} className="underline">{r.customer_phone}</a></h2>
          <a
            href={`https://wa.me/${r.customer_phone.replace(/\D/g, "")}?text=${encodeURIComponent("Здравствуйте! Вы оставляли заявку на изготовление мебели на сервисе MebelTap. Подскажите, актуально?")}`}
            target="_blank" rel="noopener noreferrer" className="btn-primary mt-2 inline-flex py-2 text-sm"
          >Написать в WhatsApp</a>
          <p className="text-sm text-muted-foreground">{r.city} · {catLabel(r.category)} · {budgetLabel(r.budget)}</p>
        </div>
        <div className="flex items-center gap-2">
          <select disabled={busy} value={r.status} onChange={(e) => onStatus(r.id, e.target.value)} className="field py-1.5" aria-label="Статус">
            {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          <button disabled={busy} onClick={() => onDelete(r)} className="btn-outline p-2" aria-label="Удалить"><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm">{r.description}</p>
      <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
        {r.desired_deadline && <div><dt className="inline text-muted-foreground">Срок: </dt><dd className="inline">{r.desired_deadline}</dd></div>}
        {r.district && <div><dt className="inline text-muted-foreground">Район: </dt><dd className="inline">{r.district}</dd></div>}
        {r.wishes && <div className="sm:col-span-2"><dt className="inline text-muted-foreground">Пожелания: </dt><dd className="inline">{r.wishes}</dd></div>}
        {r.image_url && /^https?:\/\//i.test(r.image_url) && <div className="sm:col-span-2"><dt className="inline text-muted-foreground">Ссылка: </dt><dd className="inline"><a href={r.image_url} target="_blank" rel="noopener noreferrer nofollow" className="underline break-all">{r.image_url}</a></dd></div>}
      </dl>
      {r.photo_paths.length > 0 && (
        <button className="btn-outline mt-3" disabled={pending} onClick={showPhotos}>
          {pending ? "Загрузка…" : photos.length ? "Обновить фото" : "Показать фото"}
        </button>
      )}
      {missing && <p role="alert">Часть фотографий недоступна.</p>}
      {photos.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {photos.map((u, index) => (
            <Button key={u} variant="ghost" className="h-24 w-24 overflow-hidden p-0" aria-label={`Просмотреть фото ${index + 1}`} onClick={() => setSelectedPhoto(u)}>
              <img src={u} alt="Фото к заявке" className="h-24 w-24 rounded-lg object-cover" />
            </Button>
          ))}
        </div>
      )}
      <Dialog open={selectedPhoto !== null} onOpenChange={(open) => { if (!open) setSelectedPhoto(null); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-4xl" aria-describedby={undefined}>
          <DialogTitle>Фото к заявке</DialogTitle>
          {selectedPhoto && <img src={selectedPhoto} alt="Фото к заявке — полный размер" className="max-h-[75dvh] w-full object-contain" />}
        </DialogContent>
      </Dialog>
    </article>
  );
}
