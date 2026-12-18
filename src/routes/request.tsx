import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useRef, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { z } from "zod";
import { BUDGETS, CATEGORIES, CITIES, DEFAULT_CITY } from "@/lib/catalog";
import { MAX_PHOTOS, requestSchema, validatePhotos } from "@/lib/request-schema";
import { supabase } from "@/integrations/supabase/client";
import { reserveRequest, commitRequest, cancelPendingRequest } from "@/lib/request-submission.functions";
import { submissionFingerprint } from "@/lib/request-submission-hash";
import { submissionSchema } from "@/lib/request-submission";
import { pendingKey, restoreAttempt, uploadMissingPhotos, type PendingAttempt } from "@/lib/request-retry";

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


function RequestPage() {
  const { category } = Route.useSearch();
  const attempt = useRef<PendingAttempt | null>(null);
  const attemptLoaded = useRef(false);
  const busy = useRef(false);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [canRestart, setCanRestart] = useState(false);
  const [storageWarning, setStorageWarning] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const initialCategory = CATEGORIES.some((c) => c.value === category) ? category : "";

  function clearAttempt() {
    try { sessionStorage.removeItem(pendingKey); } catch { setStorageWarning(true); }
    attempt.current = null;
    attemptLoaded.current = true;
    setCanRestart(false);
  }

  function showSaved() {
    clearAttempt();
    setSaved(true);
    window.scrollTo({ top: 0 });
  }

  async function restart() {
    if (busy.current) return;
    if (!confirm("Проверить предыдущую заявку и закрыть незавершённую отправку?")) return;
    busy.current = true;
    setSubmitting(true);
    try {
      const pending = attempt.current;
      if (pending?.payloadHash) {
        const result = await cancelPendingRequest({ data: { ...pending, payloadHash: pending.payloadHash } });
        if (result.status === "committed") return showSaved();
        if (result.status === "missing") {
          if (!confirm("Сервер не нашёл предыдущую попытку. Начать новую отправку?")) return;
        } else if (result.status !== "cancelled") {
          setSubmitError("Не удалось проверить предыдущую заявку. Попробуйте ещё раз позже.");
          return;
        }
      } else if (!confirm("Статус старой попытки неизвестен. Новая отправка может создать повторную заявку. Продолжить?")) {
        return;
      }
      clearAttempt();
      setSubmitError("Можно отправить заявку с обновлёнными данными.");
    } catch {
      setSubmitError("Не удалось проверить предыдущую заявку. Попробуйте ещё раз позже.");
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current) return;
    const fd = new FormData(e.currentTarget);
    const files = (fd.getAll("photos") as File[]).filter((f) => f.name !== "");
    const data = Object.fromEntries([...fd.entries()].filter(([k]) => k !== "photos"));
    const parsed = requestSchema.safeParse({ ...data, consent: fd.get("consent") === "on" });
    const errs: Errors = {};
    if (!parsed.success) for (const issue of parsed.error.issues) errs[String(issue.path[0]) as keyof Errors] ??= issue.message;
    const photoErr = files.some((file) => file.size === 0) ? "Пустой файл. Выберите другое фото." : validatePhotos(files);
    if (photoErr) errs.photos = photoErr;
    setErrors(errs);
    setSubmitError(null);
    if (!parsed.success || photoErr) return;

    busy.current = true;
    setSubmitting(true);
    try {
      const photos = await Promise.all(files.map(async (file) => ({
        type: file.type,
        size: file.size,
        sha256: Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer())), b => b.toString(16).padStart(2, "0")).join(""),
      })));
      const candidate = submissionSchema.parse({
        id: crypto.randomUUID(), request: parsed.data, photos,
      });
      const fingerprint = await submissionFingerprint({
        ...candidate, id: "00000000-0000-4000-8000-000000000000",
      });
      if (!attemptLoaded.current) {
        try {
          attempt.current = restoreAttempt(sessionStorage);
          attemptLoaded.current = true;
        } catch (error) {
          if (error instanceof z.ZodError || error instanceof SyntaxError) {
            setCanRestart(true);
            setSubmitError("Не удалось восстановить предыдущую отправку. Проверьте её статус или начните новую.");
            return;
          }
          // The browser may block session storage. The current tab can still retry safely.
          setStorageWarning(true);
          attemptLoaded.current = true;
        }
      }
      if (attempt.current && attempt.current.fingerprint !== fingerprint) {
        setCanRestart(true);
        setSubmitError("Предыдущая отправка не подтверждена. Повторите её с исходными данными или проверьте и начните заново.");
        return;
      }
      attempt.current ??= { id: candidate.id, fingerprint };
      const id = attempt.current.id;
      const input = { ...candidate, id };
      attempt.current.payloadHash = await submissionFingerprint(input);
      try { sessionStorage.setItem(pendingKey, JSON.stringify(attempt.current)); }
      catch { setStorageWarning(true); }
      const reservation = await reserveRequest({ data: input });
      const failedUploads = reservation.status === "reserved"
        ? await uploadMissingPhotos(input, reservation.uploads, (upload) => {
          const file = files[upload.index];
          if (!file) throw new Error("Missing upload file");
          return supabase.storage.from("request-photos").uploadToSignedUrl(
            upload.path, upload.token, file, { contentType: file.type },
          );
        }) : 0;
      const result = reservation.status === "reserved"
        ? await commitRequest({ data: input }) : reservation;
      if (result.status === "committed") return showSaved();
      if (result.status === "expired" || reservation.status === "rate_limited") {
        clearAttempt();
        setSubmitError(result.status === "expired"
          ? "Срок резерва истёк. Нажмите «Отправить заявку» ещё раз."
          : "Достигнут лимит заявок. Попробуйте позже.");
        return;
      }
      setCanRestart(true);
      if (result.status === "rate_limited") {
        setSubmitError("Достигнут лимит заявок. Попробуйте позже с теми же данными.");
      } else if (result.status === "photo_invalid") {
        setSubmitError("Не удалось подтвердить содержимое фото. Проверьте и начните заново с другими файлами.");
      } else if (result.status === "photo_unavailable" || failedUploads) {
        setSubmitError("Не все фото загружены. Повторите отправку с теми же данными и фото.");
      } else {
        setSubmitError("Не удалось подтвердить заявку. Повторите отправку с теми же данными и фото.");
      }
    } catch {
      setCanRestart(attempt.current !== null);
      setSubmitError("Не удалось подтвердить заявку. Повторите отправку с теми же данными и фото.");
    } finally {
      busy.current = false;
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
        <fieldset disabled={submitting} className="space-y-5">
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

        </fieldset>
        {storageWarning && <p role="status" className="text-sm text-muted-foreground">Браузер не сохраняет состояние отправки. До подтверждения не закрывайте страницу.</p>}
        {submitError && (
          <div role="alert" className="flex gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <p>{submitError} </p>
          </div>
        )}

        <button type="submit" disabled={submitting} className="btn-primary w-full sm:w-auto disabled:opacity-60">
          {submitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Отправляем…</> : "Отправить заявку"}
        </button>
        {canRestart && <button type="button" disabled={submitting} onClick={restart} className="btn-outline w-full sm:w-auto sm:ml-3">Проверить и начать заново</button>}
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
