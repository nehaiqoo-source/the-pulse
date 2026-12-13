import Link from "next/link";
import { Logo } from "@/components/Logo";

type NavKey = "feed" | "calls" | "debates";

const NAV: { key: NavKey; href: string; label: string }[] = [
  { key: "feed", href: "/", label: "Feed" },
  { key: "calls", href: "/calls", label: "🎯 Calls" },
  { key: "debates", href: "/debates", label: "⚔️ Debates" },
];

/**
 * Shared logo + nav used on every page so there's always a link back home and
 * a consistent sense of place. The logo's ping is a literal heartbeat/vital-
 * signs blip, not decoration -- it's the one animated element on the site.
 */
export function SiteHeader({ active }: { active: NavKey }) {
  return (
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <Link href="/" className="flex items-center group shrink-0 transition-opacity hover:opacity-80">
        <Logo className="h-7 sm:h-8 w-auto" />
      </Link>
      <nav className="flex items-center gap-1.5 text-sm">
        {NAV.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            aria-current={active === item.key ? "page" : undefined}
            className={
              active === item.key
                ? "rounded-full px-3 py-1.5 bg-accent text-white font-medium"
                : "rounded-full px-3 py-1.5 border border-line text-muted hover:text-fg hover:border-accent/40 transition-colors"
            }
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
