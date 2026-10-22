import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";

const NAV = [
  { to: "/", label: "Главная" },
  { to: "/masters", label: "Мебельщики" },
  { to: "/how-it-works", label: "Как это работает" },
] as const;

export function SiteLayout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="container-page flex h-16 items-center justify-between">
          <Link to="/" className="font-display text-xl font-semibold tracking-tight">
            Mebel<span className="text-wood">Tap</span>
          </Link>
          <nav className="hidden items-center gap-7 text-sm md:flex">
            {NAV.map((n) => (
              <Link key={n.to} to={n.to} className="text-muted-foreground hover:text-foreground" activeProps={{ className: "text-foreground font-medium" }} activeOptions={{ exact: true }}>
                {n.label}
              </Link>
            ))}
            <Link to="/request" className="btn-primary py-2.5">Оставить заявку</Link>
          </nav>
          <button className="md:hidden p-2" aria-label="Меню" onClick={() => setOpen(!open)}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
        {open && (
          <nav className="container-page flex flex-col gap-1 pb-4 md:hidden">
            {NAV.map((n) => (
              <Link key={n.to} to={n.to} onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 hover:bg-muted">
                {n.label}
              </Link>
            ))}
            <Link to="/request" onClick={() => setOpen(false)} className="btn-primary mt-2">Оставить заявку</Link>
          </nav>
        )}
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t bg-muted/60">
        <div className="container-page grid gap-8 py-10 text-sm sm:grid-cols-3">
          <div>
            <div className="font-display text-lg font-semibold">Mebel<span className="text-wood">Tap</span></div>
            <p className="mt-2 text-muted-foreground">Мебель на заказ: Алматы, Астана, Шымкент и весь Казахстан.</p>
            <a href="tel:+77777535312" className="mt-2 block hover:underline">+7 777 753 53 12</a>
          </div>
          <div className="flex flex-col gap-2">
            <Link to="/about" className="hover:underline">О проекте</Link>
            <Link to="/contacts" className="hover:underline">Контакты</Link>
            <Link to="/categories" className="hover:underline">Категории мебели</Link>
          </div>
          <div className="flex flex-col gap-2">
            <Link to="/privacy" className="hover:underline">Политика конфиденциальности</Link>
            <Link to="/terms" className="hover:underline">Условия использования</Link>
          </div>
        </div>
        <div className="container-page flex justify-between pb-8 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} MebelTap</span>
          <Link to="/admin/login" className="opacity-60 hover:underline">Вход для администратора</Link>
        </div>
      </footer>
    </div>
  );
}
