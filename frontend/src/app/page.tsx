import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight, Dices, MapPin, Search } from "lucide-react";

import { BusinessCard } from "@/components/business-card";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, getBusinesses, getCategories, isNotFound } from "@/lib/api";
import type { BusinessPage, Category } from "@/lib/types";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Quán ăn, cà phê và dịch vụ tại Ocean Park, Gia Lâm",
  description:
    "Tìm quán ngon, xem menu và giá, khám phá cửa hàng và dịch vụ quanh đây - Vinhomes Ocean Park, Gia Lâm.",
  alternates: { canonical: "/" },
};

const categoryEmojis: Record<string, string> = {
  "quan-an": "🍜",
  cafe: "☕",
  "nha-hang": "🍽️",
  "tra-sua": "🧋",
  "fast-food": "🍔",
  bakery: "🥐",
  spa: "🧖",
  "pet-spa": "🐾",
  "hair-salon": "✂️",
  entertainment: "🎳",
};

async function loadHomeData() {
  try {
    const [categories, businesses] = await Promise.all([
      getCategories({ revalidate: 300 }),
      getBusinesses({ area: "ocean-park", page_size: 6, sort: "newest" }, { revalidate: 300 }),
    ]);
    return { categories, businesses, error: null as string | null };
  } catch (error) {
    if (error instanceof ApiError && !isNotFound(error)) {
      return { categories: [] as Category[], businesses: null as BusinessPage | null, error: error.message };
    }
    throw error;
  }
}

export default async function HomePage() {
  const { categories, businesses, error } = await loadHomeData();
  const foodRoot = categories.find((category) => category.slug === "an-uong");
  const foodCategories = categories.filter((category) => category.parent_id === foodRoot?.id);
  const upcomingCategories = categories.filter((category) => category.coming_soon);

  return (
    <>
      <SiteHeader />
      <main className="pb-6">
        <section className="border-b border-border/70 bg-secondary/30">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6 sm:py-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                <MapPin aria-hidden="true" className="size-3.5 text-primary" />
                OCEAN PARK · GIA LÂM
              </p>
              <h1 className="mt-1 text-2xl font-black leading-tight tracking-tight sm:text-3xl">
                Tìm quán ngon <span className="text-primary">quanh nhà</span>
              </h1>
            </div>

            <div className="w-full lg:max-w-xl">
              <form action="/search" className="flex items-center gap-1 rounded-xl border border-border bg-card p-1 shadow-sm">
                <label className="relative min-w-0 flex-1">
                  <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Tìm quán ăn, cà phê hoặc món ngon"
                    className="h-10 border-0 bg-transparent pl-9 text-sm shadow-none focus-visible:ring-0"
                    name="q"
                    placeholder="Tên quán, món ăn, tòa nhà..."
                  />
                </label>
                <input name="area" type="hidden" value="ocean-park" />
                <Button aria-label="Tìm quán" className="h-10 shrink-0 px-3" type="submit">
                  <span className="sm:hidden">Tìm</span>
                  <span className="hidden sm:inline">Tìm quán</span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Button>
              </form>

              <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                {businesses && (
                  <span className="text-muted-foreground">{businesses.total} địa điểm ăn uống</span>
                )}
                <Link
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  href="/spin"
                >
                  <Dices aria-hidden="true" className="size-3.5" />
                  Chọn ngẫu nhiên
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-3 sm:px-6 sm:py-4">
          <nav aria-label="Khám phá quán theo loại" className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap">
            {foodCategories.map((category) => (
              <Link
                className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-2xl border border-border/70 bg-card px-3 text-sm font-semibold shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
                href={`/search?category=${category.slug}&area=ocean-park`}
                key={category.id}
              >
                <span aria-hidden="true" className="grid size-7 place-items-center rounded-xl bg-secondary text-base">
                  {categoryEmojis[category.slug] ?? "🍴"}
                </span>
                {category.name}
              </Link>
            ))}
          </nav>
          {!foodCategories.length && !error && (
            <p className="mt-3 text-sm text-muted-foreground">Danh mục ăn uống chưa được cấu hình.</p>
          )}
        </section>

        <section className="border-y border-border/70 bg-muted/30">
          <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-7">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="text-lg font-extrabold sm:text-xl">Quán mới thêm</h2>
              <Button asChild size="sm" variant="outline">
                <Link href="/search">Xem tất cả địa điểm <ArrowRight aria-hidden="true" className="size-4" /></Link>
              </Button>
            </div>

            {error ? (
              <div className="mt-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">
                Không tải được dữ liệu: {error}
              </div>
            ) : businesses?.items.length ? (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {businesses.items.map((business) => <BusinessCard business={business} key={business.id} />)}
              </div>
            ) : (
              <div className="mt-3 rounded-2xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
                Chưa có địa điểm được duyệt tại khu vực này.
              </div>
            )}
          </div>
        </section>

        {upcomingCategories.length > 0 && (
          <section className="mx-auto max-w-7xl px-4 py-3 text-sm text-muted-foreground sm:px-6">
            <span className="font-semibold text-foreground">Sắp có thêm: </span>
            {upcomingCategories.map((category, index) => (
              <span key={category.id}>
                {index > 0 ? ", " : ""}
                {category.name}
              </span>
            ))}
          </section>
        )}

        <section className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
          <a
            aria-label="Mua sắm hoàn tiền tại hoantiennhanh.vn"
            className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-primary/15 bg-gradient-to-r from-primary/5 via-background to-amber-500/10 p-4 shadow-sm transition-colors hover:border-primary/35 hover:bg-primary/10 sm:gap-4 sm:p-5"
            href="https://hoantiennhanh.vn/"
            rel="noopener noreferrer"
            target="_blank"
          >
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary sm:size-12"
            >
              <ArrowUpRight className="size-5 sm:size-6" />
            </span>
            <span className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-primary sm:text-xs">
                GỢI Ý CHO BẠN
              </span>
              <span className="mt-1 block text-sm font-bold leading-snug sm:text-base">
                Hoàn tiền khi mua hàng trên Shopee, TikTok Shop tại hoantiennhanh.vn
              </span>
              <span className="mt-1 block text-xs text-muted-foreground sm:text-sm">
                Hoàn tiền 90% hoa hồng, mời bạn nhận thêm 5% hoa hồng.
              </span>
            </span>
            <span className="hidden whitespace-nowrap rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors group-hover:bg-primary/90 sm:inline-flex">
              Thử ngay
            </span>
          </a>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
