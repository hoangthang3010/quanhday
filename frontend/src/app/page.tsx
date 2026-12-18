import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight, Clock3, Dices, MapPin, MapPinned, MoveDown, Search, Sparkles } from "lucide-react";

import { BusinessCard } from "@/components/business-card";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
      <main>
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 size-[34rem] rounded-full bg-primary/10 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-28 size-[30rem] rounded-full bg-amber-400/10 blur-3xl" />
          <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 pb-14 pt-14 sm:px-6 sm:pb-20 sm:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
            <div>
              <Badge className="gap-1.5 bg-primary/10 text-primary">
                <MapPin className="size-3.5" /> OCEAN PARK · GIA LÂM
              </Badge>
              <h1 className="mt-6 max-w-2xl text-4xl font-black leading-[1.08] tracking-tight sm:text-6xl">
                Chưa biết ăn gì,
                <span className="block text-primary">&quot;quanh đây&quot; giúp bạn.</span>
              </h1>

              <div className="mt-7 flex items-center justify-center gap-2 text-sm font-semibold text-primary sm:justify-end">
                <MoveDown aria-hidden="true" className="size-4 animate-bounce motion-reduce:animate-none" />
                <span>Bấm “Khám phá ngay” để mở bản đồ quán ăn!</span>
              </div>
              <form action="/search" className="mt-2 flex max-w-2xl flex-col gap-2 rounded-2xl border border-border bg-card p-2 shadow-lg shadow-primary/5 sm:flex-row">
                <label className="relative flex-1">
                  <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Tìm quán ăn, cà phê hoặc món ngon"
                    className="h-12 border-0 bg-transparent pl-11 shadow-none focus-visible:ring-0"
                    name="q"
                    placeholder="Bạn muốn ăn gì hôm nay?"
                  />
                </label>
                <input name="area" type="hidden" value="ocean-park" />
                <Button className="h-12 shrink-0" size="lg" type="submit">
                  Khám phá ngay <MapPinned aria-hidden="true" className="size-4" />
                </Button>
              </form>
              <Button asChild className="mt-3" variant="outline">
                <Link href="/spin">
                  <Dices aria-hidden="true" className="size-4" />
                  Không biết ăn gì? Quay thử đê
                </Link>
              </Button>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><Sparkles className="size-4 text-amber-500" /> Ăn uống địa phương</span>
                <span className="inline-flex items-center gap-1.5"><MapPin className="size-4 text-primary" /> Ocean Park, Gia Lâm</span>
                {businesses && <span>{businesses.total} địa điểm đang khám phá</span>}
              </div>
            </div>

            <div className="relative mx-auto hidden w-full max-w-xl md:block">
              <div className="relative overflow-hidden rounded-[2rem] border border-orange-200/70 bg-gradient-to-br from-orange-100 via-amber-50 to-rose-100 p-6 shadow-2xl shadow-orange-900/10 dark:border-orange-900/40 dark:from-orange-950 dark:via-amber-950 dark:to-rose-950 sm:p-8">
                <div className="absolute -right-8 -top-8 size-36 rounded-full border-[18px] border-white/40 dark:border-white/5" />
                <div className="relative grid aspect-[1.15] place-items-center overflow-hidden rounded-[1.5rem] bg-white/45 dark:bg-black/15">
                  <div className="absolute inset-0 opacity-30" style={{ backgroundImage: "radial-gradient(#9a5d40 1px, transparent 1px)", backgroundSize: "22px 22px" }} />
                  <div aria-hidden className="relative flex items-end gap-3 text-7xl drop-shadow-md sm:text-8xl">
                    <span className="rotate-[-10deg]">🍜</span>
                    <span className="z-10 -mb-2">🥢</span>
                    <span className="rotate-[10deg]">🥟</span>
                  </div>
                  <div className="absolute bottom-4 left-4 rounded-2xl border border-border/60 bg-background/90 p-3 shadow-lg backdrop-blur">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-primary"><MapPin className="size-3.5" /> Gần bạn tại Ocean Park</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">Quán ngon trong vài bước chân</p>
                  </div>
                  <div className="absolute right-4 top-4 rounded-2xl border border-border/60 bg-background/90 p-3 shadow-lg backdrop-blur">
                    <p className="flex items-center gap-1.5 text-xs font-semibold"><Clock3 className="size-3.5 text-emerald-600" /> Mở cửa hôm nay</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">Tìm nhanh, chọn dễ</p>
                  </div>
                </div>
                <div className="relative mt-5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold">Có gì ngon quanh đây?</p>
                    <p className="mt-1 text-sm text-muted-foreground">Khám phá quán theo gu của bạn</p>
                  </div>
                  <Button asChild className="size-11 shrink-0 p-0" aria-label="Khám phá địa điểm">
                    <Link href="/search"><ArrowUpRight className="size-5" /></Link>
                  </Button>
                </div>
              </div>
              <div aria-hidden className="absolute -bottom-4 -left-4 -z-10 size-28 rounded-3xl bg-primary/15 blur-xl" />
            </div>
          </div>
        </section>

        <section className="mx-auto mt-10 max-w-7xl px-4 pb-3 sm:px-6 sm:pb-5">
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

        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.16em] text-primary">Chọn theo sở thích</p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Danh mục địa phương</h2>
            </div>
            <Link className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline" href="/search">
              Xem tất cả <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {foodCategories.map((category) => (
              <Link
                className="group rounded-2xl border border-border bg-card p-4 transition-all hover:-translate-y-1 hover:border-primary/40 hover:shadow-md"
                href={`/search?category=${category.slug}&area=ocean-park`}
                key={category.id}
              >
                <span aria-hidden className="grid size-12 place-items-center rounded-2xl bg-secondary text-2xl transition-colors group-hover:bg-primary/10">
                  {categoryEmojis[category.slug] ?? "🍴"}
                </span>
                <span className="mt-3 block font-bold">{category.name}</span>
                <span className="mt-1 block text-xs text-muted-foreground">Khám phá quanh đây</span>
              </Link>
            ))}
            {upcomingCategories.map((category) => (
              <Card className="bg-muted/50" key={category.id}>
                <CardContent className="p-4">
                  <span aria-hidden className="grid size-12 place-items-center rounded-2xl bg-background text-2xl opacity-70">
                    {categoryEmojis[category.slug] ?? "✨"}
                  </span>
                  <span className="mt-3 block font-bold text-muted-foreground">{category.name}</span>
                  <span className="mt-1 block text-xs text-primary">Sắp ra mắt</span>
                </CardContent>
              </Card>
            ))}
          </div>
          {!foodCategories.length && !error && (
            <p className="mt-4 text-sm text-muted-foreground">Danh mục ăn uống chưa được cấu hình.</p>
          )}
        </section>

        <section className="border-y border-border/70 bg-muted/30">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.16em] text-primary">Ocean Park, Gia Lâm</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Khám phá quanh bạn</h2>
              </div>
              <Button asChild variant="outline"><Link href="/search">Tất cả địa điểm <ArrowRight className="size-4" /></Link></Button>
            </div>

            {error ? (
              <div className="mt-6 rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive" role="alert">
                Không tải được dữ liệu: {error}
              </div>
            ) : businesses?.items.length ? (
              <div className="mt-6 grid gap-3 md:grid-cols-2">
                {businesses.items.map((business) => <BusinessCard business={business} key={business.id} />)}
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
                Chưa có địa điểm được duyệt tại khu vực này.
              </div>
            )}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
          <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-primary px-6 py-8 text-primary-foreground sm:flex-row sm:items-center sm:px-10 sm:py-10">
            <div>
              <p className="text-sm font-semibold text-primary-foreground/75">Đang ở Ocean Park?</p>
              <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">Món ngon có thể ở ngay góc phố.</h2>
            </div>
            <Button asChild className="bg-background text-foreground hover:bg-background/90">
              <Link href="/search">Bắt đầu tìm kiếm <ArrowRight className="size-4" /></Link>
            </Button>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
