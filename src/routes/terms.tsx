import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Условия использования — MebelTap" },
      { name: "description", content: "Условия использования — сервис мебели на заказ в Костанае MebelTap." },
      { property: "og:title", content: "Условия использования — MebelTap" },
      { property: "og:description", content: "Условия использования — MebelTap, Костанай." },
    ],
  }),
  component: () => (
    <section className="prose-page">
      <h1>Условия использования</h1>
      <p>MebelTap помогает найти мебельщика, но не является стороной договора между клиентом и мастером.</p>
      <p>Цены, сроки и качество работ согласуются с мастером напрямую. Платформа не принимает оплату. Полный текст условий будет дополнен.</p>
      <div className="pt-4"><Link to="/request" className="btn-primary">Оставить заявку</Link></div>
    </section>
  ),
});
