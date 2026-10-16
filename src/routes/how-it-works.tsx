import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "Как это работает — MebelTap" },
      { name: "description", content: "Как это работает — сервис мебели на заказ в Костанае MebelTap." },
      { property: "og:title", content: "Как это работает — MebelTap" },
      { property: "og:description", content: "Как это работает — MebelTap, Костанай." },
    ],
  }),
  component: () => (
    <section className="prose-page">
      <h1>Как работает MebelTap</h1>
      <p>1. Вы оставляете заявку: описываете, какая мебель нужна, бюджет и сроки.</p>
      <p>2. Мы изучаем заявку и подбираем подходящих мебельщиков Костаная.</p>
      <p>3. Вы выбираете предложение и договариваетесь об условиях с мастером напрямую. Оплата идёт мастеру, а не платформе.</p>
      <div className="pt-4"><Link to="/request" className="btn-primary">Оставить заявку</Link></div>
    </section>
  ),
});
