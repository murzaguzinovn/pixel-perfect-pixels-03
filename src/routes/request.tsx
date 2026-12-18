import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { z } from "zod";
import { BUDGETS, CATEGORIES, CITIES, DEFAULT_CITY } from "@/lib/catalog";
import { MAX_PHOTOS, normalizeKzPhone, requestSchema, validatePhotos } from "@/lib/request-schema";
import { supabase } from "@/integrations/supabase/client";
import { notifyNewRequest } from "@/lib/telegram.functions";

export const Route = createFileRoute("/request")({
  validateSearch: z.object({ category: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Оставить заявку на мебель — MebelTap" },
      { name: "description", content: "Опишите мебель, которую хотите заказать, и мы подберём мастеров." },
      { property: "og:title", content: "Заявка на мебель на заказ — MebelTap" },
      { property: "og:description", content: "Бесплатная заявка без регистрации." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RequestPage,
});

type Errors = { [K in "customer_name"|"customer_phone"|"city"|"category"|"description"|"budget"|"desired_deadline"|"district"|"image_url"|"wishes"|"consent"|"photos"]?: string };

const opt = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

function RequestPage() {
  const { category } = Route.useSearch();
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const initialCategory = CATEGORIES.some((c) => c.value === category) ? category : "";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    const fd = new FormData(e.currentTarget);
    const files = (fd.getAll("photos") as File[]).filter((f) => f.size > 0);
    const data = Object.fromEntries([...fd.entries()].filter(([k]) => k !== "photos"));
    const parsed = requestSchema.safeParse({ ...data, consent: fd.get("consent") === "on" });
    const errs: Errors = {};
    if (!parsed.success) for (const issue of parsed.error.issues) errs[String(issue.path[0]) as keyof Errors] ??= issue.message;
    const photoErr = validatePhotos(files);
    if (photoErr) errs.photos = photoErr;
    setErrors(errs);
    setSubmitError(null);
    if (!parsed.success || photoErr) return;

    setSubmitting(true);
    try {
      const id = crypto.randomUUID();
      const photo_paths: string[] = [];
      for (const [i, file] of files.entries()) {
        const ext = file.type.split("/")[1] ?? "jpg";
        const path = `${id}/${i + 1}.${ext}`;
        const { error } = await supabase.storage.from("request-photos").upload(path, file, { contentType: file.type });
        if (error) throw new Error("Не удалось загрузить фото. Попробуйте другое фото или отправьте без него.");
        photo_paths.push(path);
      }
      const v = parsed.data;
      const { error } = await supabase.from("requests").insert({
        id,
        customer_name: v.customer_name,
        customer_phone: normalizeKzPhone(v.customer_phone)!,
        city: v.city,
        category: v.category,
        description: v.description,
        budget: opt(v.budget),
        desired_deadline: opt(v.desired_deadline),
        district: opt(v.district),
        image_url: opt(v.image_url),
        wishes: opt(v.wishes),
        photo_paths,
      });
      if (error?.code === "PT429") {
        throw new Error("Достигнут лимит заявок для этого номера. Попробуйте позже.");
      }
      if (error) throw new Error("Не удалось подтвердить сохранение заявки. Не отправляйте её повторно, пока не уточните статус.");
      // Notification failures must never affect the customer.
      notifyNewRequest({ data: { requestId: id } }).catch(() => {});
      setSaved(true);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Не удалось отправить заявку. Попробуйте ещё раз.");
    } finally {
      setSubmitting(false);
    }
  }

  if (saved) {
    return (
      <section className="container-page max-w-2xl py-16 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-success" />
        <h1 className="mt-5 text-3xl font-medium">Заявка отправлена</h1>
        <p className="mt-3 text-muted-foreground">Спасибо! Мы получили вашу заявку и свяжемся с вами по указанному номеру телефона.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/" className="btn-primary">На главную</Link>
          <button type="button" className="btn-outline" onClick={() => setSaved(false)}>Отправить ещё одну</button>
        </div>
      </section>
    );
  }

  return (
    <section className="container-page max-w-2xl py-12">
      <h1 className="text-3xl font-medium">Заявка на мебель</h1>
      <p className="mt-3 text-muted-foreground">Бесплатно и без регистрации. Поля со звёздочкой обязательны.</p>

      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
        <Field label="Ваше имя *" error={errors.customer_name}>
          <input name="customer_name" className="field" autoComplete="name" maxLength={80} />
        </Field>
        <Field label="Номер телефона *" error={errors.customer_phone}>
          <input name="customer_phone" type="tel" inputMode="tel" className="field" placeholder="+7 7XX XXX XX XX" autoComplete="tel" />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Город *" error={errors.city}>
            <select name="city" defaultValue={DEFAULT_CITY} className="field">
              {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Категория мебели *" error={errors.category}>
            <select name="category" defaultValue={initialCategory} className="field">
              <option value="" disabled>Выберите категорию</option>
              {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.form}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Описание заказа *" error={errors.description}>
          <textarea name="description" rows={5} maxLength={2000} className="field" placeholder="Например: угловая кухня 3 м, светлый фасад, столешница под камень" />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Примерный бюджет" error={errors.budget}>
            <select name="budget" defaultValue="" className="field">
              <option value="">Не указан</option>
              {BUDGETS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
            </select>
          </Field>
          <Field label="Желаемый срок" error={errors.desired_deadline}>
            <input name="desired_deadline" className="field" maxLength={100} placeholder="Например: до декабря" />
          </Field>
        </div>
        <Field label="Район или адрес (если важно)" error={errors.district}>
          <input name="district" className="field" maxLength={200} />
        </Field>
        <Field label={`Фото (до ${MAX_PHOTOS} шт., JPG/PNG/WEBP, до 5 МБ)`} error={errors.photos}>
          <input name="photos" type="file" multiple accept="image/jpeg,image/png,image/webp" className="field file:mr-3 file:rounded-md file:border-0 file:bg-sand file:px-3 file:py-1" />
        </Field>
        <Field label="Ссылка на фото или пример" error={errors.image_url}>
          <input name="image_url" type="url" className="field" maxLength={500} placeholder="https://" />
        </Field>
        <Field label="Дополнительные пожелания" error={errors.wishes}>
          <textarea name="wishes" rows={3} maxLength={1000} className="field" />
        </Field>

        <div>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="consent" className="mt-1 h-4 w-4 accent-[var(--primary)]" />
            <span>
              Я согласен(на) с <a href="/privacy" className="underline">политикой обработки персональных данных</a> и{" "}
              <a href="/terms" className="underline">условиями использования</a> *
            </span>
          </label>
          {errors.consent && <p className="mt-1 text-sm text-destructive">{errors.consent}</p>}
        </div>

        {submitError && (
          <div role="alert" className="flex gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <p>{submitError} </p>
          </div>
        )}

        <button type="submit" disabled={submitting} className="btn-primary w-full sm:w-auto disabled:opacity-60">
          {submitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Отправляем…</> : "Отправить заявку"}
        </button>
      </form>
    </section>
  );
}

function Field({ label, error, children }: { label: string; error?: string | undefined; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {error && <span className="mt-1 block text-sm text-destructive">{error}</span>}
    </label>
  );
}
