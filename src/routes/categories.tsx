import { createFileRoute, Link } from "@tanstack/react-router";
import { CATEGORIES } from "@/lib/catalog";

export const Route = createFileRoute("/categories")({
  head: () => ({
    meta: [
      { title: "Категории мебели на заказ — MebelTap" },
      { name: "description", content: "Кухни, шкафы, спальни, детская и мягкая мебель на заказ в Костанае." },
      { property: "og:title", content: "Категории мебели — MebelTap" },
      { property: "og:description", content: "Выберите, какая мебель вам нужна." },
    ],
  }),
  component: () => (
    <section className="container-page py-16">
      <h1 className="text-3xl font-medium">Категории мебели</h1>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CATEGORIES.map((c) => (
          <Link key={c.value} to="/request" search={{ category: c.value }} className="flex items-center gap-4 rounded-xl border bg-card p-5 hover:border-wood hover:bg-sand/40">
            <c.icon className="h-6 w-6 text-wood" />
            <span className="font-medium">{c.label}</span>
          </Link>
        ))}
      </div>
    </section>
  ),
});
