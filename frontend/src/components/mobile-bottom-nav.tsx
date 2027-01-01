"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dices, House, Map, Plus } from "lucide-react";

const navigationItems = [
  { href: "/", label: "Trang chủ", icon: House },
  { href: "/search", label: "Khám phá", icon: Map },
  { href: "/spin", label: "Vòng quay", icon: Dices },
  { href: "/suggestions/new", label: "Thêm dịch vụ", icon: Plus },
];

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Điều hướng trên điện thoại"
      className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-[1200] grid grid-cols-4 border-t border-border/80 bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(0_0_0/0.06)] backdrop-blur sm:hidden"
    >
      {navigationItems.map(({ href, label, icon: Icon }) => {
        const active =
          href === "/"
            ? pathname === "/"
            : pathname === href || pathname.startsWith(`${href}/`) ||
              (href === "/search" && pathname.startsWith("/businesses/"));

        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={`mobile-bottom-nav-link flex min-h-16 flex-col items-center justify-center gap-1 px-1 pt-2 text-[10px] font-medium transition-colors ${
              active ? "text-primary" : "text-muted-foreground hover:text-foreground"
            }`}
            href={href}
            key={href}
          >
            <Icon aria-hidden="true" className="size-5" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
