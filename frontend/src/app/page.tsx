import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight, Dices, MapPin, Search, Sparkles } from "lucide-react";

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
        <section className="border-b border-amber-300/70 bg-amber-100/70 dark:border-amber-900/70 dark:bg-amber-950/25">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6 sm:py-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                <MapPin aria-hidden="true" className="size-3.5 text-primary" />
                OCEAN PARK · GIA LÂM
              </p>
              <h1 className="mt-1 text-2xl font-black leading-tight tracking-tight sm:text-3xl">
                Tìm quán ngon <span className="text-primary">quanh đây</span>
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
                  <span className="text-muted-foreground">{businesses.total} địa điểm</span>
                )}
                <Link
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  href="/spin"
                >
                  <Dices aria-hidden="true" className="size-3.5" />
                  Không biết ăn gì? Quay thử xem sao...
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="suggestions-title" className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-5">
          <div className="mb-3 flex items-center gap-2">
            <Sparkles aria-hidden="true" className="size-5 text-primary" />
            <h2 className="text-lg font-extrabold sm:text-xl" id="suggestions-title">Gợi ý cho bạn</h2>
          </div>
          <a
            aria-label="Mua sắm hoàn tiền tại hoantiennhanh.vn"
            className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-orange-100 px-4 py-3 text-orange-950 transition-colors hover:bg-orange-200 sm:gap-4 sm:px-5 sm:py-4 dark:bg-orange-950/50 dark:text-orange-50 dark:hover:bg-orange-950/70"
            href="https://hoantiennhanh.vn/"
            rel="noopener noreferrer"
            target="_blank"
          >
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-700 text-white dark:bg-orange-400 dark:text-orange-950"
            >
              <ArrowUpRight className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold leading-snug sm:text-base">
                Hoàn tiền khi mua hàng trên Shopee, TikTok Shop tại hoantiennhanh.vn
              </span>
            </span>
            <span className="hidden whitespace-nowrap rounded-xl bg-orange-700 px-3 py-2 text-xs font-bold text-white transition-colors group-hover:bg-orange-800 sm:inline-flex dark:bg-orange-400 dark:text-orange-950 dark:group-hover:bg-orange-300">
              Thử ngay
            </span>
          </a>
        </section>

        <section
          aria-label="Danh mục ăn uống"
          className="mx-auto mt-4 max-w-7xl px-4 py-3 sm:mt-5 sm:px-6 sm:py-4"
        >
          <nav aria-label="Khám phá quán theo loại" className="flex gap-2.5 overflow-x-auto pb-1 sm:flex-wrap sm:gap-x-3 sm:gap-y-3">
            {foodCategories.map((category) => (
              <Link
                className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-amber-300/80 px-3 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:bg-orange-50 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary dark:border-orange-900/80 dark:hover:bg-orange-950/30"
                href={`/search?category=${category.slug}&area=ocean-park`}
                key={category.id}
              >
                <span aria-hidden="true" className="text-xl leading-none">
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

        <section className="border-y border-amber-200/80 bg-amber-50/70 dark:border-amber-950 dark:bg-amber-950/20">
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
              <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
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
          <section
            aria-labelledby="upcoming-categories-title"
            className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-7"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Đang mở rộng</p>
                <h2 className="mt-1 text-lg font-extrabold sm:text-xl" id="upcoming-categories-title">
                  Sắp có thêm
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Nhiều lựa chọn mới đang được chuẩn bị quanh bạn.
                </p>
              </div>
              <ul className="flex flex-wrap gap-x-6 gap-y-3 sm:justify-end">
                {upcomingCategories.map((category) => (
                  <li className="inline-flex items-center gap-2 text-sm font-semibold" key={category.id}>
                    <span aria-hidden="true" className="text-xl leading-none">
                      {categoryEmojis[category.slug] ?? "✨"}
                    </span>
                    {category.name}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

      </main>
      <SiteFooter />
    </>
  );
}
