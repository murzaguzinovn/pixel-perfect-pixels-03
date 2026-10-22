import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/contacts")({
  head: () => ({
    meta: [
      { title: "Контакты — MebelTap" },
      { name: "description", content: "Телефон, WhatsApp и email MebelTap. Алматы, Астана, Шымкент и весь Казахстан." },
      { property: "og:title", content: "Контакты — MebelTap" },
      { property: "og:description", content: "Свяжитесь с MebelTap: +7 777 753 53 12, WhatsApp, email." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <section className="prose-page">
      <h1>Контакты</h1>
      <p>Телефон: <a href="tel:+77777535312">+7 777 753 53 12</a></p>
      <p>WhatsApp: <a href="https://wa.me/77777535312" target="_blank" rel="noopener noreferrer">написать в WhatsApp</a></p>
      <p>Email: <a href="mailto:murzaguzinovn@gmail.com">murzaguzinovn@gmail.com</a></p>
      <p>Работаем в Алматы, Астане и Шымкенте, а также по всему Казахстану.</p>
      <div className="pt-4"><Link to="/request" className="btn-primary">Оставить заявку</Link></div>
    </section>
  ),
});
