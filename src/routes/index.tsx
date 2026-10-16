import { createFileRoute, Link } from "@tanstack/react-router";
import { ClipboardList, Handshake, Phone, Search } from "lucide-react";
import hero from "@/assets/hero-kitchen.jpg";
import { CATEGORIES } from "@/lib/catalog";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "MebelTap — найдите своего мебельщика в Костанае" },
      { name: "description", content: "Мебель на заказ в Костанае. Опишите, что вам нужно, и получите предложения от подходящих мастеров." },
      { property: "og:title", content: "MebelTap — найдите своего мебельщика" },
      { property: "og:description", content: "Мебель на заказ в Костанае: кухни, шкафы, спальни и многое другое." },
    ],
  }),
  component: Index,
});

const STEPS = [
  { icon: ClipboardList, text: "Расскажите, какая мебель вам нужна." },
  { icon: Search, text: "Мы поможем найти подходящих мебельщиков." },
  { icon: Handshake, text: "Выберите предложение и договоритесь об условиях напрямую." },
];

const WHY = [
  { title: "Бесплатно для клиента", text: "Оставить заявку можно без оплаты и без регистрации." },
  { title: "Одна заявка вместо десятка звонков", text: "Опишите задачу один раз — подбор мастеров мы берём на себя." },
  { title: "Договорённость напрямую", text: "Цену и сроки вы обсуждаете с мастером сами, без посредников в оплате." },
  { title: "Местный сервис", text: "Работаем в Костанае и подключаем мастеров из вашего города." },
];

function Index() {
  return (
    <>
      <section className="container-page grid items-center gap-10 py-12 md:grid-cols-2 md:py-20">
        <div>
          <p className="mb-4 inline-block rounded-full bg-sand px-3 py-1 text-xs font-medium text-accent-foreground">Костанай</p>
          <h1 className="text-4xl font-medium leading-tight sm:text-5xl">Найдите своего мебельщика</h1>
          <p className="mt-5 max-w-md text-lg text-muted-foreground">
            Мебель на заказ в Костанае. Опишите, что вам нужно, и получите предложения от подходящих мастеров.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/request" className="btn-primary">Оставить заявку</Link>
            <Link to="/masters" className="btn-outline">Посмотреть мебельщиков</Link>
          </div>
        </div>
        <img src={hero} alt="Светлая кухня из дерева, изготовленная на заказ" width={1600} height={1104} className="aspect-[4/3] w-full rounded-2xl object-cover" />
      </section>

      <section className="bg-muted/60 py-16">
        <div className="container-page">
          <h2 className="text-2xl font-medium sm:text-3xl">Как это работает</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <div key={i} className="rounded-xl border bg-card p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sand font-display text-sm text-accent-foreground">{i + 1}</span>
                  <s.icon className="h-5 w-5 text-wood" />
                </div>
                <p className="mt-4 font-medium">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <h2 className="text-2xl font-medium sm:text-3xl">Что вам нужно?</h2>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {CATEGORIES.filter((c) => !("formOnly" in c)).map((c) => (
            <Link key={c.value} to="/request" search={{ category: c.value }} className="group rounded-xl border bg-card p-5 transition-colors hover:border-wood hover:bg-sand/40">
              <c.icon className="h-6 w-6 text-wood" />
              <div className="mt-4 text-sm font-medium">{c.label}</div>
            </Link>
          ))}
        </div>
      </section>

      <section className="bg-muted/60 py-16">
        <div className="container-page">
          <h2 className="text-2xl font-medium sm:text-3xl">Почему MebelTap</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {WHY.map((w) => (
              <div key={w.title} className="rounded-xl border bg-card p-6">
                <h3 className="font-sans text-base font-semibold">{w.title}</h3>
                <p className="mt-2 text-muted-foreground">{w.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <div className="flex flex-col items-start gap-6 rounded-2xl bg-primary p-8 text-primary-foreground sm:p-12 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-medium sm:text-3xl">Готовы заказать мебель?</h2>
            <p className="mt-2 opacity-80">Заполнение заявки займёт пару минут.</p>
          </div>
          <Link to="/request" className="btn bg-sand text-accent-foreground hover:bg-accent"><Phone className="h-4 w-4" />Оставить заявку</Link>
        </div>
      </section>
    </>
  );
}
