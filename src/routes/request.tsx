import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Info } from "lucide-react";
import { z } from "zod";
import { BUDGETS, CATEGORIES } from "@/lib/catalog";
import { requestSchema } from "@/lib/request-schema";

export const Route = createFileRoute("/request")({
  validateSearch: z.object({ category: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Оставить заявку на мебель — MebelTap" },
      { name: "description", content: "Опишите мебель, которую хотите заказать в Костанае, и мы подберём мастеров." },
      { property: "og:title", content: "Заявка на мебель на заказ — MebelTap" },
      { property: "og:description", content: "Бесплатная заявка без регистрации." },
    ],
  }),
  component: RequestPage,
});

type Errors = { [K in "customer_name"|"customer_phone"|"category"|"description"|"budget"|"desired_deadline"|"district"|"image_url"|"wishes"|"consent"]?: string };

function RequestPage() {
  const { category } = Route.useSearch();
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState(false);
  const initialCategory = CATEGORIES.some((c) => c.value === category) ? category : "";

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data = Object.fromEntries(fd.entries());
    const parsed = requestSchema.safeParse({ ...data, consent: fd.get("consent") === "on" });
    if (!parsed.success) {
      const errs: Errors = {};
      for (const issue of parsed.error.issues) errs[String(issue.path[0]) as keyof Errors] ??= issue.message;
      setErrors(errs);
      setNotice(false);
      return;
    }
    setErrors({});
    // Stage 2: send to the server and navigate to the confirmation page only after it confirms saving.
    setNotice(true);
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
        <Field label="Категория мебели *" error={errors.category}>
          <select name="category" defaultValue={initialCategory} className="field">
            <option value="" disabled>Выберите категорию</option>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.form}</option>)}
          </select>
        </Field>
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

        {notice && (
          <div role="status" className="flex gap-3 rounded-xl border border-wood/40 bg-sand/50 p-4 text-sm">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-wood" />
            <p>Форма заполнена верно. Приём заявок пока подключается — заявка <strong>не отправлена</strong>. Сохранение в базу появится на следующем этапе.</p>
          </div>
        )}

        <button type="submit" className="btn-primary w-full sm:w-auto">Отправить заявку</button>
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
