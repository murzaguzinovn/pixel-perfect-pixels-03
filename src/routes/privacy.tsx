import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Политика конфиденциальности — MebelTap" },
      { name: "description", content: "Политика конфиденциальности — сервис мебели на заказ в Костанае MebelTap." },
      { property: "og:title", content: "Политика конфиденциальности — MebelTap" },
      { property: "og:description", content: "Политика конфиденциальности — MebelTap, Костанай." },
    ],
  }),
  component: () => (
    <section className="prose-page">
      <h1>Политика конфиденциальности</h1>
      <p>Мы собираем только данные, которые вы указываете в заявке: имя, телефон и описание заказа.</p>
      <p>Данные используются только для обработки вашей заявки и подбора мебельщиков и не публикуются.</p>
      <p>Чтобы удалить свои данные, свяжитесь с нами. Полный текст политики будет дополнен.</p>
      <div className="pt-4"><Link to="/request" className="btn-primary">Оставить заявку</Link></div>
    </section>
  ),
});
