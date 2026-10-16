import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "О проекте — MebelTap" },
      { name: "description", content: "О проекте — сервис мебели на заказ в Костанае MebelTap." },
      { property: "og:title", content: "О проекте — MebelTap" },
      { property: "og:description", content: "О проекте — MebelTap, Костанай." },
    ],
  }),
  component: () => (
    <section className="prose-page">
      <h1>О проекте MebelTap</h1>
      <p>MebelTap — сервис для поиска мебельщиков в Костанае. Мы помогаем жителям города найти мастера для изготовления мебели на заказ.</p>
      <p>Сейчас мы принимаем заявки и подбираем мастеров вручную. Позже появятся каталог мебельщиков, готовая мебель и фурнитура.</p>
      <div className="pt-4"><Link to="/request" className="btn-primary">Оставить заявку</Link></div>
    </section>
  ),
});
