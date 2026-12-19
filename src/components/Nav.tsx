"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Today" },
  { href: "/mentor", label: "Jaanu" },
  { href: "/dsa", label: "DSA" },
  { href: "/revise", label: "Revise" },
  { href: "/tests", label: "Tests" },
  { href: "/mocks", label: "Mocks" },
  { href: "/notebook", label: "Notebook" },
  { href: "/contests", label: "Contests" },
  { href: "/progress", label: "Progress" },
  { href: "/roadmap", label: "Roadmap" },
  { href: "/placement", label: "Placement" },
  { href: "/barberbook", label: "BarberBook" },
  { href: "/resources", label: "Resources" },
  { href: "/calm", label: "Quiet" },
  { href: "/connect", label: "AI" },
  { href: "/profile", label: "Profile" },
];

export function Nav() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/90 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="relative mx-auto flex max-w-4xl items-center gap-1 px-4 py-2.5 sm:px-6">
        <Link href="/" className="mr-3 font-serif text-lg tracking-tight text-ink">
          Jaanu
        </Link>
        <nav className="nav-scroll hidden flex-1 gap-0.5 overflow-x-auto text-sm sm:flex">
          {/* The active highlight needs the URL; the links themselves render statically. */}
          <Suspense fallback={<NavLinks path={null} />}>
            <ActiveNavLinks />
          </Suspense>
        </nav>
        <span className="flex-1 sm:hidden" />
        <Suspense fallback={<MenuButton path={null} />}>
          <ActiveMenu />
        </Suspense>
        <ThemeToggle />
      </div>
    </header>
  );
}

function ActiveNavLinks() {
  const path = usePathname();
  // The login page of a locked copy: links would only bounce back here.
  if (path === "/login") return null;
  return <NavLinks path={path} />;
}

function ActiveMenu() {
  const path = usePathname();
  if (path === "/login") return null;
  // Remount on navigation so the menu closes after a link is tapped.
  return <MenuButton key={path} path={path} />;
}

/** Phones: one button showing where you are; tap for every page in a grid. */
function MenuButton({ path }: { path: string | null }) {
  const [open, setOpen] = useState(false);
  const current = path === null ? null : links.find((l) => (l.href === "/" ? path === "/" : path.startsWith(l.href)));
  return (
    <div className="sm:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-sm text-ink"
      >
        {current?.label ?? "Menu"}
        <svg viewBox="0 0 12 12" className={`h-3 w-3 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden>
          <path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 top-[53px] z-10 bg-bg/60" onClick={() => setOpen(false)} aria-hidden />
          <nav id="mobile-menu" className="absolute inset-x-0 top-full z-20 grid grid-cols-3 gap-1 border-b border-line bg-bg p-3 text-sm shadow-lg">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={current?.href === l.href ? "page" : undefined}
                className={`rounded-lg px-3 py-2.5 text-center ${current?.href === l.href ? "bg-surface-2 text-ink" : "text-muted"}`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </>
      )}
    </div>
  );
}

function NavLinks({ path }: { path: string | null }) {
  return links.map((l) => {
    const active = path !== null && (l.href === "/" ? path === "/" : path.startsWith(l.href));
    return (
      <Link
        key={l.href}
        href={l.href}
        aria-current={active ? "page" : undefined}
        // Keep the current page's link visible when the nav is scrolled sideways (phones, narrow windows).
        ref={active ? (el) => el?.scrollIntoView({ block: "nearest", inline: "nearest" }) : undefined}
        className={`rounded-md px-2 py-1 whitespace-nowrap ${active ? "bg-surface-2 text-ink" : "text-muted hover:text-ink"}`}
      >
        {l.label}
      </Link>
    );
  });
}

// The icon is chosen by CSS from <html data-theme>, so no state or hydration mismatch.
function ThemeToggle() {
  return (
    <button
      aria-label="Toggle dark / paper theme"
      title="Toggle dark / paper theme"
      className="rounded-md px-2 py-1 text-sm text-muted hover:text-ink"
      onClick={() => {
        const next = document.documentElement.dataset.theme === "paper" ? "dark" : "paper";
        document.documentElement.dataset.theme = next;
        localStorage.setItem("theme", next);
        document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "paper" ? "#f6f2e9" : "#1a1815");
      }}
    >
      <span className="theme-icon-dark">☀</span>
      <span className="theme-icon-paper">☾</span>
    </button>
  );
}
