import { createFileRoute, Link } from "@tanstack/react-router";
import { Users } from "lucide-react";

export const Route = createFileRoute("/masters")({
  head: () => ({
    meta: [
      { title: "Мебельщики Костаная — MebelTap" },
      { name: "description", content: "Каталог мебельщиков и мастерских Костаная." },
      { property: "og:title", content: "Мебельщики Костаная — MebelTap" },
      { property: "og:description", content: "Каталог мастеров мебели на заказ." },
    ],
  }),
  component: () => (
    <section className="container-page py-16">
      <h1 className="text-3xl font-medium">Мебельщики</h1>
      <div className="mt-10 flex flex-col items-center rounded-2xl border border-dashed bg-muted/50 px-6 py-16 text-center">
        <Users className="h-10 w-10 text-wood" />
        <p className="mt-4 text-lg font-medium">Каталог мастеров пополняется</p>
        <p className="mt-2 max-w-md text-muted-foreground">Оставьте заявку — мы сами подберём подходящих мебельщиков.</p>
        <Link to="/request" className="btn-primary mt-6">Оставить заявку</Link>
      </div>
      <div className="mt-10 rounded-2xl border bg-card px-6 py-10 text-center">
        <p className="text-lg font-medium">Вы мебельщик?</p>
        <p className="mt-2 text-muted-foreground">Станьте партнёром MebelTap и получайте заказы от клиентов по всему Казахстану.</p>
        <a href={`https://wa.me/77777535312?text=${encodeURIComponent("Здравствуйте! Хочу стать партнёром MebelTap.")}`} target="_blank" rel="noopener noreferrer" className="btn-primary mt-6 inline-flex">Стать партнёром</a>
      </div>
    </section>
  ),
});
