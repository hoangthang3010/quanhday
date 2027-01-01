import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Clock3, ExternalLink, MapPin, MapPinned, Phone } from "lucide-react";
import { notFound } from "next/navigation";

import { ClosedBusinessReport } from "@/components/closed-business-report";
import { CategoryIcon } from "@/components/category-icon";
import { DirectionsButton } from "@/components/directions-button";
import { MobileBackButton } from "@/components/mobile-back-button";
import { MapShell } from "@/components/map-shell";
import { QualityComplaint } from "@/components/quality-complaint";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getBusiness, getBusinessMenu, isNotFound } from "@/lib/api";
import { SITE_URL } from "@/lib/site";
import {
  externalUrl,
  formatBusinessPrice,
  formatPrice,
  getBusinessBrandLogo,
  getCategoryLabel,
  getOpeningStatus,
  openingStatusBadgeClasses,
  openingStatusLabels,
  serviceModeLabels,
} from "@/lib/utils";
import type { Business, MenuItem } from "@/lib/types";

export const revalidate = 300;
const FOOD_CATEGORY_SLUGS = new Set([
  "quan-an",
  "cafe",
  "nha-hang",
  "tra-sua",
  "fast-food",
  "bakery",
]);

type PageProps = { params: Promise<{ slug: string }> };

async function loadBusiness(slug: string): Promise<{ business: Business; menu: MenuItem[] }> {
  try {
    const business = await getBusiness(slug);
    const menu = await getBusinessMenu(business.id);
    return { business, menu };
  } catch (error) {
    if (isNotFound(error)) notFound();
    throw error;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const business = await getBusiness(slug);
    const rawDescription =
      business.description?.trim() ||
      `${business.name} tại ${business.address ?? "Ocean Park, Gia Lâm"}. Xem thông tin, giờ mở cửa và chỉ đường trên Quanh Đây.`;
    const description =
      rawDescription.length > 160 ? `${rawDescription.slice(0, 157).trimEnd()}…` : rawDescription;
    const canonical = `/businesses/${business.slug}`;
    return {
      title: business.name,
      description,
      alternates: { canonical },
      openGraph: {
        type: "website",
        url: canonical,
        title: business.name,
        description,
        images: business.images[0]?.image_url ? [business.images[0].image_url] : undefined,
      },
      twitter: {
        card: "summary_large_image",
        title: business.name,
        description,
        images: business.images[0]?.image_url ? [business.images[0].image_url] : undefined,
      },
    };
  } catch (error) {
    if (isNotFound(error)) return { title: "Không tìm thấy địa điểm · Quanh Đây" };
    throw error;
  }
}

function getZaloUrl(value: string) {
  if (/^https?:\/\//i.test(value)) return value;
  const phone = value.replace(/[^\d]/g, "");
  return `https://zalo.me/${phone || encodeURIComponent(value)}`;
}

function openingHours(business: Business) {
  const weekdays = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"];
  return weekdays.map((day, weekday) => ({
    day,
    intervals: business.hours.filter((hour) => hour.weekday === weekday),
  }));
}

export default async function BusinessDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const { business, menu } = await loadBusiness(slug);
  const openingStatus = getOpeningStatus(business.opening_status, business.is_open_now);
  const brandLogo = getBusinessBrandLogo(business.name);
  const businessPrice = formatBusinessPrice(business);
  const isFoodBusiness = FOOD_CATEGORY_SLUGS.has(business.category_slug);
  const serviceModes = (business.service_modes ?? []).filter((mode) => mode !== "delivery");
  const menuGroups = menu.reduce<Record<string, MenuItem[]>>((groups, item) => {
    const category = item.category_name?.trim() ?? "";
    (groups[category] ??= []).push(item);
    return groups;
  }, {});
  const hasMenuCategories = menu.some((item) => item.category_name?.trim());
  const renderMenuItems = (items: MenuItem[]) =>
    items.map((item) => (
      <Card className="min-w-0" key={item.id}>
        <CardContent className="flex min-w-0 flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
          {item.image_url && (
            <Image
              alt={item.name}
              className="size-16 shrink-0 rounded-xl object-cover"
              height={64}
              src={item.image_url}
              unoptimized
              width={64}
            />
          )}
          <div className="min-w-0 flex-1">
            <h3 className="break-words font-bold">{item.name}</h3>
            {item.description && <p className="mt-1 break-words text-sm text-muted-foreground">{item.description}</p>}
          </div>
          <span className="font-bold text-primary sm:shrink-0 sm:text-right">
            {item.price !== null ? formatPrice(item.price) : "Chưa cập nhật thông tin giá"}
          </span>
        </CardContent>
      </Card>
    ));
  const structuredData = {
    "@context": "https://schema.org",
    "@type":
      business.category_slug === "quan-an" || business.category_slug === "nha-hang"
        ? "Restaurant"
        : "LocalBusiness",
    name: business.name,
    description: business.description ?? undefined,
    telephone: business.phone ?? undefined,
    url: new URL(`/businesses/${business.slug}`, SITE_URL).toString(),
    image: business.images[0]?.image_url
      ? new URL(business.images[0].image_url, SITE_URL).toString()
      : undefined,
    priceRange: businessPrice === "Chưa cập nhật thông tin giá" ? undefined : businessPrice,
    sameAs: (business.links ?? []).map((link) => externalUrl(link.url)),
    address: business.address
      ? { "@type": "PostalAddress", streetAddress: business.address, addressLocality: "Gia Lâm", addressRegion: "Hà Nội", addressCountry: "VN" }
      : undefined,
    ...(business.has_location && business.lat !== null && business.lng !== null
      ? { geo: { "@type": "GeoCoordinates", latitude: business.lat, longitude: business.lng } }
      : {}),
  };
  const safeStructuredData = JSON.stringify(structuredData).replace(/</g, "\\u003c");

  return (
    <>
      <SiteHeader />
      <main className="mx-auto min-w-0 max-w-7xl px-4 pb-14 pt-7 sm:px-6 sm:pt-10">
        <MobileBackButton fallbackHref="/search" />
        <Link className="hidden items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground sm:inline-flex" href="/search">
          <ArrowLeft className="size-4" /> Quay lại danh sách
        </Link>

        <section className="mt-5 grid min-w-0 gap-6 lg:grid-cols-[1fr_0.85fr]">
          <div className="min-w-0 space-y-3">
            <div className="relative min-h-64 overflow-hidden rounded-3xl bg-gradient-to-br from-orange-100 via-amber-50 to-rose-100 dark:from-orange-950 dark:via-amber-950 dark:to-rose-950 sm:min-h-80">
              {business.images[0]?.image_url ? (
                <Image
                  alt={business.images[0].alt_text ?? business.name}
                  className="object-cover"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 60vw"
                  src={business.images[0].image_url}
                  unoptimized
                />
              ) : (
                <div aria-hidden className="absolute inset-0 grid place-items-center text-8xl">
                  {brandLogo ? (
                    <Image alt="" className="size-32 rounded-3xl object-contain shadow-lg" height={128} src={brandLogo} width={128} />
                  ) : (
                    <CategoryIcon className="size-32 object-contain" size={128} slug={business.category_slug} />
                  )}
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-5 pt-20 text-white sm:p-7 sm:pt-24">
                <Badge className="border border-white/30 bg-white/15 text-white backdrop-blur">
                  {getCategoryLabel(business)}
                </Badge>
                <h1 className="mt-3 break-words text-3xl font-extrabold tracking-tight sm:text-4xl">{business.name}</h1>
                <p className="mt-2 flex min-w-0 items-center gap-1.5 text-sm text-white/85">
                  <MapPin className="size-4 shrink-0" /> <span className="break-words">{business.sub_area || business.address || "Ocean Park, Gia Lâm"}</span>
                </p>
              </div>
            </div>
            {business.images.length > 1 && (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {business.images.slice(1).map((image) => (
                  <Image
                    alt={image.alt_text ?? business.name}
                    className="aspect-[4/3] w-full rounded-xl object-cover"
                    height={180}
                    key={`${image.image_url}-${image.sort_order}`}
                    src={image.image_url}
                    unoptimized
                    width={240}
                  />
                ))}
              </div>
            )}
          </div>

          <Card className="min-w-0 self-stretch">
            <CardContent className="flex h-full flex-col p-5 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-primary">THÔNG TIN ĐỊA ĐIỂM</p>
                  <p className="mt-2 text-2xl font-extrabold">{formatBusinessPrice(business)}</p>
                </div>
                {!business.has_location && <Badge className="bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100">Chưa có tọa độ</Badge>}
              </div>
              {openingStatus !== "unknown" && (
                <Badge className={`mt-4 self-start ${openingStatusBadgeClasses[openingStatus]}`}>
                  {openingStatusLabels[openingStatus]}
                </Badge>
              )}
              {business.permanently_closed && (
                <Badge className="mt-3 bg-destructive/10 text-destructive">
                  Địa điểm đã đóng cửa
                </Badge>
              )}
              {business.description && <p className="mt-5 leading-7 text-muted-foreground">{business.description}</p>}
              <div className="mt-4 flex flex-wrap gap-2" aria-label="Hình thức phục vụ">
                {serviceModes.length > 0 ? (
                  serviceModes.map((mode) => (
                    <Badge className="bg-secondary text-secondary-foreground" key={mode}>
                      {serviceModeLabels[mode]}
                    </Badge>
                  ))
                ) : (
                  <Badge className="bg-muted text-muted-foreground">
                    Hình thức phục vụ: chưa cập nhật
                  </Badge>
                )}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {business.delivery_available === true
                  ? `Giao hàng: ${business.delivery_info || "Có nhận giao hàng"}`
                  : business.delivery_available === false
                    ? "Không nhận ship"
                    : "Chưa cập nhật thông tin ship"}
              </p>

              <div className="mt-5 space-y-3 border-t border-border pt-5 text-sm">
                {business.phone && (
                  <a className="flex items-center gap-3 font-semibold hover:text-primary" href={`tel:${business.phone.replace(/[^\d+]/g, "")}`}>
                    <span className="grid size-9 place-items-center rounded-xl bg-secondary text-primary"><Phone className="size-4" /></span>
                    {business.phone}
                  </a>
                )}
                {business.address && (
                  <p className="flex min-w-0 items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><MapPin className="size-4" /></span>
                    <span className="min-w-0 break-words pt-2">{business.address}</span>
                  </p>
                )}
                {business.zalo && <a className="flex items-center gap-3 hover:text-primary" href={getZaloUrl(business.zalo)} rel="noreferrer" target="_blank"><span className="grid size-9 place-items-center rounded-xl bg-secondary font-bold text-primary">Z</span> Zalo</a>}
                {business.facebook && <a className="flex items-center gap-3 hover:text-primary" href={externalUrl(business.facebook)} rel="noreferrer" target="_blank"><span className="grid size-9 place-items-center rounded-xl bg-secondary font-bold text-primary">f</span> Facebook</a>}
                {business.website && <a className="flex items-center gap-3 hover:text-primary" href={externalUrl(business.website)} rel="noreferrer" target="_blank"><span className="grid size-9 place-items-center rounded-xl bg-secondary text-primary"><ExternalLink className="size-4" /></span> Website</a>}
                {(business.links ?? []).length > 0 && (
                  <div className="min-w-0 space-y-2 border-t border-border pt-4">
                    <p className="font-semibold">Mạng xã hội & bài review</p>
                    {(business.links ?? []).map((link) => (
                      <a
                        className="flex min-w-0 items-center gap-3 hover:text-primary"
                        href={externalUrl(link.url)}
                        key={link.id}
                        rel="noreferrer"
                        target="_blank"
                      >
                        <span className="grid size-9 place-items-center rounded-xl bg-secondary text-primary">
                          <ExternalLink className="size-4" />
                        </span>
                        <span className="min-w-0 break-words">
                          {link.label}
                          <span className="ml-2 text-xs text-muted-foreground">
                            {link.kind === "review" ? "Bài review" : "Mạng xã hội"}
                          </span>
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-auto space-y-3 pt-6">
                <div className="flex flex-wrap gap-2">
                  <Button
                    asChild
                    className={
                      business.permanently_closed
                        ? "w-full"
                        : "h-auto min-h-9 min-w-0 flex-1 whitespace-normal px-2 py-1 text-center text-xs leading-tight"
                    }
                    size="sm"
                    variant="outline"
                  >
                    <Link href={`/businesses/${business.slug}/suggest`}>Góp ý chỉnh sửa</Link>
                  </Button>
                  {!business.permanently_closed && (
                    <ClosedBusinessReport
                      buttonClassName="h-auto min-h-9 min-w-0 flex-1 whitespace-normal px-2 py-1 text-center text-xs leading-tight"
                      slug={business.slug}
                    />
                  )}
                  {!business.permanently_closed && (
                    <QualityComplaint
                      buttonClassName="h-auto min-h-9 min-w-0 flex-1 whitespace-normal px-2 py-1 text-center text-xs leading-tight"
                      slug={business.slug}
                    />
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mt-8 grid min-w-0 gap-6 lg:grid-cols-[1fr_0.85fr]">
          <Card className="min-w-0">
            <CardContent className="p-5 sm:p-7">
              <h2 className="flex items-center gap-2 text-xl font-extrabold"><Clock3 className="size-5 text-primary" /> Giờ mở cửa</h2>
              <div className="mt-5 divide-y divide-border">
                {openingHours(business).map(({ day, intervals }) => (
                  <div className="flex min-w-0 items-center justify-between gap-4 py-3 text-sm" key={day}>
                    <span className="shrink-0 font-medium">{day}</span>
                    <span className={`min-w-0 text-right ${intervals.length ? "text-muted-foreground" : "text-muted-foreground/70"}`}>
                      {intervals.length
                        ? intervals.map((hour) => `${hour.opens_at.slice(0, 5)} – ${hour.closes_at.slice(0, 5)}`).join(", ")
                        : "Chưa cập nhật"}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <section aria-labelledby="location-heading" className="min-w-0" id="location">
            <h2 className="mb-3 text-xl font-extrabold" id="location-heading">Vị trí</h2>
            {business.has_location && business.lat !== null && business.lng !== null ? (
              <MapShell
                businesses={[business]}
                center={[business.lat, business.lng]}
                showPopupActions={false}
                controls={
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      asChild
                      className="h-10 bg-white text-gray-800 hover:bg-gray-100 dark:bg-white dark:text-gray-800 dark:hover:bg-gray-100"
                      size="sm"
                      variant="outline"
                    >
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${business.lat},${business.lng}`}
                        rel="noreferrer"
                        target="_blank"
                      >
                        <MapPinned aria-hidden="true" className="size-4" />
                        Xem trên Google Maps
                      </a>
                    </Button>
                    <DirectionsButton className="h-10" lat={business.lat} lng={business.lng} size="sm" />
                  </div>
                }
              />
            ) : (
              <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-border bg-muted/40 p-6 text-center">
                <div>
                  <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-secondary text-primary"><MapPin className="size-6" /></span>
                  <h3 className="mt-3 font-bold">Chưa có tọa độ</h3>
                  <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                    {business.address ? `Địa chỉ: ${business.address}` : "Vị trí bản đồ chưa được cập nhật."}
                  </p>
                </div>
              </div>
            )}
          </section>
        </section>

        <section className="mt-10 min-w-0" id="menu">
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-primary">
                {isFoodBusiness ? "THỰC ĐƠN" : "DỊCH VỤ"}
              </p>
              <h2 className="mt-1 text-2xl font-extrabold">
                {isFoodBusiness ? "Menu & bảng giá" : "Dịch vụ & bảng giá"}
              </h2>
            </div>
            <span className="text-sm text-muted-foreground">
              {menu.length} {isFoodBusiness ? "món" : "mục"}
            </span>
          </div>
          {menu.length ? (
            hasMenuCategories ? (
              <div className="mt-5 space-y-7">
                {Object.entries(menuGroups).map(([category, items]) => (
                  <section key={category || "uncategorized"}>
                    {category && <h3 className="mb-3 text-lg font-bold">{category}</h3>}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{renderMenuItems(items)}</div>
                  </section>
                ))}
              </div>
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{renderMenuItems(menu)}</div>
            )
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">
              {isFoodBusiness
                ? "Cơ sở chưa cập nhật menu hoặc bảng giá."
                : "Cơ sở chưa cập nhật thông tin dịch vụ hoặc giá."}
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
      <script dangerouslySetInnerHTML={{ __html: safeStructuredData }} type="application/ld+json" />
    </>
  );
}
