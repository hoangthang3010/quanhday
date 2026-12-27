import type { Metadata } from "next";

import { SearchExplorer } from "@/components/search-explorer";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import type { BusinessFilters } from "@/lib/types";

export const metadata: Metadata = {
  title: "Tìm quán ăn, cửa hàng và dịch vụ tại Ocean Park",
  description: "Tìm quán ăn, cửa hàng và dịch vụ tại Vinhomes Ocean Park, Gia Lâm.",
  alternates: { canonical: "/search" },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const firstValue = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
  const numberValue = (key: string) => {
    const value = firstValue(params[key]);
    if (!value?.trim()) return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  };
  const integerValue = (key: string) => {
    const value = numberValue(key);
    return value !== undefined && Number.isInteger(value) ? value : undefined;
  };
  const booleanValue = (key: string) => {
    const value = firstValue(params[key]);
    return value === "true" ? true : value === "false" ? false : undefined;
  };
  const sort = firstValue(params.sort);
  const initialFilters: BusinessFilters = {
    q: firstValue(params.q) || undefined,
    menu_q: firstValue(params.menu_q) || undefined,
    category: firstValue(params.category) || undefined,
    area: firstValue(params.area) || "ocean-park",
    sub_area: firstValue(params.sub_area) || undefined,
    min_price: integerValue("min_price"),
    max_price: integerValue("max_price"),
    open_now: booleanValue("open_now"),
    has_location: booleanValue("has_location"),
    lat: numberValue("lat"),
    lng: numberValue("lng"),
    radius_m: integerValue("radius_m"),
    west: numberValue("west"),
    south: numberValue("south"),
    east: numberValue("east"),
    north: numberValue("north"),
    sort: sort === "newest" || sort === "distance" ? sort : "name",
    page: Math.max(1, integerValue("page") ?? 1),
    page_size: Math.min(100, Math.max(1, integerValue("page_size") ?? 24)),
  };
  const view = firstValue(params.view) === "list" ? "list" : "map";

  return (
    <>
      <SiteHeader />
      <main>
        <SearchExplorer
          initialFilters={initialFilters}
          initialView={view}
        />
      </main>
      <SiteFooter />
    </>
  );
}
