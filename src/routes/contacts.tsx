import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/contacts")({
  head: () => ({
    meta: [
      { title: "Контакты — MebelTap" },
      { name: "description", content: "Контакты — сервис мебели на заказ в Костанае MebelTap." },
      { property: "og:title", content: "Контакты — MebelTap" },
      { property: "og:description", content: "Контакты — MebelTap, Костанай." },
    ],
  }),
  component: () => (
    <section className="prose-page">
      <h1>Контакты</h1>
      <p>Контактные данные MebelTap скоро появятся на этой странице.</p>
      <p>Пока самый быстрый способ связаться — оставить заявку.</p>
      <div className="pt-4"><Link to="/request" className="btn-primary">Оставить заявку</Link></div>
    </section>
  ),
});
