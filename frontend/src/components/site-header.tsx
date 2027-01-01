import Link from "next/link";
import { Dices, MapPin, Utensils } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { AuthNav } from "@/components/auth-nav";
import { PwaInstallButton } from "@/components/pwa-install-button";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link aria-label="Quanh Đây - Trang chủ" className="flex items-center gap-2.5" href="/">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Utensils className="size-5" />
          </span>
          <span className="text-lg font-extrabold tracking-tight">Quanh <span className="text-primary">Đây</span></span>
        </Link>

        <nav aria-label="Điều hướng chính" className="hidden items-center gap-7 text-sm font-medium text-muted-foreground sm:flex">
          <Link className="transition-colors hover:text-foreground" href="/search">Khám phá</Link>
          <Link className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground" href="/spin">
            <Dices className="size-4" /> Vòng quay món
          </Link>
          <a className="flex items-center gap-1.5 transition-colors hover:text-foreground" href="/search?area=ocean-park">
            <MapPin className="size-4" /> Ocean Park
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <PwaInstallButton />
          <Button asChild size="sm" variant="outline">
            <Link href="/suggestions/new">Thêm dịch vụ</Link>
          </Button>
          <AuthNav />
          <Button asChild className="hidden sm:inline-flex">
            <Link href="/search">Tìm quán gần bạn</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
